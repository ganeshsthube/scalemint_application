package com.scalemint.backend.dto;

import com.scalemint.backend.entity.LeadFollowUp;

import java.time.Instant;
import java.util.UUID;

public record LeadFollowUpResponse(
        UUID id,
        UUID leadId,
        String action,
        Instant dueAt,
        UUID assignedToId,
        String assignedToName,
        LeadFollowUp.Status status,
        Instant reminderSentAt,
        LeadFollowUp.Outcome outcome,
        String completionNote,
        String contactMethod,
        Instant completedAt,
        String completedByName,
        Instant cancelledAt,
        String cancelledByName,
        String cancellationReason,
        Instant createdAt
) {
    public LeadFollowUpResponse(LeadFollowUp followUp) {
        this(followUp.getId(), followUp.getLead().getId(), followUp.getAction(), followUp.getDueAt(),
                followUp.getAssignedTo() == null ? null : followUp.getAssignedTo().getId(),
                followUp.getAssignedTo() == null ? null : followUp.getAssignedTo().getName(),
                followUp.getStatus(), followUp.getReminderSentAt(), followUp.getOutcome(), followUp.getCompletionNote(),
                followUp.getContactMethod() == null ? null : followUp.getContactMethod().name(),
                followUp.getCompletedAt(), followUp.getCompletedBy() == null ? null : followUp.getCompletedBy().getName(),
                followUp.getCancelledAt(), followUp.getCancelledBy() == null ? null : followUp.getCancelledBy().getName(),
                followUp.getCancellationReason(), followUp.getCreatedAt());
    }
}
