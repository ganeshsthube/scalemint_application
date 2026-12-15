package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "leads", uniqueConstraints = @UniqueConstraint(
        name = "uq_leads_external_source", columnNames = {"workspace_id", "source", "external_lead_id"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Lead {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @Column(nullable = false)
    private String name;

    private String phone;
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private LeadSource source;

    @Column(name = "external_lead_id")
    private String externalLeadId;

    private java.time.Instant sourceSubmittedAt;
    private UUID ownerId;
    private String labels;

    private String campaignName;

    // Links to the real Campaign record spend gets tracked against. Nullable - older leads only
    // have the free-text campaignName above; campaign gets set going forward once resolved/created.
    @ManyToOne
    @JoinColumn(name = "campaign_id")
    private Campaign campaign;

    private String serviceLine;
    private String location;

    @Column(columnDefinition = "TEXT")
    private String consentText;

    private LocalDateTime consentTimestamp;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private LeadStage stage = LeadStage.NEW;

    // Set exactly once, the first time stage moves away from NEW - used for speed-to-lead
    // analytics. Null for leads never yet contacted, and for leads that existed before this
    // field was introduced (no way to recover that timestamp retroactively).
    private LocalDateTime firstContactedAt;

    // The premium/commission value once this lead is WON - captured separately from the stage
    // transition itself since the exact figure often isn't known the instant a deal closes.
    // Drives real ROI (revenue vs. ad spend) instead of just cost-per-lead.
    private BigDecimal dealValue;

    // Captured separately from the stage transition, same pattern as dealValue - null until
    // someone fills it in, even after a lead is marked LOST. Drives loss-reason analytics.
    @Enumerated(EnumType.STRING)
    private LostReason lostReason;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "next_action", length = 200)
    private String nextAction;

    // Store an instant so clients in different countries see the same appointment moment
    // rendered in their own local timezone.
    private java.time.Instant followUpAt;

    @CreationTimestamp
    private LocalDateTime createdAt;

    @UpdateTimestamp
    private LocalDateTime updatedAt;

    // Set once this lead has been included in a client email digest, so the half-hourly job
    // never re-sends it. Null means "not yet notified".
    private LocalDateTime notifiedAt;

    // Raw answers to the qualifying questions asked on the Instant Form / website form,
    // used by qualityFlag scoring below. Null for leads that didn't go through either.
    private String currentlyInsured;
    private String purchaseTimeline;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private QualityFlag qualityFlag = QualityFlag.NEEDS_REVIEW;

    public enum LeadSource {
        META, GOOGLE, WEBSITE
    }

    public enum LeadStage {
        NEW, CONTACTED, QUALIFIED, APPOINTMENT, QUOTE_SENT, WON, LOST
    }

    public enum LostReason {
        PRICE, ALREADY_INSURED, UNRESPONSIVE, BAD_TIMING, NOT_INTERESTED, DUPLICATE_OR_INVALID, OTHER
    }

    // Automated triage computed at intake time - separate from the human-driven `stage` pipeline above.
    public enum QualityFlag {
        HIGH, LOW, NEEDS_REVIEW, DUPLICATE, INVALID_PHONE
    }
}
