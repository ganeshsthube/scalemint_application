package com.scalemint.backend.repository;

import com.scalemint.backend.entity.MeetingInvitationDelivery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MeetingInvitationDeliveryRepository extends JpaRepository<MeetingInvitationDelivery, UUID> {
    List<MeetingInvitationDelivery> findByMeetingIdAndSequence(UUID meetingId, int sequence);
    List<MeetingInvitationDelivery> findByMeetingIdAndSequenceOrderByRecipientEmail(UUID meetingId, int sequence);
    List<MeetingInvitationDelivery> findByMeetingId(UUID meetingId);
    List<MeetingInvitationDelivery> findByMeetingIdAndSequenceAndActionAndStatus(
            UUID meetingId,
            int sequence,
            com.scalemint.backend.entity.Meeting.InvitationAction action,
            MeetingInvitationDelivery.DeliveryStatus status);
    List<MeetingInvitationDelivery> findByMeetingIdAndSequenceAndStatus(
            UUID meetingId, int sequence, MeetingInvitationDelivery.DeliveryStatus status);
    boolean existsByMeetingIdAndSequenceAndStatus(UUID meetingId, int sequence, MeetingInvitationDelivery.DeliveryStatus status);
    boolean existsByMeetingIdAndSequenceLessThanAndStatus(UUID meetingId, int sequence, MeetingInvitationDelivery.DeliveryStatus status);
}
