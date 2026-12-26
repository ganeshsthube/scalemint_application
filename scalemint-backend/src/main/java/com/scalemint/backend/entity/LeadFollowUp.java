package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "lead_follow_ups", indexes = {
        @Index(name = "idx_lead_follow_up_timeline", columnList = "lead_id, created_at"),
        @Index(name = "idx_lead_follow_up_due", columnList = "status, due_at, reminder_sent_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeadFollowUp {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @Column(nullable = false, length = 200)
    private String action;

    @Column(name = "due_at", nullable = false)
    private Instant dueAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_to_id", foreignKey = @ForeignKey(name = "fk_lead_follow_up_assignee"))
    private User assignedTo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @Builder.Default
    private Status status = Status.OPEN;

    @Column(name = "reminder_sent_at")
    private Instant reminderSentAt;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private Outcome outcome;

    @Column(name = "completion_note", length = 1000)
    private String completionNote;

    @Enumerated(EnumType.STRING)
    @Column(name = "contact_method", length = 20)
    private LeadContactAttempt.Method contactMethod;

    @Column(name = "completed_at")
    private Instant completedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "completed_by_id", foreignKey = @ForeignKey(name = "fk_lead_follow_up_completed_by"))
    private User completedBy;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cancelled_by_id", foreignKey = @ForeignKey(name = "fk_lead_follow_up_cancelled_by"))
    private User cancelledBy;

    @Column(name = "cancellation_reason", length = 200)
    private String cancellationReason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public enum Status { OPEN, COMPLETED, CANCELLED }

    public enum Outcome {
        SPOKE_WITH_LEAD, NO_ANSWER, LEFT_VOICEMAIL, MESSAGE_SENT, REPLIED,
        APPOINTMENT_BOOKED, NO_FURTHER_FOLLOWUP, OTHER
    }
}
