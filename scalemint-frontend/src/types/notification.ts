export interface Notification {
  id: string;
  message: string;
  link: string | null;
  meetingId: string | null;
  workspaceId: string | null;
  read: boolean;
  relatedScheduledAt: string | null;
  relatedTimezone: string | null;
  createdAt: string;
  recipientId: string;
  recipientName: string;
}
