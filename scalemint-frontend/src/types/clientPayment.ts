export type PaymentStatus = 'PENDING' | 'RECEIVED';

export interface ClientPayment {
  id: string;
  workspaceId: string;
  monthNumber: number;
  amount: number;
  dueDate: string;
  status: PaymentStatus;
  receivedAt: string | null;
}
