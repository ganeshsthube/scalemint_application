package com.scalemint.backend.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "workspace_chat_messages", indexes = {
        @Index(name = "idx_workspace_chat_messages_workspace_created", columnList = "workspace_id, created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkspaceChatMessage {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    // Snapshot identity keeps the conversation readable if a staff account is later removed.
    @Column(nullable = false)
    private UUID authorId;

    // Null means the workspace group chat; otherwise this is a private recipient ID.
    @Column(name = "direct_recipient_id")
    private UUID directRecipientId;

    @Column(nullable = false, length = 255)
    private String authorName;

    @Column(nullable = false, length = 5000)
    private String body;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "workspace_chat_mentions", joinColumns = @JoinColumn(name = "message_id"))
    @Column(name = "mentioned_user_id", nullable = false)
    @Builder.Default
    private Set<UUID> mentionedUserIds = new LinkedHashSet<>();

    @OneToMany(mappedBy = "message", cascade = jakarta.persistence.CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<WorkspaceChatAttachment> attachments = new ArrayList<>();

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private Instant createdAt;
}
