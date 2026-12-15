import type { Currency } from '../lib/currency';

export type PayoutStatus = 'PENDING' | 'PAID';
export type PayoutComponent =
  | 'CONFIGURED'
  | 'TRIAL_DECLINE'
  | 'MEDIA_BUYER_BASE'
  | 'MEDIA_BUYER_FIRST_MONTH_COMPENSATION'
  | 'MEDIA_BUYER_THIRD_MONTH_COMPENSATION'
  | 'MEDIA_BUYER_LATER_MONTH_SALARY'
  | 'SALES_CLOSER_COMMISSION';

export interface Payout {
  id: string;
  workspaceId: string;
  workspaceName: string;
  employeeId: string;
  employeeName: string;
  role: string;
  roleName: string;
  serviceMonthNumber: number | null;
  amount: number;
  component: PayoutComponent;
  currency: Currency;
  dueDate: string;
  status: PayoutStatus;
  paidAt: string | null;
}
