package com.scalemint.backend.dto;

import com.scalemint.backend.entity.MeetingInvitationDelivery;

import java.time.Instant;
import java.util.UUID;

public record MeetingInvitationDeliveryResponse(
        UUID id,
        String recipientName,
        String recipientEmail,
        MeetingInvitationDelivery.DeliveryStatus status,
        String lastError,
        Instant attemptedAt,
        Instant sentAt) {

    public MeetingInvitationDeliveryResponse(MeetingInvitationDelivery delivery) {
        this(delivery.getId(), delivery.getRecipientName(), delivery.getRecipientEmail(),
                delivery.getStatus(), delivery.getLastError(), delivery.getAttemptedAt(), delivery.getSentAt());
    }
}
