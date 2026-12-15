package com.scalemint.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.introspect.BeanPropertyDefinition;
import com.scalemint.backend.dto.CollectionPage;
import lombok.RequiredArgsConstructor;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@RestControllerAdvice
@RequiredArgsConstructor
public class CollectionQueryAdvice implements ResponseBodyAdvice<Object> {
    private final ObjectMapper mapper;

    @Override
    public boolean supports(MethodParameter type, Class<? extends HttpMessageConverter<?>> converter) {
        return type.hasMethodAnnotation(GetMapping.class)
                && List.class.isAssignableFrom(type.getParameterType())
                && MappingJackson2HttpMessageConverter.class.isAssignableFrom(converter);
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter type, MediaType contentType,
                                  Class<? extends HttpMessageConverter<?>> converter,
                                  ServerHttpRequest request, ServerHttpResponse response) {
        if (!(body instanceof List<?> list) || !HttpMethod.GET.equals(request.getMethod())
                || !(request instanceof ServletServerHttpRequest servletRequest)) {
            return body;
        }
        Map<String, String[]> params = servletRequest.getServletRequest().getParameterMap();
        List<String> filters = params.keySet().stream().filter(key -> key.startsWith("filter.")).toList();
        int page = number(params, "page", 0, 0, Integer.MAX_VALUE);
        int size = number(params, "size", 25, 1, 100);
        String query = normalize(value(params, "q", value(params, "search", "")));
        if (query.length() > 254) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search must be at most 254 characters");
        }
        String[] sort = value(params, "sort", "").split(",", -1);
        if (sort.length > 2 || (sort.length == 2 && (sort[0].isBlank()
                || !List.of("asc", "desc").contains(normalize(sort[1]))))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use sort=field,asc or sort=field,desc");
        }
        if (query.isEmpty() && filters.isEmpty() && sort[0].isBlank()) {
            return pageOf(list, page, size);
        }
        var itemType = mapper.constructType(type.getGenericParameterType()).getContentType();
        if (itemType != null && !itemType.isJavaLangObject()) {
            Set<String> fields = mapper.getSerializationConfig().introspect(itemType).findProperties().stream()
                    .filter(BeanPropertyDefinition::couldSerialize)
                    .map(BeanPropertyDefinition::getName).collect(Collectors.toSet());
            if ((!sort[0].isBlank() && !fields.contains(sort[0].strip()))
                    || filters.stream().anyMatch(key -> !fields.contains(key.substring(7)))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown filter or sort field");
            }
        }

        List<JsonNode> rows = list.stream().map(item -> mapper.<JsonNode>valueToTree(item))
                .filter(row -> query.isEmpty() || matches(row, query))
                .filter(row -> filters.stream().allMatch(key -> scalar(row.path(key.substring(7)))
                        && normalize(row.path(key.substring(7)).asText()).equals(normalize(value(params, key, "")))))
                .toList();
        if (!sort[0].isBlank()) {
            boolean descending = sort.length == 2 && "desc".equals(normalize(sort[1]));
            rows = rows.stream().sorted(Comparator.comparing(row -> row.path(sort[0].strip()),
                    (left, right) -> compare(left, right, descending))).toList();
        }
        return pageOf(rows, page, size);
    }

    private static <T> CollectionPage<T> pageOf(List<T> rows, int page, int size) {
        int total = rows.size();
        int from = (int) Math.min((long) page * size, total);
        int to = (int) Math.min((long) from + size, total);
        return new CollectionPage<>(rows.subList(from, to), page, size, total,
                (int) ((total + (long) size - 1) / size));
    }

    private static boolean matches(JsonNode node, String query) {
        if (scalar(node)) {
            return normalize(node.asText()).contains(query);
        }
        for (JsonNode child : node) {
            if (matches(child, query)) return true;
        }
        return false;
    }

    private static int compare(JsonNode left, JsonNode right, boolean descending) {
        if (!scalar(left)) return scalar(right) ? 1 : 0;
        if (!scalar(right)) return -1;
        int result = left.isNumber() && right.isNumber()
                ? left.decimalValue().compareTo(right.decimalValue())
                : normalize(left.asText()).compareTo(normalize(right.asText()));
        return descending ? Integer.compare(0, result) : result;
    }

    private static boolean scalar(JsonNode node) {
        return node.isValueNode() && !node.isNull() && !node.isMissingNode();
    }

    private static String normalize(String text) {
        return text.strip().toLowerCase(Locale.ROOT);
    }

    private static String value(Map<String, String[]> params, String key, String fallback) {
        String[] values = params.get(key);
        return values == null ? fallback : values[0];
    }

    private static int number(Map<String, String[]> params, String key, int fallback, int min, int max) {
        try {
            int value = Integer.parseInt(value(params, key, Integer.toString(fallback)));
            if (value >= min && value <= max) return value;
        } catch (NumberFormatException ignored) {
            // Report malformed and out-of-range values consistently.
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + key);
    }
}
