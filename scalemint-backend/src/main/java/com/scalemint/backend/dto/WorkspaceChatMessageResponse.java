package com.scalemint.backend.dto;

import com.scalemint.backend.entity.WorkspaceChatMessage;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record WorkspaceChatMessageResponse(
        UUID id,
        UUID workspaceId,
        UUID authorId,
        String authorName,
        String body,
        Set<UUID> mentionedUserIds,
        java.util.List<WorkspaceChatAttachmentResponse> attachments,
        Instant createdAt) {

    public WorkspaceChatMessageResponse(WorkspaceChatMessage message) {
        this(message.getId(), message.getWorkspace().getId(), message.getAuthorId(), message.getAuthorName(),
                message.getBody(), Set.copyOf(message.getMentionedUserIds()),
                message.getAttachments().stream().map(WorkspaceChatAttachmentResponse::new).toList(), message.getCreatedAt());
    }
}
