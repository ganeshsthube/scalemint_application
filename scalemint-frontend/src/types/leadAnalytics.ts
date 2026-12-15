export type Granularity = 'DAY' | 'WEEK' | 'MONTH';

export interface StageCount {
  stage: string;
  count: number;
}

export interface TrendPoint {
  periodStart: string;
  leadCount: number;
  spend: number;
  costPerLead: number | null;
}

export interface SpeedToLead {
  avgHours: number | null;
  medianHours: number | null;
  sampleSize: number;
}

export interface QualityCount {
  qualityFlag: string;
  count: number;
}

export interface StageVelocity {
  stage: string;
  avgHours: number | null;
  medianHours: number | null;
  completedSampleSize: number;
  currentlyStuckCount: number;
  oldestStuckHours: number | null;
}

export interface LostReasonCount {
  lostReason: string;
  count: number;
}

export interface LeadAnalytics {
  startDate: string;
  endDate: string;
  funnel: StageCount[];
  trend: TrendPoint[];
  speedToLead: SpeedToLead;
  qualityBreakdown: QualityCount[];
  stageVelocity: StageVelocity[];
  lostReasonBreakdown: LostReasonCount[];
}
