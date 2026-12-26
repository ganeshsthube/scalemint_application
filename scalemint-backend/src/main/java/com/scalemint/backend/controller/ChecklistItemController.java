package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ChecklistItemResponse;
import com.scalemint.backend.dto.ChecklistStepCheckResponse;
import com.scalemint.backend.dto.UpdateChecklistStatusRequest;
import com.scalemint.backend.service.ChecklistItemService;
import com.scalemint.backend.service.ChecklistStepCheckService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class ChecklistItemController {

    private final ChecklistItemService checklistItemService;
    private final ChecklistStepCheckService checklistStepCheckService;

    @GetMapping("/api/workspaces/{workspaceId}/checklist")
    public List<ChecklistItemResponse> list(@PathVariable UUID workspaceId) {
        return checklistItemService.getForWorkspace(workspaceId);
    }

    @PatchMapping("/api/checklist/{itemId}/status")
    @PreAuthorize("isAuthenticated()")
    public ChecklistItemResponse updateStatus(@PathVariable UUID itemId, @Valid @RequestBody UpdateChecklistStatusRequest request) {
        return checklistItemService.updateStatus(itemId, request.getStatus());
    }

    @GetMapping("/api/checklist/{itemId}/checks")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEDIA_BUYER', 'CLIENT')")
    public List<ChecklistStepCheckResponse> checks(@PathVariable UUID itemId) {
        return checklistStepCheckService.getChecks(itemId);
    }

    @PatchMapping("/api/checklist/{itemId}/checks/{checkKey}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEDIA_BUYER', 'CLIENT')")
    public List<ChecklistStepCheckResponse> updateCheck(@PathVariable UUID itemId, @PathVariable String checkKey,
            @Valid @RequestBody com.scalemint.backend.dto.UpdateChecklistStepCheckRequest request) {
        return checklistStepCheckService.updateCheck(itemId, checkKey, request.getChecked());
    }
}
