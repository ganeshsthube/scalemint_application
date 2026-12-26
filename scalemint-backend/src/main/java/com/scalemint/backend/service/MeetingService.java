package com.scalemint.backend.service;

import com.scalemint.backend.dto.CompleteMeetingRequest;
import com.scalemint.backend.dto.MeetingResponse;
import com.scalemint.backend.dto.MeetingInvitationDeliveryResponse;
import com.scalemint.backend.dto.RescheduleMeetingRequest;
import com.scalemint.backend.dto.ScheduleMeetingRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.Meeting;
import com.scalemint.backend.entity.MeetingAttendee;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.MeetingAttendeeRepository;
import com.scalemint.backend.repository.MeetingRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.time.ZoneId;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MeetingService {

    private final MeetingRepository meetingRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final UserRepository userRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final MeetingAttendeeRepository meetingAttendeeRepository;
    private final NotificationService notificationService;
    private final WorkspaceLifecycleService lifecycleService;
    private final MeetingInvitationService meetingInvitationService;

    public MeetingResponse schedule(UUID workspaceId, ScheduleMeetingRequest request) {
        validateTimezone(request.getTimezone());
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        Meeting.MeetingBuilder builder = Meeting.builder()
                .workspace(workspace)
                .type(request.getType())
                .scheduledAt(request.getScheduledAt())
                .timezone(request.getTimezone())
                .durationMinutes(request.getDurationMinutes() == null ? 60 : request.getDurationMinutes())
                .meetingLink(request.getMeetingLink());

        User assignedUser = null;
        if (request.getAssignedUserId() != null) {
            assignedUser = userRepository.findById(request.getAssignedUserId())
                    .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + request.getAssignedUserId()));
            requireScaleMintEmployee(assignedUser);
            builder.assignedUser(assignedUser);
        }

        if (request.getChecklistItemId() != null) {
            ChecklistItem item = checklistItemRepository.findById(request.getChecklistItemId())
                    .orElseThrow(() -> new EntityNotFoundException("Checklist item not found: " + request.getChecklistItemId()));
            builder.checklistItem(item);
        }

        // The admin who schedules the meeting is always a participant. Additional IDs are
        // limited to ScaleMint employees; the client's account is included by the invitation
        // and notification flows from the workspace itself.
        UserPrincipal principal = currentPrincipal();
        User organizer = userRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("Meeting organizer not found"));
        if (organizer.getRole() != User.Role.ADMIN) {
            throw new AccessDeniedException("Only an admin can schedule a workspace meeting");
        }

        Map<UUID, User> participantUsers = new LinkedHashMap<>();
        participantUsers.put(organizer.getId(), organizer);
        if (request.getAttendeeIds() != null) {
            for (UUID attendeeId : request.getAttendeeIds()) {
                User attendeeUser = userRepository.findById(attendeeId)
                        .orElseThrow(() -> new EntityNotFoundException("User not found: " + attendeeId));
                requireScaleMintEmployee(attendeeUser);
                participantUsers.put(attendeeUser.getId(), attendeeUser);
            }
        }

        Meeting saved = meetingRepository.save(builder.build());
        if (saved.getType() == Meeting.MeetingType.SALES_CALL) {
            lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.CALL_SCHEDULED, "SALES_CALL_SCHEDULED");
        }
        List<MeetingAttendee> attendees = participantUsers.values().stream()
                .map(participant -> meetingAttendeeRepository.save(MeetingAttendee.builder()
                        .meeting(saved)
                        .user(participant)
                        .build()))
                .collect(Collectors.toList());

        // No baked-in time string here - each recipient sees the time converted to their own
        // timezone on the frontend (e.g. India-based staff see IST, not the client's local time).
        String message = request.getType().name().replace('_', ' ') + " scheduled for " + workspace.getBusinessName();
        String link = "/workspaces/" + workspaceId + "/meetings?meetingId=" + saved.getId();
        notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                request.getScheduledAt(), request.getTimezone());

        meetingInvitationService.sendInitial(saved, attendees);

        return response(saved, attendees);
    }

    public List<MeetingResponse> listForWorkspace(UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        UserPrincipal principal = currentPrincipal();
        List<Meeting> meetings = meetingRepository.findByWorkspaceId(workspaceId);

        // Admin and the client see every meeting on the account. An employee only sees
        // meetings they're actually part of - a call that's just admin and the client
        // (e.g. a sensitive/personal discussion) shouldn't show up for every assigned
        // employee just because they work on this client.
        if (principal.getRole() != User.Role.ADMIN && principal.getRole() != User.Role.CLIENT) {
            meetings = meetings.stream()
                    .filter(m -> isParticipant(m, principal.getId()))
                    .collect(Collectors.toList());
        }

        return meetings.stream()
                .map(m -> response(m, meetingAttendeeRepository.findByMeetingId(m.getId())))
                .collect(Collectors.toList());
    }

    // Cross-workspace "my schedule" view - every upcoming call this user is part of (assigned
    // to, or an attendee on) across all the clients they work with, in one list.
    public List<MeetingResponse> listForCurrentUser() {
        UserPrincipal principal = currentPrincipal();
        List<Meeting> assigned = meetingRepository.findByAssignedUserId(principal.getId());
        List<Meeting> asAttendee = meetingAttendeeRepository.findByUserId(principal.getId()).stream()
                .map(MeetingAttendee::getMeeting)
                .collect(Collectors.toList());

        Map<UUID, Meeting> byId = new LinkedHashMap<>();
        for (Meeting m : assigned) {
            byId.put(m.getId(), m);
        }
        for (Meeting m : asAttendee) {
            byId.put(m.getId(), m);
        }

        return byId.values().stream()
                .filter(m -> m.getStatus() == Meeting.MeetingStatus.SCHEDULED)
                .sorted(Comparator.comparing(Meeting::getScheduledAt))
                .map(m -> response(m, meetingAttendeeRepository.findByMeetingId(m.getId())))
                .collect(Collectors.toList());
    }

    public MeetingResponse getForChecklistItem(UUID checklistItemId) {
        Meeting meeting = meetingRepository.findByChecklistItemId(checklistItemId)
                .orElseThrow(() -> new EntityNotFoundException("No meeting scheduled for this step"));
        assertCanAccessWorkspace(meeting.getWorkspace().getId());

        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() != User.Role.ADMIN && principal.getRole() != User.Role.CLIENT
                && !isParticipant(meeting, principal.getId())) {
            throw new AccessDeniedException("Not authorized for this meeting");
        }

        return response(meeting, meetingAttendeeRepository.findByMeetingId(meeting.getId()));
    }

    private boolean isParticipant(Meeting meeting, UUID userId) {
        if (meeting.getAssignedUser() != null && meeting.getAssignedUser().getId().equals(userId)) {
            return true;
        }
        return meetingAttendeeRepository.findByMeetingId(meeting.getId()).stream()
                .anyMatch(a -> a.getUser().getId().equals(userId));
    }

    @Transactional
    public MeetingResponse updateStatus(UUID meetingId, CompleteMeetingRequest request) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new EntityNotFoundException("Meeting not found: " + meetingId));

        Meeting.MeetingStatus previousStatus = meeting.getStatus();
        Meeting.MeetingStatus newStatus = request.getStatus();
        if (newStatus == null) {
            throw new IllegalArgumentException("Choose a valid meeting status");
        }
        if (newStatus == Meeting.MeetingStatus.CANCELLED && previousStatus != Meeting.MeetingStatus.CANCELLED) {
            meeting.setInvitationSequence(meeting.getInvitationSequence() + 1);
            meeting.setLastInvitationAction(Meeting.InvitationAction.CANCEL);
        }
        boolean reopened = newStatus == Meeting.MeetingStatus.SCHEDULED && previousStatus != Meeting.MeetingStatus.SCHEDULED;
        if (reopened) {
            int nextSequence = meeting.getInvitationSequence() + 1;
            meeting.setInvitationSequence(nextSequence);
            meeting.setLastInvitationAction(meetingInvitationService.actionForReschedule(meetingId, nextSequence));
        }
        meeting.setStatus(newStatus);
        if (request.getOutcome() != null) {
            meeting.setOutcome(request.getOutcome());
        }
        if (request.getNotes() != null) {
            meeting.setNotes(request.getNotes().trim());
        }
        Meeting saved = meetingRepository.saveAndFlush(meeting);
        if (newStatus == Meeting.MeetingStatus.COMPLETED && previousStatus != Meeting.MeetingStatus.COMPLETED
                && saved.getType() == Meeting.MeetingType.SALES_CALL) {
            lifecycleService.changeStage(saved.getWorkspace(), BusinessWorkspace.LifecycleStage.CALL_COMPLETED, "SALES_CALL_COMPLETED");
        }

        // Once a meeting is cancelled or completed, the "it's coming up" notification is no
        // longer useful - clear it out. A cancellation also gets a fresh notice so everyone
        // who was expecting the call knows not to show up.
        if (newStatus != Meeting.MeetingStatus.SCHEDULED) {
            notificationService.deleteForMeeting(meetingId);
        }

        if (newStatus == Meeting.MeetingStatus.CANCELLED && previousStatus != Meeting.MeetingStatus.CANCELLED) {
            String message = saved.getType().name().replace('_', ' ') + " for "
                    + saved.getWorkspace().getBusinessName() + " has been cancelled";
            String link = "/workspaces/" + saved.getWorkspace().getId() + "/meetings?meetingId=" + saved.getId();
            notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                    saved.getScheduledAt(), saved.getTimezone());
            meetingInvitationService.sendCancellation(saved, meetingAttendeeRepository.findByMeetingId(saved.getId()));
        }

        if (reopened) {
            String message = saved.getType().name().replace('_', ' ') + " for "
                    + saved.getWorkspace().getBusinessName() + " is scheduled again";
            String link = "/workspaces/" + saved.getWorkspace().getId() + "/meetings?meetingId=" + saved.getId();
            notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                    saved.getScheduledAt(), saved.getTimezone());
            meetingInvitationService.sendReschedule(saved, meetingAttendeeRepository.findByMeetingId(saved.getId()));
        }

        return response(saved, meetingAttendeeRepository.findByMeetingId(saved.getId()));
    }

    public MeetingResponse reschedule(UUID meetingId, RescheduleMeetingRequest request) {
        validateTimezone(request.getTimezone());
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new EntityNotFoundException("Meeting not found: " + meetingId));
        if (meeting.getStatus() != Meeting.MeetingStatus.SCHEDULED) {
            throw new IllegalArgumentException("Only scheduled meetings can be rescheduled");
        }
        int nextSequence = meeting.getInvitationSequence() + 1;
        meeting.setScheduledAt(request.getScheduledAt());
        meeting.setTimezone(request.getTimezone());
        if (request.getDurationMinutes() != null) meeting.setDurationMinutes(request.getDurationMinutes());
        meeting.setMeetingLink(request.getMeetingLink());
        meeting.setInvitationSequence(nextSequence);
        meeting.setLastInvitationAction(meetingInvitationService.actionForReschedule(meetingId, nextSequence));
        Meeting saved = meetingRepository.save(meeting);
        List<MeetingAttendee> attendees = meetingAttendeeRepository.findByMeetingId(saved.getId());

        notificationService.deleteForMeeting(meetingId);
        String message = saved.getType().name().replace('_', ' ') + " for "
                + saved.getWorkspace().getBusinessName() + " has been rescheduled";
        String link = "/workspaces/" + saved.getWorkspace().getId() + "/meetings?meetingId=" + saved.getId();
        notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                saved.getScheduledAt(), saved.getTimezone());
        meetingInvitationService.sendReschedule(saved, attendees);
        return response(saved, attendees);
    }

    public MeetingResponse retryInvitations(UUID meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new EntityNotFoundException("Meeting not found: " + meetingId));
        meetingInvitationService.retryLatestFailed(meeting);
        return response(meeting, meetingAttendeeRepository.findByMeetingId(meetingId));
    }

    public List<MeetingInvitationDeliveryResponse> invitationDeliveryDetails(UUID meetingId) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new EntityNotFoundException("Meeting not found: " + meetingId));
        return meetingInvitationService.deliveryDetails(meeting);
    }

    private MeetingResponse response(Meeting meeting, List<MeetingAttendee> attendees) {
        MeetingInvitationService.InvitationSummary summary = meetingInvitationService.summary(meeting);
        return new MeetingResponse(meeting, attendees, summary.status(), summary.failureCount(), summary.recipientCount());
    }

    private void validateTimezone(String timezone) {
        try {
            ZoneId.of(timezone);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Choose a valid meeting timezone");
        }
    }

    private void requireScaleMintEmployee(User user) {
        if (!user.isEnabled() || user.getRole() == User.Role.ADMIN || user.getRole() == User.Role.CLIENT
                || user.getRole() == User.Role.CLIENT_TEAM_MEMBER) {
            throw new IllegalArgumentException("Select an active ScaleMint employee as a meeting attendee");
        }
    }

    private List<User> collectMeetingAudience(Meeting meeting) {
        List<User> users = new ArrayList<>();
        if (meeting.getAssignedUser() != null) {
            users.add(meeting.getAssignedUser());
        }
        meetingAttendeeRepository.findByMeetingId(meeting.getId())
                .forEach(attendee -> users.add(attendee.getUser()));
        userRepository.findByWorkspaceIdAndRole(meeting.getWorkspace().getId(), User.Role.CLIENT)
                .ifPresent(users::add);
        return users;
    }

    private void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's meetings");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
