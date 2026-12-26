package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ClientTeamInvitation;
import com.scalemint.backend.entity.User;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ClientTeamResponse(List<Member> members, List<Invitation> pendingInvitations) {
    public record Member(UUID id, String name, String email, String role, boolean active, boolean primary,
                         Instant createdAt) {
        public Member(User user) {
            this(user.getId(), user.getName(), user.getEmail(),
                    user.getRole() == User.Role.CLIENT ? "Client admin" : "Client team member",
                    user.isEnabled(), user.getRole() == User.Role.CLIENT,
                    user.getCreatedAt() == null ? null : user.getCreatedAt().atZone(java.time.ZoneId.systemDefault()).toInstant());
        }
    }

    public record Invitation(UUID id, String name, String email, Instant expiresAt, Instant createdAt, String inviteUrl) {
        public Invitation(ClientTeamInvitation invite) {
            this(invite.getId(), invite.getName(), invite.getEmail(), invite.getExpiresAt(), invite.getCreatedAt(), null);
        }
    }
}
