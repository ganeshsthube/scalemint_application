package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
    List<Notification> findByRecipientIdOrderByCreatedAtDesc(UUID recipientId);
    List<Notification> findAllByOrderByCreatedAtDesc();
    List<Notification> findByMeetingId(UUID meetingId);
    List<Notification> findByEventGroupId(UUID eventGroupId);
    long countByRecipientIdAndReadFalse(UUID recipientId);
    void deleteByMeetingIdIn(List<UUID> meetingIds);
    void deleteByRecipientIdIn(List<UUID> recipientIds);
    void deleteByLinkStartingWith(String linkPrefix);
}
