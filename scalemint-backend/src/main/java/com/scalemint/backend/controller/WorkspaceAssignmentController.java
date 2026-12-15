package com.scalemint.backend.controller;

import com.scalemint.backend.dto.AssignmentResponse;
import com.scalemint.backend.dto.CreateAssignmentRequest;
import com.scalemint.backend.dto.UpdateAssignmentPayoutRuleRequest;
import com.scalemint.backend.service.WorkspaceAssignmentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class WorkspaceAssignmentController {

    private final WorkspaceAssignmentService assignmentService;

    @GetMapping("/api/workspaces/{workspaceId}/assignments")
    public List<AssignmentResponse> list(@PathVariable UUID workspaceId) {
        return assignmentService.listForWorkspace(workspaceId);
    }

    @GetMapping("/api/employees/{employeeId}/assignments")
    public List<AssignmentResponse> listForEmployee(@PathVariable UUID employeeId) {
        return assignmentService.listForEmployee(employeeId);
    }

    @PostMapping("/api/workspaces/{workspaceId}/assignments")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public AssignmentResponse create(@PathVariable UUID workspaceId, @Valid @RequestBody CreateAssignmentRequest request) {
        return assignmentService.create(workspaceId, request);
    }

    @DeleteMapping("/api/assignments/{assignmentId}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID assignmentId) {
        assignmentService.delete(assignmentId);
    }

    @PatchMapping("/api/assignments/{assignmentId}/payout-rule")
    @PreAuthorize("hasRole('ADMIN')")
    public AssignmentResponse updatePayoutRule(
            @PathVariable UUID assignmentId, @Valid @RequestBody UpdateAssignmentPayoutRuleRequest request) {
        return assignmentService.updatePayoutRule(assignmentId, request);
    }
}
