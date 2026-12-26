package com.scalemint.backend.controller;

import com.scalemint.backend.dto.AcceptClientTeamInvitationRequest;
import com.scalemint.backend.dto.ClientTeamInviteDetails;
import com.scalemint.backend.dto.ClientTeamResponse;
import com.scalemint.backend.dto.CreateClientTeamMemberRequest;
import com.scalemint.backend.dto.CreatedClientTeamMemberResponse;
import com.scalemint.backend.dto.InviteClientTeamMemberRequest;
import com.scalemint.backend.dto.LeadWorkspaceContext;
import com.scalemint.backend.service.ClientTeamService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Slf4j
public class ClientTeamController {
    private final ClientTeamService service;

    @GetMapping("/api/workspaces/{workspaceId}/client-team")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    public ClientTeamResponse list(@PathVariable UUID workspaceId) {
        try {
            return service.list(workspaceId);
        } catch (RuntimeException exception) {
            log.error("Could not load client team for workspace {}", workspaceId, exception);
            throw exception;
        }
    }

    @PostMapping("/api/workspaces/{workspaceId}/client-team/invitations")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    @ResponseStatus(HttpStatus.CREATED)
    public ClientTeamResponse.Invitation invite(@PathVariable UUID workspaceId,
            @Valid @RequestBody InviteClientTeamMemberRequest request) { return service.invite(workspaceId, request); }

    @PostMapping("/api/workspaces/{workspaceId}/client-team/members")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedClientTeamMemberResponse createMember(@PathVariable UUID workspaceId,
            @Valid @RequestBody CreateClientTeamMemberRequest request) {
        return service.createMember(workspaceId, request);
    }

    @DeleteMapping("/api/workspaces/{workspaceId}/client-team/invitations/{invitationId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable UUID workspaceId, @PathVariable UUID invitationId) {
        service.revokeInvitation(workspaceId, invitationId);
    }

    public record MemberStatusRequest(boolean enabled) {}

    @PatchMapping("/api/workspaces/{workspaceId}/client-team/{memberId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    public ClientTeamResponse.Member setEnabled(@PathVariable UUID workspaceId, @PathVariable UUID memberId,
            @Valid @RequestBody MemberStatusRequest request) {
        return service.setEnabled(workspaceId, memberId, request.enabled());
    }

    @GetMapping("/api/workspaces/{workspaceId}/lead-context")
    public LeadWorkspaceContext leadContext(@PathVariable UUID workspaceId) { return service.leadContext(workspaceId); }

    public record TokenRequest(@NotBlank String token) {}

    @PostMapping("/api/public/client-team-invitations/inspect")
    public ClientTeamInviteDetails inspect(@Valid @RequestBody TokenRequest request) {
        return service.inspect(request.token());
    }

    @PostMapping("/api/public/client-team-invitations/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accept(@Valid @RequestBody AcceptClientTeamInvitationRequest request) { service.accept(request); }
}
