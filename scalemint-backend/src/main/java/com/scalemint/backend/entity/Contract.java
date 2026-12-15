package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "contracts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Contract {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @ManyToOne
    @JoinColumn(name = "checklist_item_id")
    private ChecklistItem checklistItem;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ContractType contractType;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private ContractStatus status = ContractStatus.DRAFT;

    // Server-side storage path - never exposed directly to clients
    private String documentPath;
    private String originalFileName;

    // Set once the client signs a PDF/image contract - a copy of the original with the
    // signature + date burned in. Viewing/downloading prefers this over documentPath once present.
    private String signedDocumentPath;

    @ManyToOne
    @JoinColumn(name = "uploaded_by")
    private User uploadedBy;

    private LocalDateTime sentAt;
    private LocalDateTime signedAt;
    private String signedByName;
    private String signedIp;

    public enum ContractType {
        TRIAL_AGREEMENT, PARTNERSHIP_AGREEMENT
    }

    public enum ContractStatus {
        DRAFT, READY, SENT, VIEWED, SIGNED, COMPLETED, CANCELLED, EXPIRED
    }
}
