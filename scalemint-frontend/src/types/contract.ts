export type ContractType = 'TRIAL_AGREEMENT' | 'PARTNERSHIP_AGREEMENT';

export type ContractStatus = 'DRAFT' | 'READY' | 'SENT' | 'VIEWED' | 'SIGNED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

export interface Contract {
  id: string;
  workspaceId: string;
  checklistItemId: string | null;
  contractType: ContractType;
  status: ContractStatus;
  originalFileName: string | null;
  uploadedByName: string | null;
  sentAt: string | null;
  signedAt: string | null;
  signedByName: string | null;
}
