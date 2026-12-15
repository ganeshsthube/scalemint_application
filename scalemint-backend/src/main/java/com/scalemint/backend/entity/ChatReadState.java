package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_read_states", uniqueConstraints = @UniqueConstraint(
        name = "uk_chat_read_state_user_conversation", columnNames = {"user_id", "conversation_key"}))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ChatReadState {
    @Id @GeneratedValue
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "conversation_key", nullable = false, length = 100)
    private String conversationKey;

    @Column(name = "read_at", nullable = false)
    private Instant readAt;
}
