package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Meeting;
import com.scalemint.backend.entity.MeetingAttendee;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Getter
public class MeetingResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String workspaceName;
    private final Meeting.MeetingType type;
    private final UUID assignedUserId;
    private final String assignedUserName;
    private final LocalDateTime scheduledAt;
    private final String timezone;
    private final int durationMinutes;
    private final String meetingLink;
    private final Meeting.MeetingStatus status;
    private final String notes;
    private final String outcome;
    private final UUID checklistItemId;
    private final String invitationStatus;
    private final int invitationFailureCount;
    private final int invitationRecipientCount;
    private final List<AttendeeInfo> attendees;

    public MeetingResponse(Meeting meeting, List<MeetingAttendee> attendees, String invitationStatus,
                           int invitationFailureCount, int invitationRecipientCount) {
        this.id = meeting.getId();
        this.workspaceId = meeting.getWorkspace().getId();
        this.workspaceName = meeting.getWorkspace().getBusinessName();
        this.type = meeting.getType();
        this.assignedUserId = meeting.getAssignedUser() != null ? meeting.getAssignedUser().getId() : null;
        this.assignedUserName = meeting.getAssignedUser() != null
                ? (meeting.getAssignedUser().getName() != null ? meeting.getAssignedUser().getName() : meeting.getAssignedUser().getEmail())
                : null;
        this.scheduledAt = meeting.getScheduledAt();
        this.timezone = meeting.getTimezone();
        this.durationMinutes = meeting.getDurationMinutes();
        this.meetingLink = meeting.getMeetingLink();
        this.status = meeting.getStatus();
        this.notes = meeting.getNotes();
        this.outcome = meeting.getOutcome();
        this.checklistItemId = meeting.getChecklistItem() != null ? meeting.getChecklistItem().getId() : null;
        this.invitationStatus = invitationStatus;
        this.invitationFailureCount = invitationFailureCount;
        this.invitationRecipientCount = invitationRecipientCount;
        this.attendees = attendees.stream().map(AttendeeInfo::new).collect(Collectors.toList());
    }

    @Getter
    public static class AttendeeInfo {
        private final UUID id;
        private final String name;
        private final String email;

        public AttendeeInfo(MeetingAttendee attendee) {
            this.id = attendee.getUser().getId();
            this.name = attendee.getUser().getName();
            this.email = attendee.getUser().getEmail();
        }
    }
}
