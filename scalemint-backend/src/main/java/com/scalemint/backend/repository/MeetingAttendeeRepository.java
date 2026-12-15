package com.scalemint.backend.repository;

import com.scalemint.backend.entity.MeetingAttendee;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MeetingAttendeeRepository extends JpaRepository<MeetingAttendee, UUID> {
    List<MeetingAttendee> findByMeetingId(UUID meetingId);
    List<MeetingAttendee> findByUserId(UUID userId);
    void deleteByMeetingIdIn(List<UUID> meetingIds);
}
