package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ChecklistItemResponse;
import com.scalemint.backend.dto.UpdateChecklistStatusRequest;
import com.scalemint.backend.service.ChecklistItemService;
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

    @GetMapping("/api/workspaces/{workspaceId}/checklist")
    public List<ChecklistItemResponse> list(@PathVariable UUID workspaceId) {
        return checklistItemService.getForWorkspace(workspaceId);
    }

    @PatchMapping("/api/checklist/{itemId}/status")
    @PreAuthorize("isAuthenticated()")
    public ChecklistItemResponse updateStatus(@PathVariable UUID itemId, @Valid @RequestBody UpdateChecklistStatusRequest request) {
        return checklistItemService.updateStatus(itemId, request.getStatus());
    }
}
