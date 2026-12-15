package com.scalemint.backend.dto;

import java.time.Instant;
import java.util.UUID;

public record ChatConversationResponse(
        String id,
        String type,
        String title,
        String subtitle,
        UUID workspaceId,
        UUID participantId,
        String lastMessage,
        Instant lastMessageAt,
        long unreadCount
) {}
