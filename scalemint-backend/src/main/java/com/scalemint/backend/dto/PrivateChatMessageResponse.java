package com.scalemint.backend.dto;

import com.scalemint.backend.entity.PrivateChatMessage;
import lombok.Getter;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Getter
public class PrivateChatMessageResponse {
    private final UUID id;
    private final UUID authorId;
    private final String authorName;
    private final String body;
    private final List<PrivateChatAttachmentResponse> attachments;
    private final Instant createdAt;

    public PrivateChatMessageResponse(PrivateChatMessage message) {
        this.id = message.getId();
        this.authorId = message.getSenderId();
        this.authorName = message.getAuthorName();
        this.body = message.getBody();
        this.attachments = message.getAttachments().stream().map(PrivateChatAttachmentResponse::new).toList();
        this.createdAt = message.getCreatedAt();
    }
}
