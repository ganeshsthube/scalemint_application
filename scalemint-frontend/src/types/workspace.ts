import type { Currency } from '../lib/currency';

export type LifecycleStage =
  | 'SOURCED'
  | 'CONTACTED'
  | 'PROFILE_CREATED'
  | 'CALL_SCHEDULED'
  | 'CALL_COMPLETED'
  | 'TRIAL_AGREEMENT_SIGNED'
  | 'TRIAL_SETUP'
  | 'TRIAL_ACTIVE'
  | 'TRIAL_ENDED'
  | 'CONTRACT_SENT'
  | 'CONTRACT_SIGNED'
  | 'ACTIVE_CLIENT'
  | 'PAUSED'
  | 'CHURNED'
  | 'COMPLETED'
  | 'DECLINED';

export interface Workspace {
  id: string;
  businessName: string;
  country: string;
  timeZone: string | null;
  industry: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  source: string | null;
  lifecycleStage: LifecycleStage;
  salesCloserId: string | null;
  monthlyFee: number | null;
  currency: Currency;
  trialStartDate: string | null;
  paidServiceStartDate: string | null;
  createdAt: string | null;
  serviceStatus: 'IN_PROGRESS' | 'TRIAL_REVIEW' | 'SCHEDULED' | 'AWAITING_PAYMENT' | 'PAYMENT_OVERDUE' | 'ACTIVE' | 'PAUSED' | 'DECLINED' | 'ENDED';
}

export interface UpdateServiceDatesInput {
  monthlyFee: number | null;
  trialStartDate: string | null;
  paidServiceStartDate: string | null;
}

export interface CreateWorkspaceInput {
  businessName: string;
  country: string;
  timeZone: string;
  currency?: Currency;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  source?: string;
  clientLoginPassword?: string;
}

export interface UpdateWorkspaceProfileInput {
  businessName: string;
  country: string;
  timeZone: string;
  industry: string;
  currency: Currency;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  source: string;
}
