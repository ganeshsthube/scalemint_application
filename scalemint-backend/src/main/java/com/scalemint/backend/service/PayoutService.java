package com.scalemint.backend.service;

import com.scalemint.backend.dto.PayoutResponse;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ClientPayment;
import com.scalemint.backend.entity.Payout;
import com.scalemint.backend.entity.Trial;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.PayoutRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Generates payouts owed to ScaleMint staff. Every assigned team member on a workspace
 * (sales closer, media buyer, account manager, developer, designer - whoever's assigned)
 * can have their own payout rule: a flat rupee amount or a percentage of the client's
 * monthly fee, paid either once or every month. A confirmed paid-service month creates
 * its employee payout records alongside the client invoice; payment receipt is tracked
 * separately and does not erase compensation for work already performed.
 */
@Service
@RequiredArgsConstructor
public class PayoutService {

    private final PayoutRepository payoutRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final ClientPaymentRepository clientPaymentRepository;
    private final ClientPaymentService clientPaymentService;
    private final TrialRepository trialRepository;
    private final NotificationService notificationService;
    private final ResendEmailService emailService;

    @Transactional
    public List<PayoutResponse> listForWorkspace(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        ensureGenerated(workspace);
        return payoutRepository.findByWorkspaceIdOrderByDueDateAsc(workspaceId).stream()
                .map(PayoutResponse::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public void generateForWorkspace(BusinessWorkspace workspace) {
        BusinessWorkspace lockedWorkspace = workspaceRepository.findByIdForUpdate(workspace.getId())
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspace.getId()));
        ensureGenerated(lockedWorkspace);
    }

    @Transactional
    public void generateForWorkspace(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        ensureGenerated(workspace);
    }

    @Transactional
    public List<PayoutResponse> listForEmployee(UUID employeeId) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (principal.getRole() != User.Role.ADMIN && !principal.getId().equals(employeeId)) {
            throw new AccessDeniedException("Not authorized for this employee's payouts");
        }
        ensureAllGenerated();
        return payoutRepository.findByEmployeeIdOrderByDueDateAsc(employeeId).stream()
                .map(PayoutResponse::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public List<PayoutResponse> listAll() {
        ensureAllGenerated();
        return payoutRepository.findAllByOrderByDueDateAsc().stream()
                .map(PayoutResponse::new)
                .collect(Collectors.toList());
    }

    public PayoutResponse markStatus(UUID payoutId, Payout.PayoutStatus status) {
        Payout payout = payoutRepository.findById(payoutId)
                .orElseThrow(() -> new EntityNotFoundException("Payout not found: " + payoutId));
        if (payout.getStatus() == status) return new PayoutResponse(payout);
        if (payout.getStatus() == Payout.PayoutStatus.PAID && status == Payout.PayoutStatus.PENDING) {
            throw new IllegalArgumentException("A paid employee payout cannot be changed back to pending");
        }
        payout.setStatus(status);
        payout.setPaidAt(status == Payout.PayoutStatus.PAID ? LocalDateTime.now() : null);
        Payout saved = payoutRepository.save(payout);
        if (status == Payout.PayoutStatus.PAID) {
            String amount = saved.getCurrency() == null ? saved.getAmount().toPlainString()
                    : saved.getCurrency().name() + " " + saved.getAmount().toPlainString();
            String message = "Your " + (saved.getRoleName() == null ? saved.getRole() : saved.getRoleName())
                    + " payout of " + amount + " for " + saved.getWorkspace().getBusinessName() + " was marked paid.";
            notificationService.notifyAll(List.of(saved.getEmployee()), message,
                    "/dashboard");
            emailService.sendNotice(saved.getEmployee().getEmail(), "ScaleMint payout marked paid",
                    "Your payout was marked paid", message, "/dashboard");
        }
        return new PayoutResponse(saved);
    }

    public PayoutResponse updateAmount(UUID payoutId, BigDecimal amount) {
        Payout payout = payoutRepository.findById(payoutId)
                .orElseThrow(() -> new EntityNotFoundException("Payout not found: " + payoutId));
        if (payout.getStatus() == Payout.PayoutStatus.PAID) {
            throw new IllegalArgumentException("A paid employee payout cannot be edited");
        }
        payout.setAmount(amount);
        Payout saved = payoutRepository.save(payout);
        return new PayoutResponse(saved);
    }

    // Manual safety valve for a wrongly-generated payout (e.g. a stray row left over from before
    // a payout rule was corrected). Never allowed on a PAID payout - that's settled money.
    public void cancel(UUID payoutId) {
        Payout payout = payoutRepository.findById(payoutId)
                .orElseThrow(() -> new EntityNotFoundException("Payout not found: " + payoutId));
        if (payout.getStatus() == Payout.PayoutStatus.PAID) {
            throw new IllegalArgumentException("Cannot cancel a payout that's already been paid");
        }
        payoutRepository.delete(payout);
    }

    private void ensureAllGenerated() {
        workspaceRepository.findAll().forEach(this::ensureGenerated);
    }

    private void ensureGenerated(BusinessWorkspace workspace) {
        Trial trial = trialRepository.findByWorkspaceId(workspace.getId()).orElse(null);
        List<WorkspaceAssignment> assignments = assignmentRepository.findByWorkspaceId(workspace.getId());
        boolean trialBasedMarketingService = trial != null;
        if (trialBasedMarketingService && trial.getOutcome() == Trial.TrialOutcome.DECLINED) {
            generateTrialDeclinePayout(workspace, trial, assignments);
            return;
        }
        if (trialBasedMarketingService && trial.getOutcome() != Trial.TrialOutcome.CONVERTED) return;
        if (workspace.getPaidServiceStartDate() == null || workspace.getMonthlyFee() == null) return;

        clientPaymentService.ensureGenerated(workspace);

        // Employee compensation is tied to a confirmed service month, not to when the
        // client payment is collected. Pending client invoices therefore still create
        // the matching employee payout entries.
        List<ClientPayment> servicePayments = clientPaymentRepository
                .findByWorkspaceIdOrderByMonthNumberAsc(workspace.getId());
        if (servicePayments.isEmpty()) {
            return;
        }
        ClientPayment firstMonthPayment = servicePayments.stream()
                .filter(p -> p.getMonthNumber() == 1)
                .findFirst()
                .orElse(null);
        boolean firstMonthExists = firstMonthPayment != null;

        for (WorkspaceAssignment assignment : assignments) {
            if (trialBasedMarketingService && "MEDIA_BUYER".equals(assignment.getRole())) {
                generateMediaBuyerPayouts(workspace, assignment, servicePayments);
                continue;
            }
            if (trialBasedMarketingService && "SALES_CLOSER".equals(assignment.getRole())) {
                if (firstMonthPayment != null) generateSalesCloserCommission(workspace, assignment, firstMonthPayment);
                continue;
            }
            if (assignment.getPayoutType() == null
                    || assignment.getPayoutRate() == null
                    || assignment.getPayoutFrequency() == null) {
                continue; // no payout configured for this team member on this client
            }

            BigDecimal amount = computeAmount(assignment, workspace.getMonthlyFee());

            if (assignment.getPayoutFrequency() == WorkspaceAssignment.PayoutFrequency.ONE_TIME) {
                if (!firstMonthExists) {
                    continue;
                }
                var existingPayout = payoutRepository.findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNullAndComponent(
                        workspace.getId(), assignment.getEmployee().getId(), assignment.getRole(), Payout.PayoutComponent.CONFIGURED);
                if (existingPayout.isPresent()) {
                    Payout payout = existingPayout.get();
                    if (payout.getStatus() == Payout.PayoutStatus.PENDING) {
                        payout.setAmount(amount);
                        payout.setCurrency(workspace.getCurrency());
                        payout.setDueDate(firstMonthPayment.getDueDate());
                        payoutRepository.save(payout);
                    }
                    continue;
                }
                payoutRepository.save(Payout.builder()
                        .workspace(workspace)
                        .employee(assignment.getEmployee())
                        .role(assignment.getRole())
                        .roleName(assignment.getRoleName())
                        .amount(amount)
                        .component(Payout.PayoutComponent.CONFIGURED)
                        .currency(workspace.getCurrency())
                        .dueDate(firstMonthPayment.getDueDate())
                        .status(Payout.PayoutStatus.PENDING)
                        .build());
            } else {
                for (ClientPayment payment : servicePayments) {
                    int month = payment.getMonthNumber();
                    var existingPayout = payoutRepository.findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumber(
                            workspace.getId(), assignment.getEmployee().getId(), assignment.getRole(), month);
                    if (existingPayout.isPresent()) {
                        Payout payout = existingPayout.get();
                        if (payout.getStatus() == Payout.PayoutStatus.PENDING) {
                            payout.setAmount(amount);
                            payout.setCurrency(workspace.getCurrency());
                            payout.setDueDate(payment.getDueDate());
                            payoutRepository.save(payout);
                        }
                        continue;
                    }
                    payoutRepository.save(Payout.builder()
                            .workspace(workspace)
                            .employee(assignment.getEmployee())
                            .role(assignment.getRole())
                            .roleName(assignment.getRoleName())
                            .serviceMonthNumber(month)
                            .amount(amount)
                            .component(Payout.PayoutComponent.CONFIGURED)
                            .currency(workspace.getCurrency())
                            .dueDate(payment.getDueDate())
                            .status(Payout.PayoutStatus.PENDING)
                            .build());
                }
            }
        }
        if (trialBasedMarketingService && firstMonthPayment != null
                && assignments.stream().noneMatch(a -> "SALES_CLOSER".equals(a.getRole()))
                && workspace.getSalesCloser() != null) {
            generateSalesCloserCommission(workspace, workspace.getSalesCloser(),
                    "SALES_CLOSER", "Sales Closer", firstMonthPayment);
        }
    }

    private void generateTrialDeclinePayout(BusinessWorkspace workspace, Trial trial, List<WorkspaceAssignment> assignments) {
        assignments.stream()
                .filter(assignment -> "MEDIA_BUYER".equals(assignment.getRole()))
                .findFirst()
                .ifPresent(assignment -> {
                    Payout.PayoutComponent component = Payout.PayoutComponent.TRIAL_DECLINE;
                    if (payoutRepository.existsByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNullAndComponent(
                            workspace.getId(), assignment.getEmployee().getId(), assignment.getRole(), component)) return;

                    LocalDateTime decisionAt = trial.getOutcomeAt() != null
                            ? LocalDateTime.ofInstant(trial.getOutcomeAt(), trialZone(trial))
                            : LocalDateTime.now();
                    payoutRepository.save(Payout.builder()
                            .workspace(workspace)
                            .employee(assignment.getEmployee())
                            .role(assignment.getRole())
                            .roleName(assignment.getRoleName())
                            .amount(new BigDecimal("2500"))
                            .component(component)
                            .currency(BusinessWorkspace.Currency.INR)
                            .dueDate(decisionAt.toLocalDate())
                            .status(Payout.PayoutStatus.PENDING)
                            .build());
                });
    }

    private void generateMediaBuyerPayouts(BusinessWorkspace workspace, WorkspaceAssignment assignment, List<ClientPayment> servicePayments) {
        for (ClientPayment payment : servicePayments) {
            int month = payment.getMonthNumber();
            if (month <= 3) {
                addMediaBuyerPayout(workspace, assignment, payment, Payout.PayoutComponent.MEDIA_BUYER_BASE,
                        new BigDecimal("10000"));
                if (month == 1) {
                    addMediaBuyerPayout(workspace, assignment, payment,
                            Payout.PayoutComponent.MEDIA_BUYER_FIRST_MONTH_COMPENSATION, new BigDecimal("2500"));
                } else if (month == 3) {
                    addMediaBuyerPayout(workspace, assignment, payment,
                            Payout.PayoutComponent.MEDIA_BUYER_THIRD_MONTH_COMPENSATION, new BigDecimal("5000"));
                }
            } else {
                addMediaBuyerPayout(workspace, assignment, payment,
                        Payout.PayoutComponent.MEDIA_BUYER_LATER_MONTH_SALARY, new BigDecimal("12500"));
            }
        }
    }

    private void addMediaBuyerPayout(BusinessWorkspace workspace, WorkspaceAssignment assignment, ClientPayment payment,
                                     Payout.PayoutComponent component, BigDecimal amount) {
        LocalDate payoutDueDate = payment.getDueDate().plusMonths(1);
        var existing = payoutRepository.findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberAndComponent(
                workspace.getId(), assignment.getEmployee().getId(), assignment.getRole(), payment.getMonthNumber(), component);
        if (existing.isPresent()) {
            Payout payout = existing.get();
            if (payout.getStatus() == Payout.PayoutStatus.PENDING) {
                payout.setAmount(amount);
                payout.setCurrency(BusinessWorkspace.Currency.INR);
                payout.setDueDate(payoutDueDate);
                payoutRepository.save(payout);
            }
            return;
        }
        payoutRepository.save(Payout.builder()
                .workspace(workspace)
                .employee(assignment.getEmployee())
                .role(assignment.getRole())
                .roleName(assignment.getRoleName())
                .serviceMonthNumber(payment.getMonthNumber())
                .amount(amount)
                .component(component)
                .currency(BusinessWorkspace.Currency.INR)
                .dueDate(payoutDueDate)
                .status(Payout.PayoutStatus.PENDING)
                .build());
    }

    private void generateSalesCloserCommission(BusinessWorkspace workspace, WorkspaceAssignment assignment, ClientPayment firstMonthPayment) {
        generateSalesCloserCommission(workspace, assignment.getEmployee(), assignment.getRole(), assignment.getRoleName(), firstMonthPayment);
    }

    private void generateSalesCloserCommission(BusinessWorkspace workspace, User employee,
                                               String role, String roleName, ClientPayment firstMonthPayment) {
        Payout.PayoutComponent component = Payout.PayoutComponent.SALES_CLOSER_COMMISSION;
        BigDecimal amount = workspace.getMonthlyFee().multiply(new BigDecimal("20"))
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        var existing = payoutRepository.findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNullAndComponent(
                workspace.getId(), employee.getId(), role, component);
        if (existing.isPresent()) {
            Payout payout = existing.get();
            if (payout.getStatus() == Payout.PayoutStatus.PENDING) {
                payout.setAmount(amount);
                payout.setCurrency(workspace.getCurrency());
                payout.setDueDate(firstMonthPayment.getDueDate());
                payoutRepository.save(payout);
            }
            return;
        }
        payoutRepository.save(Payout.builder()
                .workspace(workspace)
                .employee(employee)
                .role(role)
                .roleName(roleName)
                .amount(amount)
                .component(component)
                .currency(workspace.getCurrency())
                .dueDate(firstMonthPayment.getDueDate())
                .status(Payout.PayoutStatus.PENDING)
                .build());
    }

    private ZoneId trialZone(Trial trial) {
        try {
            return ZoneId.of(trial.getTimeZone());
        } catch (Exception ignored) {
            return ZoneId.of("Asia/Kolkata");
        }
    }

    private BigDecimal computeAmount(WorkspaceAssignment assignment, BigDecimal monthlyFee) {
        if (assignment.getPayoutType() == WorkspaceAssignment.PayoutType.PERCENTAGE) {
            return monthlyFee.multiply(assignment.getPayoutRate())
                    .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        }
        return assignment.getPayoutRate().setScale(2, RoundingMode.HALF_UP);
    }
}
