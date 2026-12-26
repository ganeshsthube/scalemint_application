package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "meetings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Meeting {

    @Id
    @GeneratedValue
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "workspace_id", nullable = false)
    private BusinessWorkspace workspace;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MeetingType type;

    @ManyToOne
    @JoinColumn(name = "assigned_user_id")
    private User assignedUser;

    // Optional link back to the onboarding checklist step this meeting fulfills
    @ManyToOne
    @JoinColumn(name = "checklist_item_id")
    private ChecklistItem checklistItem;

    @Column(nullable = false)
    private LocalDateTime scheduledAt;

    @Column(nullable = false)
    private String timezone;

    @Column(name = "duration_minutes", nullable = false)
    @Builder.Default
    private int durationMinutes = 60;

    @Column(name = "invitation_sequence", nullable = false)
    @Builder.Default
    private int invitationSequence = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "last_invitation_action", nullable = false)
    @Builder.Default
    private InvitationAction lastInvitationAction = InvitationAction.REQUEST;

    // Set by the admin when scheduling - the Meet/Zoom/etc. URL everyone on the call will use
    private String meetingLink;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private MeetingStatus status = MeetingStatus.SCHEDULED;

    @Column(columnDefinition = "TEXT")
    private String notes;

    private String outcome;

    public enum MeetingType {
        SALES_CALL, ONBOARDING_CALL, WEBSITE_REVIEW, CAMPAIGN_REVIEW, MONTHLY_REVIEW, SUPPORT_CALL
    }

    public enum MeetingStatus {
        SCHEDULED, COMPLETED, CANCELLED, RESCHEDULED, NO_SHOW
    }

    public enum InvitationAction {
        REQUEST, UPDATE, CANCEL
    }
}
