package com.scalemint.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class LeadSheetSync {
    private final JdbcTemplate jdbc;
    private final GoogleLeadSheetClient google;
    private final LeadService leads;

    @Value("${scalemint.scheduling.enabled:true}")
    private boolean schedulingEnabled;

    private static final String SELECT = """
            SELECT workspace_id, spreadsheet_id, tab_name, next_row, skipped_rows, last_success, last_error
            FROM lead_sheet_connections
            """;

    public record Connection(UUID workspaceId, String spreadsheetId, String tabName, int nextRow,
                             int skippedRows, OffsetDateTime lastSuccess, String lastError) {}

    public record Status(boolean credentialsConfigured, boolean automaticSync, Connection connection) {}

    public Status status(UUID workspaceId) {
        var connections = jdbc.query(SELECT + " WHERE workspace_id = ?", this::read, workspaceId);
        return new Status(google.configured(), schedulingEnabled, connections.stream().findFirst().orElse(null));
    }

    public synchronized Status configure(UUID workspaceId, String spreadsheetId, String tabName) {
        if (spreadsheetId == null || !spreadsheetId.matches("[A-Za-z0-9_-]{10,128}")
                || tabName == null || tabName.isBlank() || tabName.length() > 100) {
            throw new IllegalArgumentException("Enter a spreadsheet ID and the exact sheet tab name");
        }
        jdbc.update("""
                INSERT INTO lead_sheet_connections (workspace_id, spreadsheet_id, tab_name) VALUES (?, ?, ?)
                ON CONFLICT (workspace_id) DO UPDATE SET spreadsheet_id = EXCLUDED.spreadsheet_id,
                    tab_name = EXCLUDED.tab_name, next_row = 2, skipped_rows = 0, last_success = NULL, last_error = NULL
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
        if (!google.configured()) return;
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
                row.getObject("last_success", OffsetDateTime.class), row.getString("last_error"));
    }

    private void sync(Connection connection) {
        UUID workspaceId = connection.workspaceId();
        try {
            JsonNode header = google.rows(connection.spreadsheetId(), connection.tabName(), 1, 1).path(0);
            Map<String, Integer> columns = new HashMap<>();
            for (int i = 0; i < header.size(); i++) {
                columns.putIfAbsent(header.get(i).asText().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", ""), i);
            }
            if (!columns.containsKey("id") && !columns.containsKey("leadid") && !columns.containsKey("leadgenid")) {
                setError(connection, "The header row must contain id, lead_id or leadgen_id.");
                return;
            }
            int start = connection.nextRow();
            JsonNode rows = google.rows(connection.spreadsheetId(), connection.tabName(), start, start + 99);
            int skipped = 0;
            for (JsonNode row : rows) {
                String id = cell(row, columns, "leadgenid", "leadid", "id");
                String email = cell(row, columns, "email", "emailaddress");
                String phone = cell(row, columns, "phonenumber", "phone", "mobile");
                String name = cell(row, columns, "fullname", "name");
                if (name == null) {
                    name = String.join(" ", java.util.stream.Stream.of(
                            cell(row, columns, "firstname"), cell(row, columns, "lastname"))
                            .filter(java.util.Objects::nonNull).toList());
                }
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
                leads.importMetaLead(workspaceId, externalId, name.isBlank() ? "Unnamed lead" : name,
                        phone, email, cell(row, columns, "campaignname", "campaign"),
                        submittedAt(cell(row, columns, "createdtime", "createdat", "submittedat")));
            }
            jdbc.update("""
                    UPDATE lead_sheet_connections SET next_row = ?, skipped_rows = skipped_rows + ?,
                        last_success = CURRENT_TIMESTAMP, last_error = NULL
                    WHERE workspace_id = ? AND spreadsheet_id = ? AND tab_name = ? AND next_row = ?
                    """, start + rows.size(), skipped, workspaceId, connection.spreadsheetId(), connection.tabName(), start);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        } catch (Exception ex) {
            log.warn("Lead sheet sync failed for workspace {} ({})", workspaceId, ex.getClass().getSimpleName());
            setError(connection, ex instanceof java.io.IOException && ex.getMessage() != null
                    && ex.getMessage().startsWith("Google API HTTP ")
                    ? ex.getMessage() + ". Check the Sheet share, tab and API access."
                    : "Sync failed. Check Google credentials and server logs.");
        }
    }

    private void setError(Connection connection, String message) {
        jdbc.update("""
                UPDATE lead_sheet_connections SET last_error = ?
                WHERE workspace_id = ? AND spreadsheet_id = ? AND tab_name = ?
                """, message, connection.workspaceId(), connection.spreadsheetId(), connection.tabName());
    }

    private String cell(JsonNode row, Map<String, Integer> columns, String... aliases) {
        for (String alias : aliases) {
            Integer index = columns.get(alias);
            if (index == null) continue;
            String value = row.path(index).asText("").strip();
            if (!value.isEmpty()) return value.substring(0, Math.min(value.length(), 255));
        }
        return null;
    }

    private Instant submittedAt(String value) {
        if (value == null) return null;
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException ex) {
            return null;
        }
    }
}
