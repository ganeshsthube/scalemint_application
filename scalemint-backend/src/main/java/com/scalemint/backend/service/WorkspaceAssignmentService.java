package com.scalemint.backend.service;

import com.scalemint.backend.dto.AssignmentResponse;
import com.scalemint.backend.dto.CreateAssignmentRequest;
import com.scalemint.backend.dto.UpdateAssignmentPayoutRuleRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.EmployeeRoleDefinition;
import com.scalemint.backend.entity.Payout;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.PayoutRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkspaceAssignmentService {

    private final WorkspaceAssignmentRepository assignmentRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final PayoutRepository payoutRepository;
    private final UserRepository userRepository;
    private final TrialRepository trialRepository;
    private final EmployeeRoleService employeeRoleService;
    private final NotificationService notificationService;
    private final ResendEmailService emailService;

    // A client has exactly one person per role at a time (one sales closer, one media buyer, etc.) -
    // assigning someone new to a role that's already filled replaces the previous holder of that role,
    // rather than requiring a separate "remove" step first or allowing duplicate payouts for the same role.
    @Transactional
    public AssignmentResponse create(UUID workspaceId, CreateAssignmentRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        User employee = userRepository.findById(request.getEmployeeId())
                .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + request.getEmployeeId()));
        EmployeeRoleDefinition role = employeeRoleService.requireByCode(request.getRole());
        String employeeRoleCode = employee.getEmployeeRoleDefinition() == null
                ? employee.getRole().name()
                : employee.getEmployeeRoleDefinition().getCode();
        if (employee.getRole() == User.Role.ADMIN || employee.getRole() == User.Role.CLIENT
                || !role.getCode().equals(employeeRoleCode)) {
            throw new IllegalArgumentException("Select an employee who has the selected role");
        }

        Optional<WorkspaceAssignment> existingForRole = assignmentRepository
                .findByWorkspaceIdAndRole(workspaceId, request.getRole())
                .stream()
                .findFirst();

        if (existingForRole.isPresent()) {
            WorkspaceAssignment existing = existingForRole.get();
            if (existing.getEmployee().getId().equals(employee.getId())) {
                return new AssignmentResponse(existing);
            }
            User previousEmployee = existing.getEmployee();
            assignmentRepository.delete(existing);
            String reassignedMessage = "You are no longer assigned as " + role.getName() + " for " + workspace.getBusinessName();
            notificationService.notifyAll(List.of(previousEmployee), reassignedMessage,
                    "/dashboard");
            emailService.sendNotice(previousEmployee.getEmail(), "Client assignment updated",
                    "Your client assignment changed", reassignedMessage, "/dashboard");
        }

        WorkspaceAssignment assignment = WorkspaceAssignment.builder()
                .workspace(workspace)
                .employee(employee)
                .role(role.getCode())
                .roleName(role.getName())
                .build();

        WorkspaceAssignment saved = assignmentRepository.save(assignment);
        String assignedMessage = "You have been assigned as " + role.getName() + " for " + workspace.getBusinessName();
        notificationService.notifyAll(List.of(employee), assignedMessage, "/workspaces/" + workspaceId);
        emailService.sendNotice(employee.getEmail(), "New client assignment: " + workspace.getBusinessName(),
                "You have a new client assignment", assignedMessage, "/workspaces/" + workspaceId);
        return new AssignmentResponse(saved);
    }

    public List<AssignmentResponse> listForWorkspace(UUID workspaceId) {
        assertCanViewWorkspace(workspaceId);
        boolean isAdmin = currentPrincipal().getRole() == User.Role.ADMIN;
        return assignmentRepository.findByWorkspaceId(workspaceId).stream()
                .map(a -> new AssignmentResponse(a, isAdmin))
                .collect(Collectors.toList());
    }

    public List<AssignmentResponse> listForEmployee(UUID employeeId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() != User.Role.ADMIN && !principal.getId().equals(employeeId)) {
            throw new AccessDeniedException("Not authorized for this employee's assignments");
        }
        boolean isAdmin = principal.getRole() == User.Role.ADMIN;
        return assignmentRepository.findByEmployeeId(employeeId).stream()
                .map(a -> new AssignmentResponse(a, isAdmin))
                .collect(Collectors.toList());
    }

    @Transactional
    public void delete(UUID assignmentId) {
        WorkspaceAssignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new EntityNotFoundException("Assignment not found: " + assignmentId));
        String roleName = assignment.getRoleName() == null ? assignment.getRole().replace('_', ' ') : assignment.getRoleName();
        String message = "You are no longer assigned as " + roleName + " for "
                + assignment.getWorkspace().getBusinessName();
        assignmentRepository.delete(assignment);
        notificationService.notifyAll(List.of(assignment.getEmployee()), message, "/dashboard");
        emailService.sendNotice(assignment.getEmployee().getEmail(), "Client assignment updated",
                "Your client assignment changed", message, "/dashboard");
    }

    // @Transactional because the stale-payout cleanup below runs a derived delete query, which
    // Spring Data JPA requires an active transaction for (unlike plain save/find calls).
    @Transactional
    public AssignmentResponse updatePayoutRule(UUID assignmentId, UpdateAssignmentPayoutRuleRequest request) {
        WorkspaceAssignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new EntityNotFoundException("Assignment not found: " + assignmentId));
        if (trialRepository.findByWorkspaceId(assignment.getWorkspace().getId()).isPresent()
                && ("MEDIA_BUYER".equals(assignment.getRole())
                || "SALES_CLOSER".equals(assignment.getRole()))) {
            throw new IllegalArgumentException("Media buyer and sales closer compensation follows the ScaleMint trial and paid-service schedule");
        }
        assignment.setPayoutType(request.getPayoutType());
        assignment.setPayoutRate(request.getPayoutRate());
        assignment.setPayoutFrequency(request.getPayoutFrequency());
        WorkspaceAssignment saved = assignmentRepository.save(assignment);

        // Payouts already generated under the old rule don't reconcile themselves - clear out
        // whatever's still unpaid so the next generation cycle recreates them under the new rule.
        // Paid payouts are untouched; that's settled money, never retroactively changed.
        payoutRepository.deleteByWorkspaceIdAndEmployeeIdAndRoleAndStatus(
                assignment.getWorkspace().getId(), assignment.getEmployee().getId(), assignment.getRole(),
                Payout.PayoutStatus.PENDING);

        return new AssignmentResponse(saved);
    }

    private void assertCanViewWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean isAssigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (isAssigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's team");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
