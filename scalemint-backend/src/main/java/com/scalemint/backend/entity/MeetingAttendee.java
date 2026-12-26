package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

/** Persisted ScaleMint participants for a meeting, including its admin host and invited employees. */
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
