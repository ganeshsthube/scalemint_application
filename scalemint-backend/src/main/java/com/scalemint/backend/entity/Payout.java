package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "payouts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Payout {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @ManyToOne
    @JoinColumn(name = "employee_id", nullable = false)
    private User employee;

    // Dynamic role code at the time this payout was created (system codes retain special rules).
    @Column(nullable = false, length = 90)
    private String role;

    @Column(length = 80)
    private String roleName;

    // Set only for MONTHLY-frequency payouts (1, 2, 3, ...); null for ONE_TIME
    private Integer serviceMonthNumber;

    @Column(nullable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    private PayoutComponent component;

    // Staff pay is commonly INR even when the client pays in USD/GBP/CAD/AUD.
    @Enumerated(EnumType.STRING)
    private BusinessWorkspace.Currency currency;

    @Column(nullable = false)
    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private PayoutStatus status = PayoutStatus.PENDING;

    private LocalDateTime paidAt;

    @CreationTimestamp
    private LocalDateTime createdAt;

    public enum PayoutStatus {
        PENDING, PAID
    }

    public enum PayoutComponent {
        CONFIGURED, TRIAL_DECLINE, MEDIA_BUYER_BASE, MEDIA_BUYER_FIRST_MONTH_COMPENSATION,
        MEDIA_BUYER_THIRD_MONTH_COMPENSATION, MEDIA_BUYER_LATER_MONTH_SALARY, SALES_CLOSER_COMMISSION
    }
}
