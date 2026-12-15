package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ServicePauseResponse;
import com.scalemint.backend.dto.CreateServicePauseRequest;
import com.scalemint.backend.service.ServicePauseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}")
@RequiredArgsConstructor
public class ServicePauseController {

    private final ServicePauseService servicePauseService;

    @GetMapping("/pauses")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENT') and #workspaceId == authentication.principal.workspaceId)")
    public List<ServicePauseResponse> list(@PathVariable UUID workspaceId) {
        return servicePauseService.listForWorkspace(workspaceId);
    }

    @PostMapping("/pauses")
    @PreAuthorize("hasRole('ADMIN')")
    public ServicePauseResponse pause(@PathVariable UUID workspaceId,
                                      @Valid @RequestBody CreateServicePauseRequest request) {
        return servicePauseService.pause(workspaceId, request.getReason());
    }

    @PostMapping("/pauses/active/resume")
    @PreAuthorize("hasRole('ADMIN')")
    public ServicePauseResponse resume(@PathVariable UUID workspaceId) {
        return servicePauseService.resume(workspaceId);
    }
}
