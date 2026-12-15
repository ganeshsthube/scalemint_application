export type LeadSource = 'META' | 'GOOGLE' | 'WEBSITE';

export type QualityFlag = 'HIGH' | 'LOW' | 'NEEDS_REVIEW' | 'DUPLICATE' | 'INVALID_PHONE';

export type LostReason =
  | 'PRICE'
  | 'ALREADY_INSURED'
  | 'UNRESPONSIVE'
  | 'BAD_TIMING'
  | 'NOT_INTERESTED'
  | 'DUPLICATE_OR_INVALID'
  | 'OTHER';

export const LOST_REASONS: LostReason[] = [
  'PRICE',
  'ALREADY_INSURED',
  'UNRESPONSIVE',
  'BAD_TIMING',
  'NOT_INTERESTED',
  'DUPLICATE_OR_INVALID',
  'OTHER',
];

export type LeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'APPOINTMENT'
  | 'QUOTE_SENT'
  | 'WON'
  | 'LOST';

export interface Lead {
  id: string;
  workspaceId: string;
  name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource;
  campaignName: string | null;
  campaignId: string | null;
  serviceLine: string | null;
  location: string | null;
  stage: LeadStage;
  dealValue: number | null;
  lostReason: LostReason | null;
  notes: string | null;
  nextAction?: string | null;
  followUpAt?: string | null;
  createdAt: string;
  sourceSubmittedAt?: string | null;
  ownerId?: string | null;
  labels?: string | null;
  currentlyInsured: string | null;
  purchaseTimeline: string | null;
  qualityFlag: QualityFlag;
}

export interface CreateLeadInput {
  name: string;
  phone?: string;
  email?: string;
  source: LeadSource;
  campaignName?: string;
  serviceLine?: string;
  location?: string;
  notes?: string;
  currentlyInsured?: string;
  purchaseTimeline?: string;
}

export interface UpdateLeadInput {
  name?: string;
  phone?: string;
  email?: string;
  notes?: string;
  campaignName?: string;
  dealValue?: number;
  lostReason?: LostReason;
  nextAction?: string;
  followUpAt?: string;
  clearFollowUpAt?: boolean;
}

export interface LeadImportResult {
  imported: number;
  duplicates: number;
  invalid: number;
  errors: string[];
}

export const LEAD_STAGES: LeadStage[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'APPOINTMENT',
  'QUOTE_SENT',
  'WON',
  'LOST',
];
