package com.scalemint.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class LeadSheetSync {
    private final JdbcTemplate jdbc;
    private final GoogleLeadSheetClient google;
    private final LeadService leads;
    private final LeadIntakeMappingService intakeMappings;

    @Value("${scalemint.scheduling.enabled:true}")
    private boolean schedulingEnabled;

    private static final String SELECT = """
            SELECT workspace_id, spreadsheet_id, tab_name, next_row, skipped_rows, last_attempt, last_success,
                   last_imported, total_imported, last_duplicates, total_duplicates, last_skipped, last_error,
                   last_mapped_fields, last_preserved_fields
            FROM lead_sheet_connections
            """;

    public enum Health { NOT_CONNECTED, CREDENTIALS_MISSING, AUTOMATIC_SYNC_PAUSED, WAITING_FOR_FIRST_SYNC, HEALTHY, STALE, ERROR }

    public record Connection(UUID workspaceId, String spreadsheetId, String tabName, int nextRow,
                             int skippedRows, OffsetDateTime lastAttempt, OffsetDateTime lastSuccess,
                             int lastImported, long totalImported, int lastDuplicates, long totalDuplicates,
                             int lastSkipped, String lastError, List<String> mappedFields, List<String> preservedFields) {}

    public record Status(boolean credentialsConfigured, boolean automaticSync, Health health, Connection connection) {}

    @Value("${SCALEMINT_SHEETS_POLL_MS:30000}")
    private long pollIntervalMs;

    public Status status(UUID workspaceId) {
        var connections = jdbc.query(SELECT + " WHERE workspace_id = ?", this::read, workspaceId);
        boolean credentialsConfigured = google.configured();
        Connection connection = connections.stream().findFirst().orElse(null);
        return new Status(credentialsConfigured, schedulingEnabled, health(connection, credentialsConfigured), connection);
    }

    private Health health(Connection connection, boolean credentialsConfigured) {
        if (connection == null) return Health.NOT_CONNECTED;
        if (!credentialsConfigured) return Health.CREDENTIALS_MISSING;
        if (connection.lastError() != null && !connection.lastError().isBlank()) return Health.ERROR;
        if (!schedulingEnabled) return Health.AUTOMATIC_SYNC_PAUSED;
        if (connection.lastSuccess() == null) return Health.WAITING_FOR_FIRST_SYNC;
        long staleAfterMs = Math.max(Duration.ofMinutes(5).toMillis(), pollIntervalMs * 3);
        return connection.lastSuccess().toInstant().isBefore(Instant.now().minusMillis(staleAfterMs))
                ? Health.STALE : Health.HEALTHY;
    }

    public synchronized Status configure(UUID workspaceId, String spreadsheetId, String tabName) {
        if (spreadsheetId == null || !spreadsheetId.matches("[A-Za-z0-9_-]{10,128}")
                || tabName == null || tabName.isBlank() || tabName.length() > 100) {
            throw new IllegalArgumentException("Enter a spreadsheet ID and the exact sheet tab name");
        }
        jdbc.update("""
                INSERT INTO lead_sheet_connections (workspace_id, spreadsheet_id, tab_name) VALUES (?, ?, ?)
                ON CONFLICT (workspace_id) DO UPDATE SET spreadsheet_id = EXCLUDED.spreadsheet_id,
                    tab_name = EXCLUDED.tab_name, next_row = 2, skipped_rows = 0, last_attempt = NULL,
                    last_success = NULL, last_imported = 0, total_imported = 0,
                    last_duplicates = 0, total_duplicates = 0, last_skipped = 0, last_error = NULL
                    , last_mapped_fields = '{}', last_preserved_fields = '{}'
                WHERE lead_sheet_connections.spreadsheet_id <> EXCLUDED.spreadsheet_id
                    OR lead_sheet_connections.tab_name <> EXCLUDED.tab_name
                """, workspaceId, spreadsheetId, tabName);
        return status(workspaceId);
    }

    public synchronized void disconnect(UUID workspaceId) {
        jdbc.update("DELETE FROM lead_sheet_connections WHERE workspace_id = ?", workspaceId);
    }

    @Scheduled(fixedDelayString = "${SCALEMINT_SHEETS_POLL_MS:30000}")
    public synchronized void poll() {
        if (!schedulingEnabled || !google.configured()) return;
        for (Connection connection : jdbc.query(SELECT, this::read)) {
            if (Thread.currentThread().isInterrupted()) return;
            sync(connection);
        }
    }

    public synchronized Status syncWorkspace(UUID workspaceId) {
        Status status = status(workspaceId);
        if (!status.credentialsConfigured() || status.connection() == null) {
            throw new IllegalArgumentException("Configure Google credentials and a spreadsheet before syncing");
        }
        sync(status.connection());
        return status(workspaceId);
    }

    private Connection read(java.sql.ResultSet row, int rowNum) throws java.sql.SQLException {
        return new Connection(row.getObject("workspace_id", UUID.class), row.getString("spreadsheet_id"),
                row.getString("tab_name"), row.getInt("next_row"), row.getInt("skipped_rows"),
                row.getObject("last_attempt", OffsetDateTime.class), row.getObject("last_success", OffsetDateTime.class),
                row.getInt("last_imported"), row.getLong("total_imported"), row.getInt("last_duplicates"),
                row.getLong("total_duplicates"), row.getInt("last_skipped"), row.getString("last_error"),
                strings(row.getArray("last_mapped_fields")), strings(row.getArray("last_preserved_fields")));
    }

    private void sync(Connection connection) {
        UUID workspaceId = connection.workspaceId();
        int imported = 0;
        int duplicates = 0;
        int skipped = 0;
        jdbc.update("""
                UPDATE lead_sheet_connections SET last_attempt = CURRENT_TIMESTAMP, last_imported = 0,
                    last_duplicates = 0, last_skipped = 0, last_error = NULL
                WHERE workspace_id = ? AND spreadsheet_id = ? AND tab_name = ?
                """, workspaceId, connection.spreadsheetId(), connection.tabName());
        try {
            JsonNode header = google.rows(connection.spreadsheetId(), connection.tabName(), 1, 1).path(0);
            List<String> headers = new ArrayList<>();
            Map<String, Integer> columns = new HashMap<>();
            for (int i = 0; i < header.size(); i++) {
                String headerName = header.get(i).asText().strip();
                headers.add(headerName);
                columns.putIfAbsent(LeadIntakeFieldMapper.normalizeHeader(headerName), i);
            }
            Map<String, String> mapping = intakeMappings.resolve(workspaceId,
                    com.scalemint.backend.entity.Lead.LeadSource.META, headers);
            if (!mapping.containsKey("externalLeadId")) {
                setError(connection, "The header row must contain id, lead_id or leadgen_id.", imported, duplicates, skipped);
                return;
            }
            List<String> mappedLabels = LeadIntakeFieldMapper.labelsForKeys(mapping.keySet());
            List<String> preservedHeaders = headers.stream().filter(h -> !mapping.containsValue(h)).toList();
            int start = connection.nextRow();
            JsonNode rows = google.rows(connection.spreadsheetId(), connection.tabName(), start, start + 99);
            for (JsonNode row : rows) {
                Map<String, String> values = new HashMap<>();
                mapping.forEach((field, headerName) -> values.put(field, cell(row, columns, headerName)));
                String id = values.get("externalLeadId");
                String email = values.get("email");
                String phone = values.get("phone");
                String name = values.get("name");
                if (name == null || name.isBlank()) name = String.join(" ", java.util.stream.Stream.of(
                        values.get("firstName"), values.get("lastName"))
                        .filter(value -> value != null && !value.isBlank()).toList());
                if (id == null || (name.isBlank() && email == null && phone == null)) {
                    skipped++;
                    continue;
                }
                // Meta may prefix text IDs with l: when writing to a spreadsheet.
                String externalId = id.startsWith("l:") ? id.substring(2).strip() : id;
                if (externalId.isEmpty()) {
                    skipped++;
                    continue;
                }
                Map<String, String> custom = new HashMap<>();
                preservedHeaders.forEach(sourceHeader -> {
                    String value = cell(row, columns, sourceHeader);
                    if (value != null && !value.isBlank() && custom.size() < 100) custom.put(sourceHeader, value);
                });
                Map<String, String> attribution = new HashMap<>();
                for (String key : List.of("utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm",
                        "sourceCampaignId", "sourceAdSetId", "sourceAdId", "sourceFormId")) {
                    String value = values.get(key);
                    if (value != null && !value.isBlank()) attribution.put(key, value);
                }
                boolean created = leads.importMetaLead(workspaceId, externalId, name.isBlank() ? "Unnamed lead" : name,
                        phone, email, values.get("campaignName"), submittedAt(values.get("sourceSubmittedAt")),
                        values.get("serviceLine"), values.get("location"), values.get("currentlyInsured"),
                        values.get("purchaseTimeline"), values.get("consentText"), submittedAt(values.get("consentTimestamp")),
                        custom, attribution);
                if (created) imported++;
                else duplicates++;
            }
            final int importedCount = imported;
            final int duplicateCount = duplicates;
            final int skippedCount = skipped;
            jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Integer>) sqlConnection -> {
                try (var statement = sqlConnection.prepareStatement("""
                        UPDATE lead_sheet_connections SET next_row = ?, skipped_rows = skipped_rows + ?,
                            last_success = CURRENT_TIMESTAMP, last_imported = ?, total_imported = total_imported + ?,
                            last_duplicates = ?, total_duplicates = total_duplicates + ?, last_skipped = ?, last_error = NULL,
                            last_mapped_fields = ?, last_preserved_fields = ?
                        WHERE workspace_id = ? AND spreadsheet_id = ? AND tab_name = ? AND next_row = ?
                        """)) {
                    statement.setInt(1, start + rows.size());
                    statement.setInt(2, skippedCount);
                    statement.setInt(3, importedCount);
                    statement.setInt(4, importedCount);
                    statement.setInt(5, duplicateCount);
                    statement.setInt(6, duplicateCount);
                    statement.setInt(7, skippedCount);
                    statement.setArray(8, sqlConnection.createArrayOf("varchar", mappedLabels.toArray()));
                    statement.setArray(9, sqlConnection.createArrayOf("varchar", preservedHeaders.toArray()));
                    statement.setObject(10, workspaceId);
                    statement.setString(11, connection.spreadsheetId());
                    statement.setString(12, connection.tabName());
                    statement.setInt(13, start);
                    return statement.executeUpdate();
                }
            });
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        } catch (Exception ex) {
            log.warn("Lead sheet sync failed for workspace {} ({})", workspaceId, ex.getClass().getSimpleName());
            setError(connection, ex instanceof java.io.IOException && ex.getMessage() != null
                    && ex.getMessage().startsWith("Google API HTTP ")
                    ? ex.getMessage() + ". Check the Sheet share, tab and API access."
                    : "Sync failed. Check Google credentials and server logs.", imported, duplicates, skipped);
        }
    }

    private void setError(Connection connection, String message, int imported, int duplicates, int skipped) {
        jdbc.update("""
                UPDATE lead_sheet_connections SET last_error = ?, last_imported = ?,
                    total_imported = total_imported + ?, last_duplicates = ?, total_duplicates = total_duplicates + ?,
                    last_skipped = ?, skipped_rows = skipped_rows + ?
                WHERE workspace_id = ? AND spreadsheet_id = ? AND tab_name = ?
                """, message, imported, imported, duplicates, duplicates, skipped, skipped,
                connection.workspaceId(), connection.spreadsheetId(), connection.tabName());
    }

    private String cell(JsonNode row, Map<String, Integer> columns, String header) {
        Integer index = columns.get(LeadIntakeFieldMapper.normalizeHeader(header));
        if (index == null) return null;
        String value = row.path(index).asText("").strip();
        return value.isEmpty() ? null : value.substring(0, Math.min(value.length(), 2000));
    }

    private List<String> strings(java.sql.Array array) throws java.sql.SQLException {
        if (array == null) return List.of();
        Object[] values = (Object[]) array.getArray();
        return java.util.Arrays.stream(values).map(String::valueOf).toList();
    }

    private Instant submittedAt(String value) {
        if (value == null) return null;
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException ex) {
            try {
                return OffsetDateTime.parse(value.replaceAll("([+-]\\d{2})(\\d{2})$", "$1:$2")).toInstant();
            } catch (DateTimeParseException ignored) {
                try {
                    return java.time.LocalDateTime.parse(value).toInstant(java.time.ZoneOffset.UTC);
                } catch (DateTimeParseException alsoIgnored) {
                    try {
                        return java.time.LocalDate.parse(value).atStartOfDay().toInstant(java.time.ZoneOffset.UTC);
                    } catch (DateTimeParseException invalid) {
                        return null;
                    }
                }
            }
        }
    }
}
