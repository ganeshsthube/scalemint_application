package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

/**
 * An extra person invited to a meeting beyond the single primary assignedUser on Meeting -
 * e.g. the admin joining a sales call, or a second employee sitting in.
 */
@Entity
@Table(name = "meeting_attendees")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MeetingAttendee {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "meeting_id", nullable = false)
    private Meeting meeting;

    @ManyToOne
    @JoinColumn(name = "user_id", nullable = false)
    private User user;
}
