export type ResponsibleParty = 'ADMIN' | 'EMPLOYEE' | 'CLIENT';
export type ItemStatus = 'PENDING' | 'DONE' | 'NOT_APPLICABLE';
export type StepType = 'GENERIC' | 'CALL' | 'CONTRACT' | 'INTAKE_FORM' | 'CLIENT_CONFIRMATION';

export interface ChecklistItem {
  id: string;
  workspaceId: string;
  itemName: string;
  description: string | null;
  sortOrder: number;
  stepType: StepType;
  responsibleParty: ResponsibleParty;
  status: ItemStatus;
  completedAt: string | null;
  completedByName: string | null;
}

export interface ChecklistStepCheck {
  key: string;
  label: string;
  guidance: string;
  checked: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}
