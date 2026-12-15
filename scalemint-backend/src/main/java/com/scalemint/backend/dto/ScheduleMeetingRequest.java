package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Meeting;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
public class ScheduleMeetingRequest {

    @NotNull
    private Meeting.MeetingType type;

    private UUID assignedUserId;

    @NotNull
    private LocalDateTime scheduledAt;

    @NotBlank
    private String timezone;

    private UUID checklistItemId;

    private String meetingLink;

    // Extra attendees beyond assignedUserId - e.g. admin joining a call, or a second employee
    private List<UUID> attendeeIds;
}
