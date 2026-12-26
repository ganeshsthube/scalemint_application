package com.scalemint.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.scalemint.backend.entity.Lead;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LeadIntakeMappingService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public Map<String, String> get(UUID workspaceId, Lead.LeadSource source) {
        List<String> rows = jdbc.query("SELECT field_mappings::text FROM lead_intake_mappings WHERE workspace_id = ? AND source = ?",
                (rs, row) -> rs.getString(1), workspaceId, source.name());
        if (rows.isEmpty()) return Map.of();
        try { return objectMapper.readValue(rows.get(0), new TypeReference<>() {}); }
        catch (Exception ex) { throw new IllegalStateException("Saved lead mappings could not be read"); }
    }

    @Transactional
    public Map<String, String> save(UUID workspaceId, Lead.LeadSource source, Map<String, String> mappings) {
        Map<String, String> safe = validate(mappings);
        try {
            jdbc.update("""
                    INSERT INTO lead_intake_mappings (workspace_id, source, field_mappings)
                    VALUES (?, ?, CAST(? AS jsonb))
                    ON CONFLICT (workspace_id, source) DO UPDATE SET field_mappings = EXCLUDED.field_mappings,
                        updated_at = CURRENT_TIMESTAMP
                    """, workspaceId, source.name(), objectMapper.writeValueAsString(safe));
            return safe;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Could not save this lead field mapping");
        }
    }

    /** Saved choices override header guesses only when their header still exists. */
    public Map<String, String> resolve(UUID workspaceId, Lead.LeadSource source, List<String> headers) {
        Map<String, String> suggestions = LeadIntakeFieldMapper.suggest(headers);
        Map<String, String> resolved = new LinkedHashMap<>();
        Map<String, String> saved = get(workspaceId, source);
        Set<String> available = new LinkedHashSet<>(headers);
        Set<String> used = new LinkedHashSet<>();
        // Keep saved choices first; ignore stale columns and duplicate assignments.
        for (var entry : saved.entrySet()) {
            if (available.contains(entry.getValue()) && used.add(entry.getValue())) resolved.put(entry.getKey(), entry.getValue());
        }
        suggestions.forEach((field, header) -> {
            if (!resolved.containsKey(field) && used.add(header)) resolved.put(field, header);
        });
        return resolved;
    }

    private Map<String, String> validate(Map<String, String> mappings) {
        if (mappings == null) return Map.of();
        Set<String> allowed = LeadIntakeFieldMapper.FIELDS.stream().map(LeadIntakeFieldMapper.Field::key).collect(java.util.stream.Collectors.toSet());
        if (mappings.size() > allowed.size() || mappings.entrySet().stream().anyMatch(e -> !allowed.contains(e.getKey())
                || e.getValue() == null || e.getValue().isBlank() || e.getValue().length() > 200)) {
            throw new IllegalArgumentException("The field mapping contains an unsupported field or column");
        }
        if (mappings.values().stream().distinct().count() != mappings.size()) {
            throw new IllegalArgumentException("A source column can be assigned to only one ScaleMint field");
        }
        return Map.copyOf(mappings);
    }
}
