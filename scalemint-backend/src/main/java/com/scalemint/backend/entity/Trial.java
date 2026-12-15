package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "trials")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Trial {

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne
    @JoinColumn(name = "workspace_id", nullable = false, unique = true)
    private BusinessWorkspace workspace;

    @Column(nullable = false)
    private LocalDate startDate;

    @Column(nullable = false)
    private LocalDate endDate;

    /** Exact first-live-delivery time, stored as an instant and displayed in timeZone. */
    private Instant startedAt;

    /** Exact end instant, calculated as 15 calendar days in the client's time zone. */
    private Instant endsAt;

    private String timeZone;

    @Column(length = 2000)
    private String launchEvidence;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private DeliverableStatus websiteStatus = DeliverableStatus.NOT_STARTED;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private DeliverableStatus gbpStatus = DeliverableStatus.NOT_STARTED;

    @Enumerated(EnumType.STRING)
    private TrialOutcome outcome;

    private Instant outcomeAt;

    // Persisted reminder markers make scheduled trial reminders idempotent across restarts.
    private Instant threeDayReminderSentAt;
    private Instant oneDayReminderSentAt;

    public enum DeliverableStatus {
        NOT_STARTED, IN_PROGRESS, DONE
    }

    public enum TrialOutcome {
        CONVERTED, DECLINED, EXTENDED
    }
}
