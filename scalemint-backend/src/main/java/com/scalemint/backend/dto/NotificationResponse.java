package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Notification;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.UUID;
import java.util.stream.Collectors;

@Getter
public class NotificationResponse {
    private final UUID id;
    private final String message;
    private final String link;
    private final UUID meetingId;
    private final UUID workspaceId;
    private final boolean read;
    private final LocalDateTime relatedScheduledAt;
    private final String relatedTimezone;
    private final LocalDateTime createdAt;
    private final UUID recipientId;
    private final String recipientName;

    public NotificationResponse(Notification notification) {
        this.id = notification.getId();
        this.message = notification.getMessage();
        this.link = notification.getLink();
        this.meetingId = notification.getMeeting() == null ? null : notification.getMeeting().getId();
        this.workspaceId = notification.getMeeting() == null || notification.getMeeting().getWorkspace() == null
                ? null : notification.getMeeting().getWorkspace().getId();
        this.read = notification.isRead();
        this.relatedScheduledAt = notification.getRelatedScheduledAt();
        this.relatedTimezone = notification.getRelatedTimezone();
        this.createdAt = notification.getCreatedAt();
        this.recipientId = notification.getRecipient().getId();
        this.recipientName = notification.getRecipient().getName() != null
                ? notification.getRecipient().getName()
                : notification.getRecipient().getEmail();
    }

    public NotificationResponse(List<Notification> eventCopies) {
        Notification first = eventCopies.get(0);
        this.id = first.getId();
        this.message = first.getMessage();
        this.link = first.getLink();
        this.meetingId = first.getMeeting() == null ? null : first.getMeeting().getId();
        this.workspaceId = first.getMeeting() == null || first.getMeeting().getWorkspace() == null
                ? null : first.getMeeting().getWorkspace().getId();
        this.read = eventCopies.stream().allMatch(Notification::isRead);
        this.relatedScheduledAt = first.getRelatedScheduledAt();
        this.relatedTimezone = first.getRelatedTimezone();
        this.createdAt = eventCopies.stream().map(Notification::getCreatedAt)
                .filter(java.util.Objects::nonNull).max(LocalDateTime::compareTo).orElse(first.getCreatedAt());
        this.recipientId = first.getRecipient().getId();
        this.recipientName = eventCopies.stream()
                .map(n -> n.getRecipient().getName() != null ? n.getRecipient().getName() : n.getRecipient().getEmail())
                .collect(Collectors.collectingAndThen(Collectors.toCollection(LinkedHashSet::new), names -> String.join(", ", names)));
    }
}
