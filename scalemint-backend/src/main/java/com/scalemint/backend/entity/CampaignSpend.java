package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

// A manually-entered spend record against one campaign - no ad-platform API needed, admin just
// logs what was spent for whatever period they're tracking (a day, a week, a month).
@Entity
@Table(name = "campaign_spends")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CampaignSpend {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "campaign_id", nullable = false)
    private Campaign campaign;

    @Column(nullable = false)
    private BigDecimal amount;

    // Free text - "November 2026", "Week of Nov 10", whatever period the admin is logging.
    private String periodLabel;

    @CreationTimestamp
    private LocalDateTime recordedAt;
}
