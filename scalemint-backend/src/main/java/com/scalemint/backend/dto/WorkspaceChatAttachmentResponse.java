package com.scalemint.backend.dto;

import com.scalemint.backend.entity.WorkspaceChatAttachment;

import java.util.UUID;

public record WorkspaceChatAttachmentResponse(UUID id, String originalFileName, String mediaType, long sizeBytes, String url) {
    public WorkspaceChatAttachmentResponse(WorkspaceChatAttachment attachment) {
        this(attachment.getId(), attachment.getOriginalFileName(), attachment.getMediaType(), attachment.getSizeBytes(),
                "/workspaces/" + attachment.getMessage().getWorkspace().getId() + "/chat/attachments/" + attachment.getId());
    }
}
