package com.scalemint.backend.dto;

import com.scalemint.backend.entity.PrivateChatAttachment;
import lombok.Getter;

import java.util.UUID;

@Getter
public class PrivateChatAttachmentResponse {
    private final UUID id;
    private final String originalFileName;
    private final String mediaType;
    private final long sizeBytes;
    private final String url;

    public PrivateChatAttachmentResponse(PrivateChatAttachment attachment) {
        this.id = attachment.getId();
        this.originalFileName = attachment.getOriginalFileName();
        this.mediaType = attachment.getMediaType();
        this.sizeBytes = attachment.getSizeBytes();
        this.url = "/chat/private/attachments/" + attachment.getId();
    }
}
