package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

// One row per stage transition a lead goes through (written by LeadService.updateStage()) -
// lets funnel-velocity analytics compute how long a lead actually spent in each stage, which
// the current-stage-only field on Lead itself can't answer.
@Entity
@Table(name = "lead_stage_history")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeadStageHistory {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Lead.LeadStage fromStage;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Lead.LeadStage toStage;

    @Column(nullable = false)
    private LocalDateTime transitionedAt;
}
