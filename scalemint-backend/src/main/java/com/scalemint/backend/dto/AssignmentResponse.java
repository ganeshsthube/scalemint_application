package com.scalemint.backend.dto;

import com.scalemint.backend.entity.WorkspaceAssignment;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class AssignmentResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String workspaceName;
    private final UUID employeeId;
    private final String employeeName;
    private final String employeeEmail;
    private final String role;
    private final String roleName;
    // Compensation configuration - null whenever the caller isn't an admin, same boundary as
    // campaign spend and client payments elsewhere in this app. An employee's actual earnings
    // are visible to them through the separate Payout feature, not through this rate config.
    private final WorkspaceAssignment.PayoutType payoutType;
    private final BigDecimal payoutRate;
    private final WorkspaceAssignment.PayoutFrequency payoutFrequency;
    private final LocalDateTime assignedAt;

    public AssignmentResponse(WorkspaceAssignment assignment) {
        this(assignment, true);
    }

    public AssignmentResponse(WorkspaceAssignment assignment, boolean includePayoutDetails) {
        this.id = assignment.getId();
        this.workspaceId = assignment.getWorkspace().getId();
        this.workspaceName = assignment.getWorkspace().getBusinessName();
        this.employeeId = assignment.getEmployee().getId();
        this.employeeName = assignment.getEmployee().getName();
        this.employeeEmail = assignment.getEmployee().getEmail();
        this.role = assignment.getRole();
        this.roleName = assignment.getRoleName() == null ? assignment.getRole().replace('_', ' ') : assignment.getRoleName();
        this.payoutType = includePayoutDetails ? assignment.getPayoutType() : null;
        this.payoutRate = includePayoutDetails ? assignment.getPayoutRate() : null;
        this.payoutFrequency = includePayoutDetails ? assignment.getPayoutFrequency() : null;
        this.assignedAt = assignment.getAssignedAt();
    }
}
