package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Meeting;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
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

    @Min(15)
    @Max(240)
    private Integer durationMinutes = 60;

    private UUID checklistItemId;

    private String meetingLink;

    // Optional ScaleMint employee attendees. The scheduling admin is added by the service;
    // assignedUserId remains for compatibility with existing callers and meetings.
    private List<UUID> attendeeIds;
}
