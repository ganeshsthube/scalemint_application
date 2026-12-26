import type { LeadSource } from './lead';

export interface Campaign {
  id: string;
  workspaceId: string;
  name: string;
  source: LeadSource;
  sourceLabel: string;
  createdAt: string;
  leadCount: number;
  wonCount: number;
  totalSpend: number;
  costPerLead: number | null;
  costPerClose: number | null;
  totalRevenue: number;
  roas: number | null;
}

export interface CampaignSpendEntry {
  id: string;
  amount: number;
  periodLabel: string | null;
  recordedAt: string;
}

export interface CreateCampaignInput {
  name: string;
  source: LeadSource;
}

export interface AddCampaignSpendInput {
  amount: number;
  periodLabel?: string;
}
