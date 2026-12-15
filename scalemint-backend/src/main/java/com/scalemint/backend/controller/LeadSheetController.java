package com.scalemint.backend.controller;

import com.scalemint.backend.service.LeadService;
import com.scalemint.backend.service.LeadSheetSync;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/workspaces/{workspaceId}/lead-sheet")
public class LeadSheetController {
    private final LeadService leads;
    private final LeadSheetSync sheets;

    public record Settings(String spreadsheetId, String tabName) {}

    @GetMapping
    public LeadSheetSync.Status status(@PathVariable UUID workspaceId) {
        leads.assertCanAccessWorkspace(workspaceId);
        return sheets.status(workspaceId);
    }

    @PutMapping
    public LeadSheetSync.Status configure(@PathVariable UUID workspaceId, @RequestBody Settings settings) {
        leads.assertCanAccessWorkspace(workspaceId);
        return sheets.configure(workspaceId, settings.spreadsheetId(), settings.tabName());
    }

    @PostMapping("/sync")
    public LeadSheetSync.Status sync(@PathVariable UUID workspaceId) {
        leads.assertCanAccessWorkspace(workspaceId);
        return sheets.syncWorkspace(workspaceId);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disconnect(@PathVariable UUID workspaceId) {
        leads.assertCanAccessWorkspace(workspaceId);
        sheets.disconnect(workspaceId);
    }
}
