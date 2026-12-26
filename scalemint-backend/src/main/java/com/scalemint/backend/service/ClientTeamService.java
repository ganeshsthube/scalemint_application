package com.scalemint.backend.service;

import com.scalemint.backend.dto.AcceptClientTeamInvitationRequest;
import com.scalemint.backend.dto.ClientTeamInviteDetails;
import com.scalemint.backend.dto.ClientTeamResponse;
import com.scalemint.backend.dto.CreateClientTeamMemberRequest;
import com.scalemint.backend.dto.CreatedClientTeamMemberResponse;
import com.scalemint.backend.dto.InviteClientTeamMemberRequest;
import com.scalemint.backend.dto.LeadWorkspaceContext;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ClientTeamInvitation;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ClientTeamInvitationRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ClientTeamService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int INVITE_DAYS = 7;

    private final ClientTeamInvitationRepository invitationRepository;
    private final UserRepository userRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final PasswordEncoder passwordEncoder;
    private final ResendEmailService emailService;

    @Transactional(readOnly = true)
    public ClientTeamResponse list(UUID workspaceId) {
        assertManager(workspaceId);
        List<ClientTeamResponse.Member> members = userRepository.findByWorkspaceIdAndRoleOrderByCreatedAtAsc(workspaceId, User.Role.CLIENT).stream()
                .map(ClientTeamResponse.Member::new).toList();
        members = java.util.stream.Stream.concat(members.stream(),
                userRepository.findByWorkspaceIdAndRoleOrderByCreatedAtAsc(workspaceId, User.Role.CLIENT_TEAM_MEMBER).stream()
                        .map(ClientTeamResponse.Member::new)).toList();
        List<ClientTeamResponse.Invitation> pending = invitationRepository
                .findByWorkspaceIdAndStatusAndExpiresAtAfterOrderByCreatedAtDesc(workspaceId,
                        ClientTeamInvitation.Status.PENDING, Instant.now())
                .stream().map(ClientTeamResponse.Invitation::new).toList();
        return new ClientTeamResponse(members, pending);
    }

    @Transactional(readOnly = true)
    public LeadWorkspaceContext leadContext(UUID workspaceId) {
        UserPrincipal principal = principal();
        if (principal.getRole() == User.Role.ADMIN) {
            // Admin may inspect any lead workspace.
        } else if ((principal.getRole() == User.Role.CLIENT || principal.getRole() == User.Role.CLIENT_TEAM_MEMBER)
                && workspaceId.equals(principal.getWorkspaceId())) {
            // Client users receive only the small, non-financial context needed for the lead screen.
        } else {
            throw new AccessDeniedException("Not authorized for this workspace");
        }
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found"));
        return new LeadWorkspaceContext(workspace.getId(), workspace.getBusinessName(),
                workspace.getCurrency().name(), workspace.getTimeZone());
    }

    @Transactional
    public ClientTeamResponse.Invitation invite(UUID workspaceId, InviteClientTeamMemberRequest request) {
        assertManager(workspaceId);
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new IllegalArgumentException("An account already uses this email. Reactivate its client team access if it belongs to this workspace.");
        }
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found"));
        invitationRepository.findFirstByWorkspaceIdAndEmailIgnoreCaseAndStatusAndExpiresAtAfter(
                workspaceId, email, ClientTeamInvitation.Status.PENDING, Instant.now()).ifPresent(existing -> {
            existing.setStatus(ClientTeamInvitation.Status.REVOKED);
            invitationRepository.save(existing);
        });

        byte[] random = new byte[32];
        RANDOM.nextBytes(random);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        Instant expiresAt = Instant.now().plus(INVITE_DAYS, ChronoUnit.DAYS);
        ClientTeamInvitation invite = invitationRepository.save(ClientTeamInvitation.builder()
                .workspace(workspace)
                .name(request.name().trim())
                .email(email)
                .tokenHash(hashToken(token))
                .expiresAt(expiresAt)
                .invitedBy(currentUser())
                .build());
        String invitePath = "/accept-client-invite?token=" + token;
        emailService.sendNotice(email, "You are invited to manage leads in ScaleMint",
                "Join " + workspace.getBusinessName(),
                "You have been invited to your client's ScaleMint lead workspace. Accept the invitation to set a password. This link expires in seven days.",
                invitePath);
        return new ClientTeamResponse.Invitation(invite.getId(), invite.getName(), invite.getEmail(),
                invite.getExpiresAt(), invite.getCreatedAt(), emailService.frontendLink(invitePath));
    }

    @Transactional
    public CreatedClientTeamMemberResponse createMember(UUID workspaceId, CreateClientTeamMemberRequest request) {
        assertManager(workspaceId);
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new IllegalArgumentException("An account already uses this email. Reactivate its client team access if it belongs to this workspace.");
        }
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found"));

        String initialPassword = request.initialPassword();
        if (initialPassword == null || initialPassword.isBlank()) {
            byte[] random = new byte[18];
            RANDOM.nextBytes(random);
            initialPassword = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        }
        User member = userRepository.save(User.builder()
                .name(request.name().trim())
                .email(email)
                .passwordHash(passwordEncoder.encode(initialPassword))
                .role(User.Role.CLIENT_TEAM_MEMBER)
                .workspace(workspace)
                .enabled(true)
                .build());
        return new CreatedClientTeamMemberResponse(new ClientTeamResponse.Member(member), initialPassword);
    }

    @Transactional
    public void revokeInvitation(UUID workspaceId, UUID invitationId) {
        assertManager(workspaceId);
        ClientTeamInvitation invite = invitationRepository.findById(invitationId)
                .filter(item -> item.getWorkspace().getId().equals(workspaceId))
                .orElseThrow(() -> new EntityNotFoundException("Invitation not found"));
        if (invite.getStatus() == ClientTeamInvitation.Status.PENDING) {
            invite.setStatus(ClientTeamInvitation.Status.REVOKED);
            invitationRepository.save(invite);
        }
    }

    @Transactional
    public ClientTeamResponse.Member setEnabled(UUID workspaceId, UUID memberId, boolean enabled) {
        assertManager(workspaceId);
        User member = userRepository.findById(memberId)
                .filter(user -> user.getWorkspace() != null && user.getWorkspace().getId().equals(workspaceId)
                        && user.getRole() == User.Role.CLIENT_TEAM_MEMBER)
                .orElseThrow(() -> new EntityNotFoundException("Client team member not found"));
        member.setEnabled(enabled);
        return new ClientTeamResponse.Member(userRepository.save(member));
    }

    @Transactional(readOnly = true)
    public ClientTeamInviteDetails inspect(String token) {
        ClientTeamInvitation invite = invitationRepository.findByTokenHash(hashToken(token))
                .filter(item -> item.getStatus() == ClientTeamInvitation.Status.PENDING)
                .filter(item -> item.getExpiresAt().isAfter(Instant.now()))
                .orElseThrow(() -> new IllegalArgumentException("This invitation is invalid, expired, or already used."));
        return new ClientTeamInviteDetails(invite.getName(), invite.getEmail(),
                invite.getWorkspace().getBusinessName(), invite.getExpiresAt());
    }

    @Transactional
    public void accept(AcceptClientTeamInvitationRequest request) {
        ClientTeamInvitation invite = invitationRepository.lockByTokenHash(hashToken(request.token()))
                .filter(item -> item.getStatus() == ClientTeamInvitation.Status.PENDING)
                .filter(item -> item.getExpiresAt().isAfter(Instant.now()))
                .orElseThrow(() -> new IllegalArgumentException("This invitation is invalid, expired, or already used."));
        if (userRepository.findByEmailIgnoreCase(invite.getEmail()).isPresent()) {
            throw new IllegalArgumentException("An account already uses this email. Contact your client administrator.");
        }
        userRepository.save(User.builder()
                .name(invite.getName())
                .email(invite.getEmail())
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(User.Role.CLIENT_TEAM_MEMBER)
                .workspace(invite.getWorkspace())
                .enabled(true)
                .build());
        invite.setStatus(ClientTeamInvitation.Status.ACCEPTED);
        invite.setAcceptedAt(Instant.now());
        invitationRepository.save(invite);
    }

    private void assertManager(UUID workspaceId) {
        UserPrincipal principal = principal();
        if (principal.getRole() == User.Role.ADMIN) return;
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) return;
        throw new AccessDeniedException("Only this client's admin can manage client team members");
    }

    private User currentUser() {
        return userRepository.findById(principal().getId())
                .orElseThrow(() -> new EntityNotFoundException("Current user not found"));
    }

    private UserPrincipal principal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    private String hashToken(String token) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception exception) {
            throw new IllegalStateException("Token hashing is unavailable", exception);
        }
    }
}
