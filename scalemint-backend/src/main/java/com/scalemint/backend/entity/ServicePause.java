package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * One pause/resume cycle for a client's paid service. While a pause has no resumedAt yet,
 * it's still active (ongoing). Used to "freeze the clock" on client billing and the
 * employee payouts gated on it, so a client isn't billed - and no one is paid - for days
 * the client wasn't actually receiving service.
 */
@Entity
@Table(name = "service_pauses")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ServicePause {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @Column(nullable = false)
    private LocalDate pausedAt;

    private LocalDate resumedAt;

    private String reason;

    @Enumerated(EnumType.STRING)
    private BusinessWorkspace.LifecycleStage previousLifecycleStage;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
