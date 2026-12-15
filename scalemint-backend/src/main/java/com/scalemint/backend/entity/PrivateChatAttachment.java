package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "private_chat_attachments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PrivateChatAttachment {
    @Id @GeneratedValue
    private UUID id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id", nullable = false)
    private PrivateChatMessage message;

    @Column(nullable = false, length = 255)
    private String originalFileName;

    @Column(nullable = false, length = 100)
    private String mediaType;

    @Column(nullable = false)
    private long sizeBytes;

    @Column(nullable = false, length = 1000)
    private String filePath;

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private Instant createdAt;
}
