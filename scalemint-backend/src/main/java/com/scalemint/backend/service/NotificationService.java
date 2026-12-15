package com.scalemint.backend.service;

import com.scalemint.backend.dto.NotificationResponse;
import com.scalemint.backend.entity.Meeting;
import com.scalemint.backend.entity.Notification;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.NotificationRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public void notifyAll(List<User> recipients, String message, String link) {
        notifyAll(recipients, message, link, null, null, null);
    }

    public void notifyAll(List<User> recipients, String message, String link, Meeting meeting,
                           LocalDateTime relatedScheduledAt, String relatedTimezone) {
        UUID eventGroupId = UUID.randomUUID();
        for (User recipient : recipients.stream().distinct().collect(Collectors.toList())) {
            notificationRepository.save(Notification.builder()
                    .eventGroupId(eventGroupId)
                    .recipient(recipient)
                    .message(message)
                    .link(link)
                    .meeting(meeting)
                    .relatedScheduledAt(relatedScheduledAt)
                    .relatedTimezone(relatedTimezone)
                    .build());
        }
    }

    // Clears out any "this meeting is coming up" notifications once the meeting is
    // cancelled or completed - they're no longer relevant at that point.
    public void deleteForMeeting(UUID meetingId) {
        notificationRepository.deleteAll(notificationRepository.findByMeetingId(meetingId));
    }

    // Admins see every notification system-wide (with who it was for); everyone else sees only their own.
    public List<NotificationResponse> listForCurrentUser() {
        UserPrincipal principal = currentPrincipal();
        List<Notification> notifications = principal.getRole() == User.Role.ADMIN
                ? notificationRepository.findAllByOrderByCreatedAtDesc()
                : notificationRepository.findByRecipientIdOrderByCreatedAtDesc(principal.getId());
        if (principal.getRole() != User.Role.ADMIN) {
            return notifications.stream().map(NotificationResponse::new).collect(Collectors.toList());
        }
        Map<String, List<Notification>> grouped = new LinkedHashMap<>();
        for (Notification notification : notifications) {
            String key = notification.getEventGroupId() == null
                    ? "legacy:" + notification.getId()
                    : notification.getEventGroupId().toString();
            grouped.computeIfAbsent(key, ignored -> new java.util.ArrayList<>()).add(notification);
        }
        return grouped.values().stream().map(NotificationResponse::new).collect(Collectors.toList());
    }

    public void markRead(UUID notificationId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new EntityNotFoundException("Notification not found: " + notificationId));
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN && notification.getEventGroupId() != null) {
            List<Notification> eventCopies = notificationRepository.findByEventGroupId(notification.getEventGroupId());
            eventCopies.forEach(copy -> copy.setRead(true));
            notificationRepository.saveAll(eventCopies);
            return;
        }
        boolean isOwner = notification.getRecipient().getId().equals(principal.getId());
        if (!isOwner && principal.getRole() != User.Role.ADMIN) {
            throw new AccessDeniedException("Not authorized for this notification");
        }
        notification.setRead(true);
        notificationRepository.save(notification);
    }

    public void delete(UUID notificationId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new EntityNotFoundException("Notification not found: " + notificationId));
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN && notification.getEventGroupId() != null) {
            notificationRepository.deleteAll(notificationRepository.findByEventGroupId(notification.getEventGroupId()));
            return;
        }
        boolean isOwner = notification.getRecipient().getId().equals(principal.getId());
        if (!isOwner && principal.getRole() != User.Role.ADMIN) {
            throw new AccessDeniedException("Not authorized for this notification");
        }
        notificationRepository.delete(notification);
    }

    public void markAllRead() {
        UserPrincipal principal = currentPrincipal();
        List<Notification> target = principal.getRole() == User.Role.ADMIN
                ? notificationRepository.findAllByOrderByCreatedAtDesc()
                : notificationRepository.findByRecipientIdOrderByCreatedAtDesc(principal.getId());
        List<Notification> unread = target.stream().filter(n -> !n.isRead()).collect(Collectors.toList());
        unread.forEach(n -> n.setRead(true));
        notificationRepository.saveAll(unread);
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
