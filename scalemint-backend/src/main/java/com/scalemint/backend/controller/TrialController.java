package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateTrialRequest;
import com.scalemint.backend.dto.TrialResponse;
import com.scalemint.backend.dto.UpdateTrialOutcomeRequest;
import com.scalemint.backend.dto.UpdateTrialStatusRequest;
import com.scalemint.backend.service.TrialService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/trial")
@RequiredArgsConstructor
public class TrialController {

    private final TrialService trialService;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MEDIA_BUYER')")
    @ResponseStatus(HttpStatus.CREATED)
    public TrialResponse start(@PathVariable UUID workspaceId, @Valid @RequestBody CreateTrialRequest request) {
        return trialService.start(workspaceId, request);
    }

    @PatchMapping("/start")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEDIA_BUYER')")
    public TrialResponse updateStart(@PathVariable UUID workspaceId, @Valid @RequestBody CreateTrialRequest request) {
        return trialService.updateLaunch(workspaceId, request);
    }

    @GetMapping
    public TrialResponse get(@PathVariable UUID workspaceId) {
        return trialService.getByWorkspace(workspaceId);
    }

    @PatchMapping("/status")
    public TrialResponse updateStatus(@PathVariable UUID workspaceId, @RequestBody UpdateTrialStatusRequest request) {
        return trialService.updateStatus(workspaceId, request);
    }

    @PatchMapping("/outcome")
    @PreAuthorize("hasRole('ADMIN')")
    public TrialResponse updateOutcome(@PathVariable UUID workspaceId, @Valid @RequestBody UpdateTrialOutcomeRequest request) {
        return trialService.updateOutcome(workspaceId, request.getOutcome(), request.getPaidServiceStartDate());
    }
}
