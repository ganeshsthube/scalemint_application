export type EmployeeRole = string;

export interface Employee {
  id: string;
  name: string | null;
  email: string;
  role: EmployeeRole;
  roleName: string;
  identityRole: string;
  salary: number | null;
  timeZone: string;
  currency: Currency;
  createdAt: string;
}

export interface CreateEmployeeInput {
  name: string;
  email: string;
  password: string;
  employeeRoleId: string;
  salary?: number | null;
  timeZone?: string;
  currency?: Currency;
}

export interface EmployeeRoleDefinition {
  id: string;
  code: string;
  name: string;
  systemRole: boolean;
}

export interface CreateEmployeeRoleInput {
  name: string;
}

export type PayoutRuleType = 'FLAT' | 'PERCENTAGE';
export type PayoutFrequency = 'ONE_TIME' | 'MONTHLY';

export interface Assignment {
  id: string;
  workspaceId: string;
  workspaceName: string;
  employeeId: string;
  employeeName: string | null;
  employeeEmail: string;
  role: EmployeeRole;
  roleName: string;
  payoutType: PayoutRuleType | null;
  payoutRate: number | null;
  payoutFrequency: PayoutFrequency | null;
  assignedAt: string;
}

export interface UpdatePayoutRuleInput {
  payoutType: PayoutRuleType | null;
  payoutRate: number | null;
  payoutFrequency: PayoutFrequency | null;
}
import type { Currency } from '../lib/currency';

