package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ClientTeamInvitation;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClientTeamInvitationRepository extends JpaRepository<ClientTeamInvitation, UUID> {
    List<ClientTeamInvitation> findByWorkspaceIdAndStatusAndExpiresAtAfterOrderByCreatedAtDesc(
            UUID workspaceId, ClientTeamInvitation.Status status, Instant now);

    Optional<ClientTeamInvitation> findFirstByWorkspaceIdAndEmailIgnoreCaseAndStatusAndExpiresAtAfter(
            UUID workspaceId, String email, ClientTeamInvitation.Status status, Instant now);

    Optional<ClientTeamInvitation> findByTokenHash(String tokenHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select invite from ClientTeamInvitation invite where invite.tokenHash = :tokenHash")
    Optional<ClientTeamInvitation> lockByTokenHash(@Param("tokenHash") String tokenHash);

    void deleteByWorkspaceId(UUID workspaceId);
}
