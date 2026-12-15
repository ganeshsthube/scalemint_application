package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "workspace_assignments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WorkspaceAssignment {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @ManyToOne
    @JoinColumn(name = "employee_id", nullable = false)
    private User employee;

    @Column(nullable = false, length = 90)
    private String role;

    @Column(length = 80)
    private String roleName;

    @CreationTimestamp
    private LocalDateTime assignedAt;

    // Payout rule for this specific person on this specific client - null fields mean
    // "no automatic payout configured", e.g. for roles paid a flat salary instead.
    @Enumerated(EnumType.STRING)
    private PayoutType payoutType;

    // The flat rupee amount if payoutType=FLAT, or the percentage (e.g. 20 for 20%) if PERCENTAGE
    private BigDecimal payoutRate;

    @Enumerated(EnumType.STRING)
    private PayoutFrequency payoutFrequency;

    public enum PayoutType {
        FLAT, PERCENTAGE
    }

    public enum PayoutFrequency {
        ONE_TIME, MONTHLY
    }
}
