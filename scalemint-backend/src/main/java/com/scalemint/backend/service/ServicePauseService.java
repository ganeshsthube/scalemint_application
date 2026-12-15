package com.scalemint.backend.service;

import com.scalemint.backend.dto.ServicePauseResponse;
import com.scalemint.backend.entity.ClientPayment;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ServicePause;
import com.scalemint.backend.entity.Trial;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.ServicePauseRepository;
import com.scalemint.backend.repository.TrialRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ServicePauseService {

    private final ServicePauseRepository pauseRepository;
    private final TrialRepository trialRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final ClientPaymentRepository clientPaymentRepository;
    private final WorkspaceLifecycleService lifecycleService;

    public List<ServicePauseResponse> listForWorkspace(UUID workspaceId) {
        return pauseRepository.findByWorkspaceIdOrderByPausedAtDesc(workspaceId).stream()
                .map(ServicePauseResponse::new)
                .collect(Collectors.toList());
    }

    @Transactional
    public ServicePauseResponse pause(UUID workspaceId, String reason) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        LocalDate today = LocalDate.now(serviceZone(workspaceId));
        if (workspace.getPaidServiceStartDate() == null || workspace.getPaidServiceStartDate().isAfter(today)) {
            throw new IllegalArgumentException("Paid service must have started before it can be paused");
        }
        Trial trial = trialRepository.findByWorkspaceId(workspaceId).orElse(null);
        if (trial != null && trial.getOutcome() != Trial.TrialOutcome.CONVERTED) {
            throw new IllegalArgumentException("The trial must be converted before paid service can be paused");
        }
        if (pauseRepository.findByWorkspaceIdAndResumedAtIsNull(workspaceId).isPresent()) {
            throw new IllegalArgumentException("Service is already paused");
        }

        ClientPayment latestPayment = clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("A paid-service month must be recorded before a pause can be scheduled"));
        LocalDate periodEnd = workspace.getPaidServiceStartDate()
                .plusMonths(latestPayment.getMonthNumber())
                .plusDays(getPausedDaysSince(workspaceId, workspace.getPaidServiceStartDate()));
        LocalDate effectivePauseDate = periodEnd.isAfter(today) ? periodEnd : today;

        ServicePause pause = ServicePause.builder()
                .workspace(workspace)
                .pausedAt(effectivePauseDate)
                .reason(reason.trim())
                .previousLifecycleStage(workspace.getLifecycleStage())
                .build();
        ServicePause saved = pauseRepository.save(pause);
        if (!effectivePauseDate.isAfter(today)) {
            lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.PAUSED, "SERVICE_PAUSED_MANUALLY");
        }
        return new ServicePauseResponse(saved);
    }

    @Transactional
    public ServicePauseResponse resume(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        ServicePause pause = pauseRepository.findByWorkspaceIdAndResumedAtIsNull(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("Service is not currently paused"));
        LocalDate today = LocalDate.now(serviceZone(workspaceId));
        boolean scheduledForLater = pause.getPausedAt().isAfter(today);
        if (scheduledForLater) {
            pauseRepository.delete(pause);
            return new ServicePauseResponse(pause);
        }
        LocalDate resumedAt = today;
        if (!scheduledForLater && resumedAt.isBefore(pause.getPausedAt())) {
            throw new IllegalArgumentException("Resume date cannot be before the pause date");
        }
        pause.setResumedAt(resumedAt);
        ServicePause saved = pauseRepository.save(pause);

        BusinessWorkspace.LifecycleStage restoreStage = pause.getPreviousLifecycleStage();
        if (restoreStage == null || restoreStage == BusinessWorkspace.LifecycleStage.PAUSED) {
            boolean firstMonthReceived = clientPaymentRepository
                    .findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspaceId, 1).stream()
                    .anyMatch(payment -> payment.getStatus() == ClientPayment.PaymentStatus.RECEIVED);
            restoreStage = firstMonthReceived ? BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT
                    : trialRepository.findByWorkspaceId(workspaceId).isPresent()
                    ? BusinessWorkspace.LifecycleStage.TRIAL_ENDED
                    : BusinessWorkspace.LifecycleStage.CONTRACT_SIGNED;
        }
        lifecycleService.changeStage(workspace, restoreStage, "SERVICE_RESUMED_MANUALLY");
        return new ServicePauseResponse(saved);
    }

    // Total days paused since a given date (the last confirmed payment's due date) - not
    // lifetime-cumulative, since that date already bakes in everything before it. Used to
    // push the next billing boundary out by exactly however long the boundary pause ran. An
    // ongoing (unresumed) pause counts through today, same as the days-paused-so-far estimate.
    public long getPausedDaysSince(UUID workspaceId, LocalDate since) {
        LocalDate today = LocalDate.now(serviceZone(workspaceId));
        return pauseRepository.findByWorkspaceIdAndPausedAtGreaterThanEqual(workspaceId, since).stream()
                .filter(p -> !p.getPausedAt().isAfter(today))
                .mapToLong(p -> ChronoUnit.DAYS.between(p.getPausedAt(), p.getResumedAt() != null ? p.getResumedAt() : today))
                .sum();
    }

    // Called when an admin confirms continuation via ClientPaymentService.continueService() -
    // resolves the auto-created pause (if any) using the confirmed continuation date as
    // resumedAt. A no-op when nothing is paused, since most continuations happen without ever
    // having been paused at all.
    public void resolveActivePauseIfAny(UUID workspaceId, LocalDate resumedAt) {
        pauseRepository.findByWorkspaceIdAndResumedAtIsNull(workspaceId).ifPresent(pause -> {
            pause.setResumedAt(resumedAt);
            pauseRepository.save(pause);

            BusinessWorkspace workspace = pause.getWorkspace();
            lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT, "SERVICE_RESUMED");
        });
    }

    // Called by ClientPaymentService's daily job when a workspace has gone past its next
    // natural billing boundary with no continuation confirmed yet. pausedAt is the boundary
    // date itself, not today, so the recorded pause duration is exactly the real gap once
    // it's eventually resolved by continueService().
    @Transactional
    public void autoPause(BusinessWorkspace workspace, LocalDate pausedAt) {
        BusinessWorkspace lockedWorkspace = workspaceRepository.findByIdForUpdate(workspace.getId()).orElse(workspace);
        if (pauseRepository.findByWorkspaceIdAndResumedAtIsNull(lockedWorkspace.getId()).isPresent()) {
            return; // already paused by a previous run - nothing to do
        }

        ServicePause pause = ServicePause.builder()
                .workspace(lockedWorkspace)
                .pausedAt(pausedAt)
                .reason("Awaiting client continuation confirmation")
                .previousLifecycleStage(lockedWorkspace.getLifecycleStage())
                .build();
        pauseRepository.save(pause);

        lifecycleService.changeStage(lockedWorkspace, BusinessWorkspace.LifecycleStage.PAUSED, "SERVICE_PAUSED");
    }

    @Scheduled(fixedRate = 24 * 60 * 60 * 1000)
    @Transactional
    public void activateScheduledPauses() {
        for (ServicePause pause : pauseRepository.findByResumedAtIsNull()) {
            BusinessWorkspace workspace = workspaceRepository.findByIdForUpdate(pause.getWorkspace().getId())
                    .orElse(null);
            if (workspace == null) continue;
            LocalDate today = LocalDate.now(serviceZone(workspace.getId()));
            if (!pause.getPausedAt().isAfter(today)
                    && workspace.getLifecycleStage() != BusinessWorkspace.LifecycleStage.PAUSED) {
                lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.PAUSED, "SERVICE_PAUSE_STARTED");
            }
        }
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
