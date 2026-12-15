export interface ServicePause {
  id: string;
  workspaceId: string;
  pausedAt: string;
  resumedAt: string | null;
  reason: string | null;
}
