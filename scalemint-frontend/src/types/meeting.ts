export type MeetingType =
  | 'SALES_CALL'
  | 'ONBOARDING_CALL'
  | 'WEBSITE_REVIEW'
  | 'CAMPAIGN_REVIEW'
  | 'MONTHLY_REVIEW'
  | 'SUPPORT_CALL';

export type MeetingStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'RESCHEDULED' | 'NO_SHOW';

export interface MeetingAttendee {
  id: string;
  name: string | null;
  email: string;
}

export interface Meeting {
  id: string;
  workspaceId: string;
  workspaceName: string;
  type: MeetingType;
  assignedUserId: string | null;
  assignedUserName: string | null;
  scheduledAt: string;
  timezone: string;
  durationMinutes: number;
  meetingLink: string | null;
  invitationStatus: 'NOT_SENT' | 'SENT' | 'PARTIAL' | 'FAILED';
  invitationFailureCount: number;
  invitationRecipientCount: number;
  status: MeetingStatus;
  notes: string | null;
  outcome: string | null;
  checklistItemId: string | null;
  attendees: MeetingAttendee[];
}

export interface MeetingInvitationDelivery {
  id: string;
  recipientName: string | null;
  recipientEmail: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  lastError: string | null;
  attemptedAt: string | null;
  sentAt: string | null;
}
