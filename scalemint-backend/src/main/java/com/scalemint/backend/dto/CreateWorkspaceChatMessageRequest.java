package com.scalemint.backend.dto;

import jakarta.validation.constraints.Size;

import java.util.Set;
import java.util.UUID;

public record CreateWorkspaceChatMessageRequest(
        @Size(max = 5000) String body,
        @Size(max = 50) Set<UUID> mentionedUserIds) {
}
