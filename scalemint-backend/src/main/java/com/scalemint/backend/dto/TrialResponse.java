package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Trial;
import lombok.Getter;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.Instant;
import java.util.UUID;

@Getter
public class TrialResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final LocalDate startDate;
    private final LocalDate endDate;
    private final Trial.DeliverableStatus websiteStatus;
    private final Trial.DeliverableStatus gbpStatus;
    private final Trial.TrialOutcome outcome;
    private final Instant outcomeAt;
    private final long daysRemaining;
    private final Instant startedAt;
    private final Instant endsAt;
    private final String timeZone;
    private final String launchEvidence;

    public TrialResponse(Trial trial) {
        this.id = trial.getId();
        this.workspaceId = trial.getWorkspace().getId();
        this.startDate = trial.getStartDate();
        this.endDate = trial.getEndDate();
        this.websiteStatus = trial.getWebsiteStatus();
        this.gbpStatus = trial.getGbpStatus();
        this.outcome = trial.getOutcome();
        this.outcomeAt = trial.getOutcomeAt();
        this.startedAt = trial.getStartedAt();
        this.endsAt = trial.getEndsAt();
        this.timeZone = trial.getTimeZone();
        this.launchEvidence = trial.getLaunchEvidence();
        long remaining = trial.getEndsAt() != null
                ? Math.max(0, (long) Math.ceil((trial.getEndsAt().toEpochMilli() - Instant.now().toEpochMilli()) / 86_400_000d))
                : ChronoUnit.DAYS.between(LocalDate.now(), trial.getEndDate());
        this.daysRemaining = Math.max(0, remaining);
    }
}
