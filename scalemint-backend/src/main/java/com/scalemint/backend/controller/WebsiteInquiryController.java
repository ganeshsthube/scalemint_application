package com.scalemint.backend.controller;

import com.scalemint.backend.entity.WebsiteInquiry;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.repository.WebsiteInquiryRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.WebhookRateLimiter;
import com.scalemint.backend.service.NotificationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

@RestController
@RequiredArgsConstructor
public class WebsiteInquiryController {
    private static final Set<String> SORT_FIELDS = Set.of("createdAt", "name", "business", "email", "service");
    private static final List<String> SEARCH_FIELDS = List.of("name", "email", "business", "phone", "service", "message");
    private final WebsiteInquiryRepository inquiries;
    private final WebhookRateLimiter rateLimiter;
    private final UserRepository users;
    private final NotificationService notifications;

    @PostMapping("/api/inquiries")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public void create(@Valid @RequestBody InquiryRequest inquiry, HttpServletRequest request) {
        if (!rateLimiter.allow("website-inquiry:" + request.getRemoteAddr())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        }
        WebsiteInquiry saved = inquiries.save(new WebsiteInquiry(inquiry.name(), inquiry.email(), inquiry.business(),
                inquiry.phone(), inquiry.service(), inquiry.message()));
        notifications.notifyAll(users.findByRole(User.Role.ADMIN),
                "New website inquiry from " + saved.getName() + " · " + saved.getService(), "/inquiries");
    }

    @GetMapping("/api/inquiries")
    @PreAuthorize("hasRole('ADMIN')")
    public CollectionPage<WebsiteInquiry> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "") String search,
            @RequestParam Map<String, String> params,
            @RequestParam(name = "filter.from", required = false) Instant from,
            @RequestParam(name = "filter.to", required = false) Instant to,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        String query = (q == null ? search : q).strip().toLowerCase(Locale.ROOT);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE
                || query.length() > 254 || (from != null && to != null && !from.isBefore(to))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid inquiry search parameters");
        }
        String[] order = sort.split(",", -1);
        if (order.length != 2 || !SORT_FIELDS.contains(order[0])
                || !Set.of("asc", "desc").contains(order[1])) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid inquiry sort");
        }
        List<String> filters = params.keySet().stream().filter(key -> key.startsWith("filter."))
                .map(key -> key.substring(7)).filter(field -> !Set.of("from", "to").contains(field)).toList();
        if (!SEARCH_FIELDS.containsAll(filters)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid inquiry filter");
        }
        Specification<WebsiteInquiry> spec = (root, criteria, cb) -> cb.and(Stream.concat(Stream.of(
                query.isEmpty() ? null : cb.or(SEARCH_FIELDS.stream()
                        .map(field -> cb.gt(cb.locate(cb.lower(root.<String>get(field)), query), 0))
                        .toArray(Predicate[]::new)),
                from == null ? null : cb.greaterThanOrEqualTo(root.<Instant>get("createdAt"), from),
                to == null ? null : cb.lessThan(root.<Instant>get("createdAt"), to)
        ).filter(Objects::nonNull), filters.stream().map(field -> cb.equal(cb.lower(root.<String>get(field)),
                params.get("filter." + field).strip().toLowerCase(Locale.ROOT)))).toArray(Predicate[]::new));
        Sort ordering = Sort.by(Sort.Direction.fromString(order[1]), order[0]).and(Sort.by("id"));
        var result = inquiries.findAll(spec, PageRequest.of(page, size, ordering));
        return new CollectionPage<>(result.getContent(), page, size, result.getTotalElements(), result.getTotalPages());
    }

    public record InquiryRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 150) String business,
            @Size(max = 40) String phone,
            @NotBlank @Pattern(regexp = "Paid Ads|Website Design|Google Presence|IT Services") String service,
            @Size(max = 2000) String message
    ) {}
}
