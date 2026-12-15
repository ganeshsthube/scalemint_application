package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateWorkspaceRequest;
import com.scalemint.backend.dto.UpdateServiceDatesRequest;
import com.scalemint.backend.dto.UpdateStageRequest;
import com.scalemint.backend.dto.WorkspaceResponse;
import com.scalemint.backend.dto.WorkspaceLifecycleHistoryResponse;
import com.scalemint.backend.dto.WorkspaceWebhookKeyResponse;
import com.scalemint.backend.service.BusinessWorkspaceService;
import com.scalemint.backend.service.WorkspaceLifecycleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces")
@RequiredArgsConstructor
public class BusinessWorkspaceController {

    private final BusinessWorkspaceService workspaceService;
    private final WorkspaceLifecycleService lifecycleService;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public WorkspaceResponse create(@Valid @RequestBody CreateWorkspaceRequest request) {
        return workspaceService.create(request);
    }

    @GetMapping
    public List<WorkspaceResponse> list() {
        return workspaceService.listForCurrentUser();
    }

    @GetMapping("/{id}")
    public WorkspaceResponse getById(@PathVariable UUID id) {
        return workspaceService.getById(id);
    }

    @GetMapping("/{id}/lifecycle-history")
    public List<WorkspaceLifecycleHistoryResponse> lifecycleHistory(@PathVariable UUID id) {
        workspaceService.getById(id); // enforce normal workspace-level access before returning history
        return lifecycleService.history(id);
    }

    @PatchMapping("/{id}/stage")
    @PreAuthorize("hasAnyRole('ADMIN', 'SALES_CLOSER')")
    public WorkspaceResponse updateStage(@PathVariable UUID id, @Valid @RequestBody UpdateStageRequest request) {
        return workspaceService.updateStage(id, request.getLifecycleStage());
    }

    @PatchMapping("/{id}/service-dates")
    @PreAuthorize("hasRole('ADMIN')")
    public WorkspaceResponse updateServiceDates(@PathVariable UUID id, @Valid @RequestBody UpdateServiceDatesRequest request) {
        return workspaceService.updateServiceDates(id, request);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public WorkspaceResponse updateProfile(@PathVariable UUID id, @RequestBody com.scalemint.backend.dto.UpdateWorkspaceProfileRequest request) {
        return workspaceService.updateProfile(id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        workspaceService.delete(id);
    }

    @PostMapping("/{id}/webhook-key")
    @PreAuthorize("hasRole('ADMIN')")
    public WorkspaceWebhookKeyResponse generateWebhookKey(@PathVariable UUID id) {
        return workspaceService.generateWebhookKey(id);
    }

    @GetMapping("/{id}/webhook-key")
    @PreAuthorize("hasRole('ADMIN')")
    public WorkspaceWebhookKeyResponse getWebhookKey(@PathVariable UUID id) {
        return workspaceService.getWebhookKey(id);
    }
}
