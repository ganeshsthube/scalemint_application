package com.scalemint.backend.service;

import com.scalemint.backend.dto.ClientPaymentResponse;
import com.scalemint.backend.dto.ContinueServiceRequest;
import com.scalemint.backend.dto.ServicePauseResponse;
import com.scalemint.backend.dto.UpdateClientPaymentRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ClientPayment;
import com.scalemint.backend.entity.ClientPaymentStatusHistory;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.Trial;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.ClientPaymentStatusHistoryRepository;
import com.scalemint.backend.repository.PayoutRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.ArrayList;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Tracks the client's recurring monthly payments to ScaleMint. A confirmed service month
 * creates its client invoice and employee payout entries together; collection status is
 * tracked separately and does not decide whether the employee compensation entry exists.
 *
 * Month 1 is generated from paidServiceStartDate (normally 15 days after trial start).
 * Every month after that requires an admin
 * to explicitly confirm the client is continuing - via continueService() - with the exact
 * due date and amount, instead of the system silently guessing both from calendar math.
 */
@Service
@RequiredArgsConstructor
public class ClientPaymentService {

    private final ClientPaymentRepository clientPaymentRepository;
    private final ClientPaymentStatusHistoryRepository paymentHistoryRepository;
    private final PayoutRepository payoutRepository;
    private final TrialRepository trialRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final UserRepository userRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final ServicePauseService servicePauseService;
    private final WorkspaceLifecycleService lifecycleService;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final NotificationService notificationService;
    private final ResendEmailService emailService;

    @Transactional
    public List<ClientPaymentResponse> listForWorkspace(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        ensureGenerated(workspace);
        return clientPaymentRepository.findByWorkspaceIdOrderByMonthNumberAsc(workspaceId).stream()
                .map(ClientPaymentResponse::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public ClientPaymentResponse markStatus(UUID paymentId, ClientPayment.PaymentStatus status) {
        ClientPayment payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));
        UUID workspaceId = payment.getWorkspace().getId();
        workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));

        if (payment.getStatus() == status) return new ClientPaymentResponse(payment);
        if (payment.getStatus() == ClientPayment.PaymentStatus.RECEIVED) {
            throw new IllegalArgumentException("Received payments cannot be changed back to pending. Use Correct payment and provide a reason.");
        }

        if (status == ClientPayment.PaymentStatus.RECEIVED && payment.getMonthNumber() == 1) {
            Trial trial = trialRepository.findByWorkspaceId(payment.getWorkspace().getId()).orElse(null);
            if (trial != null && trial.getOutcome() != Trial.TrialOutcome.CONVERTED) {
                throw new IllegalArgumentException("The client must choose to continue after the trial before paid-service payment can be received");
            }
            List<ChecklistItem> checklist = checklistItemRepository
                    .findByWorkspaceIdOrderBySortOrderAsc(payment.getWorkspace().getId());
            ChecklistItem paymentStep = checklist.stream()
                    .filter(item -> "First month payment received".equals(item.getItemName()))
                    .findFirst().orElse(null);
            if (paymentStep != null) {
                int paymentStepIndex = checklist.indexOf(paymentStep);
                for (int i = 0; i < paymentStepIndex; i++) {
                    ChecklistItem previous = checklist.get(i);
                    if (previous.getStatus() != ChecklistItem.ItemStatus.DONE
                            && previous.getStatus() != ChecklistItem.ItemStatus.NOT_APPLICABLE) {
                        throw new IllegalArgumentException("Complete the previous checklist step first: " + previous.getItemName());
                    }
                }
            }
        }

        ClientPayment.PaymentStatus previousStatus = payment.getStatus();
        payment.setStatus(status);
        payment.setReceivedAt(status == ClientPayment.PaymentStatus.RECEIVED ? LocalDateTime.now() : null);
        ClientPayment saved = clientPaymentRepository.save(payment);
        saveStatusHistory(saved, previousStatus, status, "Admin confirmed that the client payment was received.");
        if (status == ClientPayment.PaymentStatus.RECEIVED && saved.getMonthNumber() == 1) {
            lifecycleService.changeStage(saved.getWorkspace(), BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT,
                    "FIRST_SERVICE_PAYMENT_RECEIVED");
            checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(saved.getWorkspace().getId()).stream()
                    .filter(item -> "First month payment received".equals(item.getItemName()))
                    .findFirst()
                    .ifPresent(item -> {
                        item.setStatus(ChecklistItem.ItemStatus.DONE);
                        item.setCompletedAt(LocalDateTime.now());
                        Object principal = SecurityContextHolder.getContext().getAuthentication().getPrincipal();
                        if (principal instanceof UserPrincipal userPrincipal) {
                            userRepository.findById(userPrincipal.getId()).ifPresent(item::setCompletedBy);
                        }
                        checklistItemRepository.save(item);
                    });
        }
        if (status == ClientPayment.PaymentStatus.RECEIVED) {
            BusinessWorkspace workspace = saved.getWorkspace();
            String amount = workspace.getCurrency().name() + " " + saved.getAmount().toPlainString();
            String message = "Month " + saved.getMonthNumber() + " payment of " + amount + " for "
                    + workspace.getBusinessName() + " was marked received.";
            notificationService.notifyAll(paymentAudience(workspace), message,
                    "/workspaces/" + workspace.getId());
            emailService.sendNotice(clientEmail(workspace), "Payment received by ScaleMint",
                    "Your payment was recorded", "We recorded your Month " + saved.getMonthNumber()
                            + " service payment of " + amount + " for " + workspace.getBusinessName() + ".",
                    "/workspaces/" + workspace.getId());
        }
        return new ClientPaymentResponse(saved);
    }

    @Transactional
    public ClientPaymentResponse reverseReceived(UUID paymentId, String reason) {
        ClientPayment payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));
        UUID workspaceId = payment.getWorkspace().getId();
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));
        if (payment.getStatus() != ClientPayment.PaymentStatus.RECEIVED) {
            throw new IllegalArgumentException("Only a received payment can be corrected");
        }

        final int monthNumber = payment.getMonthNumber();
        List<com.scalemint.backend.entity.Payout> relatedPayouts = payoutRepository
                .findByWorkspaceIdOrderByDueDateAsc(workspace.getId()).stream()
                .filter(payout -> (payout.getServiceMonthNumber() != null && payout.getServiceMonthNumber() == monthNumber)
                        || (monthNumber == 1 && ("SALES_CLOSER".equals(payout.getRole()) && payout.getComponent() == com.scalemint.backend.entity.Payout.PayoutComponent.SALES_CLOSER_COMMISSION
                        || (payout.getComponent() == com.scalemint.backend.entity.Payout.PayoutComponent.CONFIGURED
                        && payout.getServiceMonthNumber() == null))))
                .toList();
        if (relatedPayouts.stream().anyMatch(payout -> payout.getStatus() == com.scalemint.backend.entity.Payout.PayoutStatus.PAID)) {
            throw new IllegalArgumentException("A related employee payout is already paid. Resolve that payout before correcting this client payment.");
        }
        // Employee service compensation remains recorded if the client payment needs a
        // correction. Reversing client cash receipt must not erase work already performed.

        payment.setStatus(ClientPayment.PaymentStatus.PENDING);
        payment.setReceivedAt(null);
        ClientPayment saved = clientPaymentRepository.save(payment);
        saveStatusHistory(saved, ClientPayment.PaymentStatus.RECEIVED, ClientPayment.PaymentStatus.PENDING,
                "Correction: " + reason.trim());

        if (monthNumber == 1) {
            checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspace.getId()).stream()
                    .filter(item -> "First month payment received".equals(item.getItemName()))
                    .findFirst()
                    .ifPresent(item -> {
                        item.setStatus(ChecklistItem.ItemStatus.PENDING);
                        item.setCompletedAt(null);
                        item.setCompletedBy(null);
                        checklistItemRepository.save(item);
                    });
            if (workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT) {
                BusinessWorkspace.LifecycleStage stage = trialRepository.findByWorkspaceId(workspace.getId()).isPresent()
                        ? BusinessWorkspace.LifecycleStage.TRIAL_ENDED
                        : BusinessWorkspace.LifecycleStage.CONTRACT_SIGNED;
                lifecycleService.changeStage(workspace, stage, "FIRST_SERVICE_PAYMENT_REVERSED");
            }
        }
        return new ClientPaymentResponse(saved);
    }

    public List<com.scalemint.backend.dto.ClientPaymentStatusHistoryResponse> getStatusHistory(UUID paymentId) {
        if (!clientPaymentRepository.existsById(paymentId)) {
            throw new EntityNotFoundException("Payment not found: " + paymentId);
        }
        return paymentHistoryRepository.findByPaymentIdOrderByChangedAtAsc(paymentId).stream()
                .map(com.scalemint.backend.dto.ClientPaymentStatusHistoryResponse::new)
                .toList();
    }

    private void saveStatusHistory(ClientPayment payment, ClientPayment.PaymentStatus from,
                                   ClientPayment.PaymentStatus to, String reason) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        var actor = userRepository.findById(principal.getId()).orElse(null);
        paymentHistoryRepository.save(ClientPaymentStatusHistory.builder()
                .payment(payment)
                .fromStatus(from)
                .toStatus(to)
                .reason(reason)
                .changedBy(actor)
                .build());
    }

    // Corrects a mistaken entry (wrong date picked, wrong amount) - never allowed once the
    // client has actually been marked as having paid it, since that's settled money.
    public ClientPaymentResponse update(UUID paymentId, UpdateClientPaymentRequest request) {
        ClientPayment payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));
        if (payment.getStatus() == ClientPayment.PaymentStatus.RECEIVED) {
            throw new IllegalArgumentException("Cannot edit a payment that's already been received");
        }
        if (payment.getMonthNumber() == 1) {
            Trial trial = trialRepository.findByWorkspaceId(payment.getWorkspace().getId()).orElse(null);
            if (trial != null && request.getDueDate().isBefore(trial.getEndDate())) {
                throw new IllegalArgumentException("Paid service cannot start before the 15-day trial ends");
            }
        }
        payment.setDueDate(request.getDueDate());
        payment.setAmount(request.getAmount());
        if (payment.getMonthNumber() == 1) {
            payment.getWorkspace().setPaidServiceStartDate(request.getDueDate());
            workspaceRepository.save(payment.getWorkspace());
        }
        ClientPayment saved = clientPaymentRepository.save(payment);
        return new ClientPaymentResponse(saved);
    }

    // Manual safety valve for an entry that shouldn't exist at all - same rule as update():
    // never allowed once received.
    public void cancel(UUID paymentId) {
        ClientPayment payment = clientPaymentRepository.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId));
        if (payment.getStatus() == ClientPayment.PaymentStatus.RECEIVED) {
            throw new IllegalArgumentException("Cannot cancel a payment that's already been received");
        }
        if (payment.getMonthNumber() == 1) {
            throw new IllegalArgumentException("Month 1 is generated from the paid-service start date and cannot be cancelled. Edit its due date or decline the trial instead.");
        }
        clientPaymentRepository.delete(payment);
    }

    // Only month 1 is auto-generated - it's tied to the current paidServiceStartDate.
    // Every later month requires an explicit
    // continueService() confirmation instead of being guessed from calendar math.
    @Transactional
    public void ensureGenerated(BusinessWorkspace workspace) {
        BusinessWorkspace lockedWorkspace = workspaceRepository.findByIdForUpdate(workspace.getId())
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspace.getId()));
        Trial trial = trialRepository.findByWorkspaceId(lockedWorkspace.getId()).orElse(null);
        if (trial != null && trial.getOutcome() != Trial.TrialOutcome.CONVERTED) {
            return;
        }
        LocalDate paidServiceStartDate = lockedWorkspace.getPaidServiceStartDate();
        if (paidServiceStartDate == null || lockedWorkspace.getMonthlyFee() == null) {
            return;
        }

        // Older app versions could hit this GET path concurrently and both create Month 1.
        // Keep one legitimate record and remove only duplicate pending placeholders; never
        // discard a received payment record.
        List<ClientPayment> existingMonthOne = clientPaymentRepository
                .findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(lockedWorkspace.getId(), 1);
        if (!existingMonthOne.isEmpty()) {
            ClientPayment keeper = existingMonthOne.stream()
                    .filter(payment -> payment.getStatus() == ClientPayment.PaymentStatus.RECEIVED)
                    .findFirst()
                    .orElse(existingMonthOne.get(0));
            existingMonthOne.stream()
                    .filter(payment -> !payment.getId().equals(keeper.getId()))
                    .filter(payment -> payment.getStatus() == ClientPayment.PaymentStatus.PENDING)
                    .forEach(clientPaymentRepository::delete);
            return;
        }
        clientPaymentRepository.save(ClientPayment.builder()
                .workspace(lockedWorkspace)
                .monthNumber(1)
                .amount(lockedWorkspace.getMonthlyFee())
                .dueDate(paidServiceStartDate)
                .status(ClientPayment.PaymentStatus.PENDING)
                .build());
    }

    // Continuing always starts the next paid month at the natural month boundary (or today
    // if the decision is recorded after that boundary). Amount comes from the workspace fee.
    @Transactional
    public ClientPaymentResponse continueService(UUID workspaceId, ContinueServiceRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        if (workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.CHURNED
                || workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.COMPLETED) {
            throw new IllegalArgumentException("Ended service cannot be continued. Start a new service agreement first.");
        }

        List<ClientPayment> existingPayments = clientPaymentRepository.findByWorkspaceIdOrderByMonthNumberAsc(workspaceId);
        if (existingPayments.isEmpty()) {
            throw new IllegalArgumentException("No existing payment to continue from");
        }
        ClientPayment latest = clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("No existing payment to continue from"));

        // A double click/retry for a continuation must not create two rows for the same month.
        int nextMonth = latest.getMonthNumber() + 1;
        var existingNextMonth = existingPayments.stream()
                .filter(payment -> payment.getMonthNumber() == nextMonth)
                .findFirst();
        if (existingNextMonth.isPresent()) {
            return new ClientPaymentResponse(existingNextMonth.get());
        }

        LocalDate today = LocalDate.now(serviceZone(workspaceId));
        LocalDate naturalBoundary = computeNextBoundary(workspaceId, latest);

        // Can't confirm a renewal while the current, already-paid-for period is still running -
        // there's nothing to continue yet.
        if (today.isBefore(naturalBoundary)) {
            throw new IllegalArgumentException(
                    "The current period runs through " + naturalBoundary + " - continuation can't be confirmed yet");
        }
        LocalDate nextStartDate = naturalBoundary.isBefore(today) ? today : naturalBoundary;
        java.math.BigDecimal nextAmount = workspace.getMonthlyFee() != null ? workspace.getMonthlyFee() : latest.getAmount();

        ClientPayment saved = clientPaymentRepository.save(ClientPayment.builder()
                .workspace(workspace)
                .monthNumber(nextMonth)
                .amount(nextAmount)
                .dueDate(nextStartDate)
                .status(ClientPayment.PaymentStatus.PENDING)
                .build());

        servicePauseService.resolveActivePauseIfAny(workspaceId, nextStartDate);

        return new ClientPaymentResponse(saved);
    }

    /** Resume an actual pause and create the next client invoice for the resume date. */
    @Transactional
    public ServicePauseResponse resumeService(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        if (workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.CHURNED
                || workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.COMPLETED) {
            throw new IllegalArgumentException("Ended service cannot be resumed");
        }

        ServicePauseResponse pause = servicePauseService.resume(workspaceId);
        if (pause.getResumedAt() == null) return pause; // This only cancelled a future scheduled pause.

        List<ClientPayment> payments = clientPaymentRepository.findByWorkspaceIdOrderByMonthNumberAsc(workspaceId);
        ClientPayment latest = payments.stream()
                .max(java.util.Comparator.comparingInt(ClientPayment::getMonthNumber))
                .orElseThrow(() -> new IllegalArgumentException("A paid-service month must exist before service can resume"));
        int nextMonth = latest.getMonthNumber() + 1;
        if (payments.stream().anyMatch(payment -> payment.getMonthNumber() == nextMonth)) {
            throw new IllegalArgumentException("The next service month already has a payment entry. Review it before resuming.");
        }
        java.math.BigDecimal amount = workspace.getMonthlyFee() != null ? workspace.getMonthlyFee() : latest.getAmount();
        clientPaymentRepository.save(ClientPayment.builder()
                .workspace(workspace)
                .monthNumber(nextMonth)
                .amount(amount)
                .dueDate(pause.getResumedAt())
                .status(ClientPayment.PaymentStatus.PENDING)
                .build());
        lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT, "SERVICE_RESUMED_WITH_NEW_PERIOD");
        workspaceRepository.save(workspace);
        return pause;
    }

    /** End paid service at a period boundary without creating another invoice or payout month. */
    @Transactional
    public void endService(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        if (workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.CHURNED
                || workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.COMPLETED) return;
        Trial trial = trialRepository.findByWorkspaceId(workspaceId).orElse(null);
        if (trial != null && trial.getOutcome() != Trial.TrialOutcome.CONVERTED) {
            throw new IllegalArgumentException("Only paid service can be ended here. Use the trial decision to decline a trial.");
        }
        ClientPayment latest = clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("A paid-service month must exist before service can be ended"));
        LocalDate today = LocalDate.now(serviceZone(workspaceId));
        if (workspace.getLifecycleStage() != BusinessWorkspace.LifecycleStage.PAUSED
                && today.isBefore(computeNextBoundary(workspaceId, latest))) {
            throw new IllegalArgumentException("Service can end after the current paid month finishes");
        }
        lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.CHURNED, "PAID_SERVICE_ENDED_BY_CLIENT");
        workspaceRepository.save(workspace);
    }

    // What the frontend displays/pre-fills before the admin confirms continuation - the
    // backend is the sole source of truth for this date so the UI never has to reimplement
    // (and risk drifting from) this calculation.
    public LocalDate getNextBoundary(UUID workspaceId) {
        ClientPayment latest = clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("No existing payment to compute from"));
        return computeNextBoundary(workspaceId, latest);
    }

    // One month after the last confirmed payment, pushed further out by however many days
    // were spent paused since that payment's due date - a pause that lands mid-cycle (not on
    // a clean boundary) still correctly extends the next due date by its exact length.
    private LocalDate computeNextBoundary(UUID workspaceId, ClientPayment latestPayment) {
        LocalDate serviceAnchor = workspaceRepository.findById(workspaceId)
                .map(BusinessWorkspace::getPaidServiceStartDate)
                .orElse(null);
        if (serviceAnchor == null) {
            long pausedDays = servicePauseService.getPausedDaysSince(workspaceId, latestPayment.getDueDate());
            return latestPayment.getDueDate().plusMonths(1).plusDays(pausedDays);
        }
        long pausedDays = servicePauseService.getPausedDaysSince(workspaceId, serviceAnchor);
        return serviceAnchor.plusMonths(latestPayment.getMonthNumber()).plusDays(pausedDays);
    }

    // Daily: a workspace that's passed its next natural billing boundary (pause-adjusted) with
    // no new continueService() confirmation yet gets auto-paused, turning an otherwise
    // invisible delay into a tracked, auditable pause instead.
    @Scheduled(fixedRate = 24 * 60 * 60 * 1000)
    public void autoPauseOverdueWorkspaces() {
        for (BusinessWorkspace workspace : workspaceRepository.findByPaidServiceStartDateIsNotNull()) {
            if (workspace.getMonthlyFee() == null) {
                continue;
            }
            clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspace.getId())
                    .ifPresent(latest -> {
                        LocalDate naturalBoundary = computeNextBoundary(workspace.getId(), latest);
                        if (LocalDate.now(serviceZone(workspace.getId())).isAfter(naturalBoundary)) {
                            servicePauseService.autoPause(workspace, naturalBoundary);
                        }
                    });
        }
    }

    /** Sends one client reminder shortly before a payment is due and one if it becomes overdue. */
    @Scheduled(fixedRate = 60 * 60 * 1000)
    @Transactional
    public void sendPaymentReminders() {
        for (ClientPayment payment : clientPaymentRepository.findByStatus(ClientPayment.PaymentStatus.PENDING)) {
            BusinessWorkspace workspace = payment.getWorkspace();
            LocalDate today = LocalDate.now(serviceZone(workspace.getId()));
            long daysUntilDue = java.time.temporal.ChronoUnit.DAYS.between(today, payment.getDueDate());
            boolean dueReminder = daysUntilDue <= 3 && daysUntilDue >= 0
                    && payment.getDueReminderSentAt() == null;
            boolean overdueReminder = daysUntilDue < 0 && payment.getOverdueReminderSentAt() == null;
            if (!dueReminder && !overdueReminder) continue;

            String amount = workspace.getCurrency().name() + " " + payment.getAmount().toPlainString();
            String message = overdueReminder
                    ? "Month " + payment.getMonthNumber() + " payment of " + amount + " for "
                            + workspace.getBusinessName() + " is overdue."
                    : "Month " + payment.getMonthNumber() + " payment of " + amount + " for "
                            + workspace.getBusinessName() + " is due on " + payment.getDueDate() + ".";
            notificationService.notifyAll(paymentAudience(workspace), message,
                    "/workspaces/" + workspace.getId());
            emailService.sendNotice(clientEmail(workspace), overdueReminder
                            ? "ScaleMint payment is overdue" : "ScaleMint payment is due soon",
                    overdueReminder ? "Payment follow-up" : "Upcoming service payment",
                    message + " Please use the payment method in your agreement or contact your ScaleMint team.",
                    "/workspaces/" + workspace.getId());
            if (overdueReminder) payment.setOverdueReminderSentAt(LocalDateTime.now());
            else payment.setDueReminderSentAt(LocalDateTime.now());
            clientPaymentRepository.save(payment);
        }
    }

    private List<User> paymentAudience(BusinessWorkspace workspace) {
        List<User> audience = new ArrayList<>();
        userRepository.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT).ifPresent(audience::add);
        audience.addAll(userRepository.findByRole(User.Role.ADMIN));
        assignmentRepository.findByWorkspaceId(workspace.getId()).stream()
                .map(WorkspaceAssignment::getEmployee).forEach(audience::add);
        return audience.stream().distinct().toList();
    }

    private String clientEmail(BusinessWorkspace workspace) {
        if (workspace.getContactEmail() != null && !workspace.getContactEmail().isBlank()) {
            return workspace.getContactEmail();
        }
        return userRepository.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT)
                .map(User::getEmail).orElse(null);
    }

    private ZoneId serviceZone(UUID workspaceId) {
        String timeZone = workspaceRepository.findById(workspaceId)
                .map(BusinessWorkspace::getTimeZone)
                .orElseGet(() -> trialRepository.findByWorkspaceId(workspaceId).map(Trial::getTimeZone).orElse(null));
        try {
            return timeZone == null ? ZoneId.systemDefault() : ZoneId.of(timeZone);
        } catch (Exception ignored) {
            return ZoneId.systemDefault();
        }
    }
}
