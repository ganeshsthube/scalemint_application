package com.scalemint.backend.service;

import com.scalemint.backend.dto.CompleteMeetingRequest;
import com.scalemint.backend.dto.MeetingResponse;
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

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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

    public MeetingResponse schedule(UUID workspaceId, ScheduleMeetingRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        Meeting.MeetingBuilder builder = Meeting.builder()
                .workspace(workspace)
                .type(request.getType())
                .scheduledAt(request.getScheduledAt())
                .timezone(request.getTimezone())
                .meetingLink(request.getMeetingLink());

        User assignedUser = null;
        if (request.getAssignedUserId() != null) {
            assignedUser = userRepository.findById(request.getAssignedUserId())
                    .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + request.getAssignedUserId()));
            builder.assignedUser(assignedUser);
        }

        if (request.getChecklistItemId() != null) {
            ChecklistItem item = checklistItemRepository.findById(request.getChecklistItemId())
                    .orElseThrow(() -> new EntityNotFoundException("Checklist item not found: " + request.getChecklistItemId()));
            builder.checklistItem(item);
        }

        Meeting saved = meetingRepository.save(builder.build());
        if (saved.getType() == Meeting.MeetingType.SALES_CALL) {
            lifecycleService.changeStage(workspace, BusinessWorkspace.LifecycleStage.CALL_SCHEDULED, "SALES_CALL_SCHEDULED");
        }

        List<MeetingAttendee> attendees = new ArrayList<>();
        if (request.getAttendeeIds() != null) {
            for (UUID attendeeId : request.getAttendeeIds()) {
                User attendeeUser = userRepository.findById(attendeeId)
                        .orElseThrow(() -> new EntityNotFoundException("User not found: " + attendeeId));
                attendees.add(meetingAttendeeRepository.save(MeetingAttendee.builder()
                        .meeting(saved)
                        .user(attendeeUser)
                        .build()));
            }
        }

        // No baked-in time string here - each recipient sees the time converted to their own
        // timezone on the frontend (e.g. India-based staff see IST, not the client's local time).
        String message = request.getType().name().replace('_', ' ') + " scheduled for " + workspace.getBusinessName();
        String link = "/workspaces/" + workspaceId + "/meetings?meetingId=" + saved.getId();
        notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                request.getScheduledAt(), request.getTimezone());

        return new MeetingResponse(saved, attendees);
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
                .map(m -> new MeetingResponse(m, meetingAttendeeRepository.findByMeetingId(m.getId())))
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
                .map(m -> new MeetingResponse(m, meetingAttendeeRepository.findByMeetingId(m.getId())))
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

        return new MeetingResponse(meeting, meetingAttendeeRepository.findByMeetingId(meeting.getId()));
    }

    private boolean isParticipant(Meeting meeting, UUID userId) {
        if (meeting.getAssignedUser() != null && meeting.getAssignedUser().getId().equals(userId)) {
            return true;
        }
        return meetingAttendeeRepository.findByMeetingId(meeting.getId()).stream()
                .anyMatch(a -> a.getUser().getId().equals(userId));
    }

    public MeetingResponse updateStatus(UUID meetingId, CompleteMeetingRequest request) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new EntityNotFoundException("Meeting not found: " + meetingId));

        Meeting.MeetingStatus newStatus = request.getStatus();
        meeting.setStatus(newStatus);
        if (request.getOutcome() != null) {
            meeting.setOutcome(request.getOutcome());
        }
        Meeting saved = meetingRepository.save(meeting);
        if (newStatus == Meeting.MeetingStatus.COMPLETED && saved.getType() == Meeting.MeetingType.SALES_CALL) {
            lifecycleService.changeStage(saved.getWorkspace(), BusinessWorkspace.LifecycleStage.CALL_COMPLETED, "SALES_CALL_COMPLETED");
        }

        // Once a meeting is cancelled or completed, the "it's coming up" notification is no
        // longer useful - clear it out. A cancellation also gets a fresh notice so everyone
        // who was expecting the call knows not to show up.
        if (newStatus == Meeting.MeetingStatus.CANCELLED || newStatus == Meeting.MeetingStatus.COMPLETED) {
            notificationService.deleteForMeeting(meetingId);
        }

        if (newStatus == Meeting.MeetingStatus.CANCELLED) {
            String message = saved.getType().name().replace('_', ' ') + " for "
                    + saved.getWorkspace().getBusinessName() + " has been cancelled";
            String link = "/workspaces/" + saved.getWorkspace().getId() + "/meetings?meetingId=" + saved.getId();
            notificationService.notifyAll(collectMeetingAudience(saved), message, link, saved,
                    saved.getScheduledAt(), saved.getTimezone());
        }

        return new MeetingResponse(saved, meetingAttendeeRepository.findByMeetingId(saved.getId()));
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
