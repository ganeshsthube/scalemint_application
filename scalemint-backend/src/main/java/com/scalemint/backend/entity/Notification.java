package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {

    @Id
    @GeneratedValue
    private UUID id;

    // Shared by copies of one event sent to multiple employees. Admins see one grouped item.
    private UUID eventGroupId;

    @ManyToOne
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;

    @Column(nullable = false)
    private String message;

    // Frontend route to navigate to when the notification is clicked, e.g. /workspaces/{id}/meetings
    private String link;

    // Raw (not pre-formatted) meeting time, so each viewer can see it converted to their own
    // timezone on the frontend instead of everyone seeing the time in the zone it was scheduled in.
    private LocalDateTime relatedScheduledAt;
    private String relatedTimezone;

    // Which meeting this notification is about, if any - lets us clear out the "scheduled"
    // notification once that meeting is cancelled or completed.
    @ManyToOne
    @JoinColumn(name = "meeting_id")
    private Meeting meeting;

    @Column(nullable = false)
    @Builder.Default
    private boolean read = false;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
