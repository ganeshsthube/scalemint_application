package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "lead_contact_attempts", indexes = {
        @Index(name = "idx_lead_contact_attempt_timeline", columnList = "lead_id, attempted_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeadContactAttempt {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id", foreignKey = @ForeignKey(name = "fk_lead_attempt_user"))
    private User createdBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Method method;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Outcome outcome;

    @Column(length = 1000)
    private String note;

    @CreationTimestamp
    @Column(name = "attempted_at", nullable = false)
    private Instant attemptedAt;

    public enum Method { CALL, TEXT, EMAIL, OTHER }

    public enum Outcome { NO_ANSWER, LEFT_VOICEMAIL, CONNECTED, MESSAGE_SENT, REPLIED, APPOINTMENT_BOOKED, OTHER }
}
