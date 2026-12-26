package com.scalemint.backend.dto;

import com.scalemint.backend.entity.LeadContactAttempt;

import java.time.Instant;
import java.util.UUID;

public record LeadContactAttemptResponse(
        UUID id,
        LeadContactAttempt.Method method,
        LeadContactAttempt.Outcome outcome,
        String note,
        Instant attemptedAt,
        UUID createdById,
        String createdByName
) {
    public LeadContactAttemptResponse(LeadContactAttempt attempt) {
        this(attempt.getId(), attempt.getMethod(), attempt.getOutcome(), attempt.getNote(), attempt.getAttemptedAt(),
                attempt.getCreatedBy() == null ? null : attempt.getCreatedBy().getId(),
                attempt.getCreatedBy() == null ? "Former team member" : attempt.getCreatedBy().getName());
    }
}
