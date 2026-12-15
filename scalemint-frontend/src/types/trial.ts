export type DeliverableStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
export type TrialOutcome = 'CONVERTED' | 'DECLINED' | 'EXTENDED';

export interface Trial {
  id: string;
  workspaceId: string;
  startDate: string;
  endDate: string;
  websiteStatus: DeliverableStatus;
  gbpStatus: DeliverableStatus;
  outcome: TrialOutcome | null;
  daysRemaining: number;
}

export const DELIVERABLE_STATUSES: DeliverableStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'DONE'];
export const TRIAL_OUTCOMES: TrialOutcome[] = ['CONVERTED', 'DECLINED', 'EXTENDED'];
