package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateTrialRequest;
import com.scalemint.backend.dto.TrialResponse;
import com.scalemint.backend.dto.UpdateTrialStatusRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ClientPayment;
import com.scalemint.backend.entity.Trial;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TrialService {

    private final TrialRepository trialRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final ClientPaymentRepository clientPaymentRepository;
    private final ClientPaymentService clientPaymentService;
    private final PayoutService payoutService;
    private final WorkspaceLifecycleService lifecycleService;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final ResendEmailService emailService;
    private final ChecklistItemService checklistItemService;

    @Transactional
    public TrialResponse start(java.util.UUID workspaceId, CreateTrialRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        assertCanAccessWorkspace(workspaceId);
        checklistItemService.assertTrialCanStart(workspaceId);

        if (!Integer.valueOf(15).equals(request.getDurationDays())) {
            throw new IllegalArgumentException("ScaleMint trials must be 15 days");
        }

        if (trialRepository.findByWorkspaceId(workspaceId).isPresent()) {
            throw new IllegalArgumentException("A trial already exists for this workspace");
        }

        final ZoneId clientZone;
        try {
            clientZone = ZoneId.of(request.getTimeZone());
        } catch (Exception ex) {
            throw new IllegalArgumentException("Use a valid client time zone, such as America/New_York");
        }
        ZonedDateTime startAtClientZone = request.getStartedAt().atZone(clientZone);
        if (startAtClientZone.toInstant().isAfter(Instant.now())) {
            throw new IllegalArgumentException("The first live delivery time cannot be in the future");
        }
        ZonedDateTime endAtClientZone = startAtClientZone.plusDays(request.getDurationDays());
        LocalDate start = startAtClientZone.toLocalDate();
        Trial trial = Trial.builder()
                .workspace(workspace)
                .startDate(start)
                .endDate(endAtClientZone.toLocalDate())
                .startedAt(startAtClientZone.toInstant())
                .endsAt(endAtClientZone.toInstant())
                .timeZone(clientZone.getId())
                .launchEvidence(request.getLaunchEvidence().trim())
                .build();

        Trial saved = trialRepository.save(trial);

        workspace = lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE, "TRIAL_STARTED");
        workspace.setTrialStartDate(start);
        workspace.setPaidServiceStartDate(endAtClientZone.toLocalDate());
        workspaceRepository.save(workspace);

        String startedMessage = "The 15-day free trial has started for " + workspace.getBusinessName() + ".";
        notificationService.notifyAll(trialAudience(workspace), startedMessage, "/workspaces/" + workspaceId);
        emailService.sendNotice(clientEmail(workspace), "Your ScaleMint free trial has started",
                "Your 15-day trial is underway", startedMessage + " It is scheduled to end on "
                        + endAtClientZone.toLocalDate() + ".", "/workspaces/" + workspaceId);

        return new TrialResponse(saved);
    }

    @Transactional
    public TrialResponse updateLaunch(java.util.UUID workspaceId, CreateTrialRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        assertCanAccessWorkspace(workspaceId);
        Trial trial = trialRepository.findByWorkspaceId(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("No trial found for this workspace"));
        if (trial.getOutcome() != null) {
            throw new IllegalArgumentException("The trial decision has already been recorded");
        }
        LocalDate previousTrialEnd = trial.getEndDate();
        boolean serviceDateWasAutomatic = workspace.getPaidServiceStartDate() == null
                || workspace.getPaidServiceStartDate().equals(previousTrialEnd);
        if (!Integer.valueOf(15).equals(request.getDurationDays())) {
            throw new IllegalArgumentException("ScaleMint trials must be 15 days");
        }
        if (clientPaymentRepository.findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspaceId, 1).stream()
                .anyMatch(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.RECEIVED)) {
            throw new IllegalArgumentException("Trial dates cannot be changed after the first service payment is received");
        }
        ZoneId clientZone = parseZone(request.getTimeZone());
        ZonedDateTime startAtClientZone = request.getStartedAt().atZone(clientZone);
        if (startAtClientZone.toInstant().isAfter(Instant.now())) {
            throw new IllegalArgumentException("The first live delivery time cannot be in the future");
        }
        ZonedDateTime endAtClientZone = startAtClientZone.plusDays(request.getDurationDays());
        trial.setStartDate(startAtClientZone.toLocalDate());
        trial.setEndDate(endAtClientZone.toLocalDate());
        trial.setStartedAt(startAtClientZone.toInstant());
        trial.setEndsAt(endAtClientZone.toInstant());
        trial.setTimeZone(clientZone.getId());
        trial.setLaunchEvidence(request.getLaunchEvidence().trim());
        workspace.setTrialStartDate(startAtClientZone.toLocalDate());
        if (serviceDateWasAutomatic) {
            workspace.setPaidServiceStartDate(endAtClientZone.toLocalDate());
        }
        if (serviceDateWasAutomatic) {
            updatePendingMonthOneDate(workspaceId, endAtClientZone.toLocalDate());
        }
        workspaceRepository.save(workspace);
        return new TrialResponse(trialRepository.save(trial));
    }

    private ZoneId parseZone(String timeZone) {
        try {
            return ZoneId.of(timeZone);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Use a valid client time zone, such as America/New_York");
        }
    }

    private void updatePendingMonthOneDate(java.util.UUID workspaceId, LocalDate serviceStartDate) {
        clientPaymentRepository.findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspaceId, 1).stream()
                .filter(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.PENDING)
                .forEach(payment -> {
                    payment.setDueDate(serviceStartDate);
                    clientPaymentRepository.save(payment);
                });
    }

    public TrialResponse getByWorkspace(java.util.UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        Trial trial = trialRepository.findByWorkspaceId(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("No trial found for this workspace"));
        return new TrialResponse(trial);
    }

    public TrialResponse updateStatus(java.util.UUID workspaceId, UpdateTrialStatusRequest request) {
        assertCanAccessWorkspace(workspaceId);
        Trial trial = trialRepository.findByWorkspaceId(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("No trial found for this workspace"));

        if (request.getWebsiteStatus() != null) {
            trial.setWebsiteStatus(request.getWebsiteStatus());
        }
        if (request.getGbpStatus() != null) {
            trial.setGbpStatus(request.getGbpStatus());
        }

        Trial saved = trialRepository.save(trial);
        return new TrialResponse(saved);
    }

    @Transactional
    public TrialResponse updateOutcome(java.util.UUID workspaceId, Trial.TrialOutcome outcome, LocalDate requestedServiceStartDate) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        Trial trial = trialRepository.findByWorkspaceId(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("No trial found for this workspace"));

        if (outcome == Trial.TrialOutcome.EXTENDED) {
            throw new IllegalArgumentException("Trial extensions are not supported yet. Choose Continue or Decline.");
        }
        if (trial.getOutcome() != null) {
            if (trial.getOutcome() == outcome) return new TrialResponse(trial);
            throw new IllegalArgumentException("The trial decision has already been recorded");
        }
        checklistItemService.assertTrialDecisionCanBeRecorded(workspaceId);
        if (trial.getEndsAt() != null && Instant.now().isBefore(trial.getEndsAt())) {
            throw new IllegalArgumentException("The Continue or Decline decision can be recorded after the 15-day trial ends");
        }
        if (outcome == Trial.TrialOutcome.CONVERTED
                && (workspace.getMonthlyFee() == null || workspace.getMonthlyFee().signum() <= 0)) {
            throw new IllegalArgumentException("Set the paid-service monthly fee before confirming that the client will continue");
        }
        if (outcome == Trial.TrialOutcome.CONVERTED) {
            if (requestedServiceStartDate == null) {
                throw new IllegalArgumentException("Choose the paid-service start date before confirming Continue");
            }
            if (requestedServiceStartDate.isBefore(trial.getEndDate())) {
                throw new IllegalArgumentException("Paid service cannot start before the trial end date " + trial.getEndDate());
            }
        }
        if (outcome == Trial.TrialOutcome.DECLINED
                && assignmentRepository.findByWorkspaceIdAndRole(workspaceId, "MEDIA_BUYER").isEmpty()) {
            throw new IllegalArgumentException("Assign the media buyer before recording a declined-trial decision");
        }

        var monthOnePayments = clientPaymentRepository
                .findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspaceId, 1);
        if (outcome == Trial.TrialOutcome.DECLINED && !monthOnePayments.isEmpty()) {
            if (monthOnePayments.stream().anyMatch(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.RECEIVED)) {
                throw new IllegalArgumentException("A trial cannot be declined after paid service payment has been received");
            }
            clientPaymentRepository.deleteAll(monthOnePayments);
        }

        trial.setOutcome(outcome);
        trial.setOutcomeAt(Instant.now());
        if (outcome == Trial.TrialOutcome.DECLINED) {
            workspace.setPaidServiceStartDate(null);
            checklistItemService.markPaidServiceStepsNotApplicable(workspaceId);
        } else {
            workspace.setPaidServiceStartDate(requestedServiceStartDate);
        }
        Trial saved = trialRepository.save(trial);

        BusinessWorkspace.LifecycleStage stage = outcome == Trial.TrialOutcome.DECLINED
                ? BusinessWorkspace.LifecycleStage.DECLINED
                : BusinessWorkspace.LifecycleStage.TRIAL_ENDED;
        lifecycleService.changeStage(workspace, stage, outcome == Trial.TrialOutcome.DECLINED ? "TRIAL_DECLINED" : "TRIAL_CONVERTED");
        workspaceRepository.save(workspace);

        if (outcome == Trial.TrialOutcome.CONVERTED) {
            clientPaymentService.ensureGenerated(workspace);
        }
        payoutService.generateForWorkspace(workspace);

        String decision = outcome == Trial.TrialOutcome.CONVERTED ? "continue with paid service" : "declined paid service";
        String decisionMessage = "The client chose to " + decision + " for " + workspace.getBusinessName() + ".";
        notificationService.notifyAll(trialAudience(workspace), decisionMessage, "/workspaces/" + workspaceId);
        emailService.sendNotice(clientEmail(workspace), outcome == Trial.TrialOutcome.CONVERTED
                        ? "Your ScaleMint service is continuing" : "Your ScaleMint trial has ended",
                outcome == Trial.TrialOutcome.CONVERTED ? "Paid service is confirmed" : "Your trial has ended",
                outcome == Trial.TrialOutcome.CONVERTED
                        ? "Your 15-day trial is complete and your paid service is continuing. Your ScaleMint team will follow up with the next steps."
                        : "Your 15-day trial is complete. Thank you for trying ScaleMint. Contact your ScaleMint representative if you would like to discuss service again.",
                "/workspaces/" + workspaceId);

        return new TrialResponse(saved);
    }

    /** Sends each trial reminder once, using the client's calendar date and timezone. */
    @Scheduled(fixedRate = 60 * 60 * 1000)
    @Transactional
    public void sendTrialEndReminders() {
        for (Trial trial : trialRepository.findByOutcomeIsNullAndStartedAtIsNotNull()) {
            ZoneId zone = parseZoneOrDefault(trial.getTimeZone());
            LocalDate clientToday = LocalDate.now(zone);
            long daysRemaining = java.time.temporal.ChronoUnit.DAYS.between(clientToday, trial.getEndDate());
            if (daysRemaining != 3 && daysRemaining != 1) continue;
            boolean alreadySent = daysRemaining == 3
                    ? trial.getThreeDayReminderSentAt() != null : trial.getOneDayReminderSentAt() != null;
            if (alreadySent) continue;

            BusinessWorkspace workspace = trial.getWorkspace();
            String message = "The free trial for " + workspace.getBusinessName() + " ends in "
                    + daysRemaining + (daysRemaining == 1 ? " day." : " days.");
            notificationService.notifyAll(trialAudience(workspace), message, "/workspaces/" + workspace.getId());
            emailService.sendNotice(clientEmail(workspace), "ScaleMint trial ends in " + daysRemaining
                            + (daysRemaining == 1 ? " day" : " days"), "Your trial is almost complete",
                    message + " Please contact your ScaleMint team about what you would like to do next.",
                    "/workspaces/" + workspace.getId());
            if (daysRemaining == 3) trial.setThreeDayReminderSentAt(Instant.now());
            else trial.setOneDayReminderSentAt(Instant.now());
            trialRepository.save(trial);
        }
    }

    private List<User> trialAudience(BusinessWorkspace workspace) {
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

    private ZoneId parseZoneOrDefault(String zone) {
        try { return ZoneId.of(zone); } catch (Exception ignored) { return ZoneId.of("UTC"); }
    }

    private void assertCanAccessWorkspace(java.util.UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's trial");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
