package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "business_workspaces")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BusinessWorkspace {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false)
    private String businessName;

    @Column(nullable = false)
    private String country;

    // Client-local timezone used for trial, billing-boundary, and pause dates. Nullable only
    // for older workspace rows created before this setting was added.
    @Column(length = 80)
    private String timeZone;

    @Builder.Default
    private String industry = "Insurance";

    private String contactName;
    private String contactEmail;
    private String contactPhone;
    private String source;

    // Lets this workspace's own website form POST leads straight into ScaleMint without login.
    // Null until an admin generates one from the workspace page.
    @Column(unique = true)
    private String webhookKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private LifecycleStage lifecycleStage = LifecycleStage.SOURCED;

    @ManyToOne
    @JoinColumn(name = "sales_closer_id")
    private User salesCloser;

    // Client's recurring monthly service fee - basis for the sales closer's 20% commission
    private BigDecimal monthlyFee;

    // Which currency this client's own money fields (monthlyFee, lead dealValue, campaign
    // spend/revenue, client payments, payouts) are denominated in - set once at onboarding based
    // on the client's own country, since clients span multiple markets, not just one.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private Currency currency = Currency.USD;

    // Service timeline, tracked explicitly by admin so payouts can be calculated
    private LocalDate trialStartDate;
    private LocalDate paidServiceStartDate;

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public enum LifecycleStage {
        SOURCED, CONTACTED, PROFILE_CREATED, CALL_SCHEDULED, CALL_COMPLETED,
        TRIAL_AGREEMENT_SIGNED, TRIAL_SETUP, TRIAL_ACTIVE, TRIAL_ENDED,
        CONTRACT_SENT, CONTRACT_SIGNED, ACTIVE_CLIENT,
        PAUSED, CHURNED, COMPLETED, DECLINED
    }

    public enum Currency {
        USD, GBP, CAD, AUD, INR
    }
}
