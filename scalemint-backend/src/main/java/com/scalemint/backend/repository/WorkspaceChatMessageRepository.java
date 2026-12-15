package com.scalemint.backend.repository;

import com.scalemint.backend.entity.WorkspaceChatMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface WorkspaceChatMessageRepository extends JpaRepository<WorkspaceChatMessage, UUID> {
    Page<WorkspaceChatMessage> findByWorkspaceId(UUID workspaceId, Pageable pageable);
    Page<WorkspaceChatMessage> findByWorkspaceIdAndDirectRecipientIdIsNull(UUID workspaceId, Pageable pageable);
    Page<WorkspaceChatMessage> findByWorkspaceIdAndDirectRecipientIdIsNullAndBodyContainingIgnoreCase(
            UUID workspaceId, String body, Pageable pageable);
    List<WorkspaceChatMessage> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    @Query("select m from WorkspaceChatMessage m where m.workspace.id = :workspaceId and ((m.authorId = :viewerId and m.directRecipientId = :personId) or (m.authorId = :personId and m.directRecipientId = :viewerId)) order by m.createdAt desc")
    Page<WorkspaceChatMessage> findDirectConversation(@Param("workspaceId") UUID workspaceId,
            @Param("viewerId") UUID viewerId, @Param("personId") UUID personId, Pageable pageable);
    @Query("select m from WorkspaceChatMessage m where m.workspace.id = :workspaceId and m.directRecipientId is null order by m.createdAt desc")
    List<WorkspaceChatMessage> findLatestGroupMessage(@Param("workspaceId") UUID workspaceId, Pageable pageable);
    long countByWorkspaceIdAndDirectRecipientIdIsNullAndAuthorIdNotAndCreatedAtAfter(UUID workspaceId,
            UUID authorId, Instant createdAt);
    @Query("select m from WorkspaceChatMessage m where m.workspace.id = :workspaceId and ((m.authorId = :viewerId and m.directRecipientId = :personId) or (m.authorId = :personId and m.directRecipientId = :viewerId)) order by m.createdAt desc")
    List<WorkspaceChatMessage> findLatestDirectMessage(@Param("workspaceId") UUID workspaceId,
            @Param("viewerId") UUID viewerId, @Param("personId") UUID personId, Pageable pageable);
    void deleteByWorkspaceId(UUID workspaceId);
}
