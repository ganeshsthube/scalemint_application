package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CompleteMeetingRequest;
import com.scalemint.backend.dto.MeetingResponse;
import com.scalemint.backend.dto.MeetingInvitationDeliveryResponse;
import com.scalemint.backend.dto.RescheduleMeetingRequest;
import com.scalemint.backend.dto.ScheduleMeetingRequest;
import com.scalemint.backend.service.MeetingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class MeetingController {

    private final MeetingService meetingService;

    @PostMapping("/api/workspaces/{workspaceId}/meetings")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public MeetingResponse schedule(@PathVariable UUID workspaceId, @Valid @RequestBody ScheduleMeetingRequest request) {
        return meetingService.schedule(workspaceId, request);
    }

    @GetMapping("/api/workspaces/{workspaceId}/meetings")
    public List<MeetingResponse> list(@PathVariable UUID workspaceId) {
        return meetingService.listForWorkspace(workspaceId);
    }

    @GetMapping("/api/meetings/my")
    public List<MeetingResponse> myMeetings() {
        return meetingService.listForCurrentUser();
    }

    @GetMapping("/api/checklist/{checklistItemId}/meeting")
    public MeetingResponse getForChecklistItem(@PathVariable UUID checklistItemId) {
        return meetingService.getForChecklistItem(checklistItemId);
    }

    @PatchMapping("/api/meetings/{meetingId}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public MeetingResponse updateStatus(@PathVariable UUID meetingId, @Valid @RequestBody CompleteMeetingRequest request) {
        return meetingService.updateStatus(meetingId, request);
    }

    @PatchMapping("/api/meetings/{meetingId}/schedule")
    @PreAuthorize("hasRole('ADMIN')")
    public MeetingResponse reschedule(@PathVariable UUID meetingId, @Valid @RequestBody RescheduleMeetingRequest request) {
        return meetingService.reschedule(meetingId, request);
    }

    @PostMapping("/api/meetings/{meetingId}/invitations/retry")
    @PreAuthorize("hasRole('ADMIN')")
    public MeetingResponse retryInvitations(@PathVariable UUID meetingId) {
        return meetingService.retryInvitations(meetingId);
    }

    @GetMapping("/api/meetings/{meetingId}/invitations")
    @PreAuthorize("hasRole('ADMIN')")
    public List<MeetingInvitationDeliveryResponse> invitationDeliveries(@PathVariable UUID meetingId) {
        return meetingService.invitationDeliveryDetails(meetingId);
    }
}
