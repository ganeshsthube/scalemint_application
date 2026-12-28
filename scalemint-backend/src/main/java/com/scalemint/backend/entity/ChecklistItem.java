package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "checklist_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChecklistItem {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BusinessWorkspace.LifecycleStage stage;

    @Column(nullable = false)
    private String itemName;

    private String description;

    @Builder.Default
    private Integer sortOrder = 0;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private StepType stepType = StepType.GENERIC;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ResponsibleParty responsibleParty;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private ItemStatus status = ItemStatus.PENDING;

    private LocalDateTime completedAt;

    @ManyToOne
    @JoinColumn(name = "completed_by")
    private User completedBy;

    public enum ResponsibleParty {
        ADMIN, EMPLOYEE, CLIENT
    }

    public enum ItemStatus {
        PENDING, DONE, NOT_APPLICABLE
    }

    public enum StepType {
        GENERIC, CALL, CONTRACT, INTAKE_FORM, CLIENT_CONFIRMATION
    }
}
