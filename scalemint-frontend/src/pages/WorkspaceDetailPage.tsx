import { useEffect, useState, type FormEvent } from 'react';
import { Fragment } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll, type CollectionPage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ChecklistFlow } from '../components/ChecklistFlow';
import type { LifecycleStage, UpdateServiceDatesInput, Workspace } from '../types/workspace';
import type { Lead } from '../types/lead';
import type { Assignment, Employee, EmployeeRole, PayoutFrequency, PayoutRuleType, UpdatePayoutRuleInput } from '../types/employee';
import type { ChecklistItem } from '../types/checklist';
import type { Payout } from '../types/payout';
import type { ClientAccount } from '../types/client';
import type { ClientPayment } from '../types/clientPayment';
import type { ServicePause } from '../types/servicePause';
import { formatMoney, CURRENCY_SYMBOLS, type Currency } from '../lib/currency';
import { getBrowserTimezone, timezoneLabel } from '../lib/timezone';
import { formatDateOnly } from '../lib/dates';
import { TrialLaunchDialog, type TrialLaunchPayload } from '../components/TrialLaunchDialog';
import { ClientTeamManager } from '../components/ClientTeamManager';

const LIFECYCLE_STAGE_GROUPS: { label: string; stages: LifecycleStage[] }[] = [
  { label: 'Pipeline', stages: ['SOURCED', 'CONTACTED', 'PROFILE_CREATED', 'CALL_SCHEDULED', 'CALL_COMPLETED'] },
  { label: 'Trial', stages: ['TRIAL_AGREEMENT_SIGNED', 'TRIAL_SETUP', 'TRIAL_ACTIVE', 'TRIAL_ENDED'] },
  { label: 'Contract', stages: ['CONTRACT_SENT', 'CONTRACT_SIGNED'] },
  { label: 'Active', stages: ['ACTIVE_CLIENT'] },
  { label: 'Ended', stages: ['PAUSED', 'CHURNED', 'COMPLETED', 'DECLINED'] },
];

async function fetchWorkspace(id: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${id}`);
  return response.data;
}

async function fetchLeadsCount(workspaceId: string): Promise<number> {
  const { data } = await api.get<CollectionPage<Lead>>(`/workspaces/${workspaceId}/leads`, { params: { size: 1 } });
  return data.total;
}

async function fetchChecklist(workspaceId: string): Promise<ChecklistItem[]> {
  return getAll(`/workspaces/${workspaceId}/checklist`);
}

type TrialInfo = { id: string; workspaceId: string; startDate: string; endDate: string; daysRemaining: number; outcome: string | null; startedAt: string | null; endsAt: string | null; timeZone: string | null; launchEvidence: string | null };
async function fetchTrial(workspaceId: string): Promise<TrialInfo> {
  return (await api.get<TrialInfo>(`/workspaces/${workspaceId}/trial`)).data;
}
async function startTrial(workspaceId: string, payload: { startedAt: string; timeZone: string; launchEvidence: string }): Promise<TrialInfo> {
  return (await api.post<TrialInfo>(`/workspaces/${workspaceId}/trial`, { durationDays: 15, ...payload })).data;
}
async function updateTrialStart(workspaceId: string, payload: TrialLaunchPayload): Promise<TrialInfo> {
  return (await api.patch<TrialInfo>(`/workspaces/${workspaceId}/trial/start`, { durationDays: 15, ...payload })).data;
}

async function fetchAssignments(workspaceId: string): Promise<Assignment[]> {
  return getAll(`/workspaces/${workspaceId}/assignments`);
}

async function fetchEmployees(): Promise<Employee[]> {
  return getAll('/employees');
}

async function fetchClientLogin(workspaceId: string): Promise<ClientAccount> {
  const response = await api.get(`/workspaces/${workspaceId}/client-user`);
  return response.data;
}

async function createClientLogin(workspaceId: string, input: { name: string; email: string; password: string }): Promise<ClientAccount> {
  const response = await api.post(`/workspaces/${workspaceId}/client-user`, input);
  return response.data;
}

async function createAssignment(
  workspaceId: string,
  employeeId: string,
  role: EmployeeRole
): Promise<Assignment> {
  const response = await api.post(`/workspaces/${workspaceId}/assignments`, { employeeId, role });
  return response.data;
}

async function deleteAssignment(assignmentId: string): Promise<void> {
  await api.delete(`/assignments/${assignmentId}`);
}

async function updatePayoutRule(assignmentId: string, input: UpdatePayoutRuleInput): Promise<Assignment> {
  const response = await api.patch(`/assignments/${assignmentId}/payout-rule`, input);
  return response.data;
}

function payoutRuleLabel(a: Assignment, currency: Currency, trialBased: boolean): string {
  if (trialBased && a.role === 'MEDIA_BUYER') return 'INR schedule: ₹10,000/month for months 1–3; +₹2,500 in month 1, +₹5,000 in month 3; ₹12,500/month from month 4';
  if (trialBased && a.role === 'SALES_CLOSER') return '20% of first paid monthly ScaleMint fee, one-time';
  if (!a.payoutType || a.payoutRate == null || !a.payoutFrequency) return 'No payout configured';
  const rate = a.payoutType === 'PERCENTAGE' ? `${a.payoutRate}%` : formatMoney(a.payoutRate, currency);
  const freq = a.payoutFrequency === 'ONE_TIME' ? 'one-time' : 'every month';
  return `${rate} ${freq}`;
}

async function updateServiceDates(workspaceId: string, input: UpdateServiceDatesInput): Promise<Workspace> {
  const response = await api.patch(`/workspaces/${workspaceId}/service-dates`, input);
  return response.data;
}

async function fetchPayouts(workspaceId: string): Promise<Payout[]> {
  return getAll(`/workspaces/${workspaceId}/payouts`);
}

async function updatePayoutStatus(payoutId: string, status: 'PENDING' | 'PAID'): Promise<Payout> {
  const response = await api.patch(`/payouts/${payoutId}/status`, { status });
  return response.data;
}

function payoutRoleLabel(payout: Payout): string {
  const role = payout.roleName || payout.role.replace(/_/g, ' ');
  const component = {
    CONFIGURED: 'Configured payout',
    TRIAL_DECLINE: 'Trial decline compensation',
    MEDIA_BUYER_BASE: 'Media buyer base compensation',
    MEDIA_BUYER_FIRST_MONTH_COMPENSATION: 'Media buyer first-month compensation',
    MEDIA_BUYER_THIRD_MONTH_COMPENSATION: 'Media buyer third-month compensation',
    MEDIA_BUYER_LATER_MONTH_SALARY: 'Media buyer salary',
    SALES_CLOSER_COMMISSION: 'Sales closer commission',
  }[payout.component];
  if (component) return `${component}${payout.serviceMonthNumber != null ? ` · Month ${payout.serviceMonthNumber}` : ''}`;
  return payout.serviceMonthNumber != null ? `${role} – Month ${payout.serviceMonthNumber}` : role;
}

async function updatePayoutAmount(payoutId: string, amount: number): Promise<Payout> {
  const response = await api.patch(`/payouts/${payoutId}/amount`, { amount });
  return response.data;
}

async function cancelPayout(payoutId: string): Promise<void> {
  await api.delete(`/payouts/${payoutId}`);
}

async function updateStage(workspaceId: string, lifecycleStage: LifecycleStage): Promise<Workspace> {
  const response = await api.patch(`/workspaces/${workspaceId}/stage`, { lifecycleStage });
  return response.data;
}

async function fetchClientPayments(workspaceId: string): Promise<ClientPayment[]> {
  return getAll(`/workspaces/${workspaceId}/client-payments`);
}

async function updateClientPaymentStatus(paymentId: string, status: 'PENDING' | 'RECEIVED'): Promise<ClientPayment> {
  const response = await api.patch(`/client-payments/${paymentId}/status`, { status });
  return response.data;
}

type ClientPaymentStatusHistory = {
  id: string;
  fromStatus: 'PENDING' | 'RECEIVED';
  toStatus: 'PENDING' | 'RECEIVED';
  reason: string;
  changedBy: string;
  changedAt: string;
};

async function fetchClientPaymentHistory(paymentId: string): Promise<ClientPaymentStatusHistory[]> {
  return getAll(`/client-payments/${paymentId}/history`);
}

async function reverseClientPayment(paymentId: string, reason: string): Promise<ClientPayment> {
  return (await api.post(`/client-payments/${paymentId}/reverse`, { reason })).data;
}

async function updateClientPayment(paymentId: string, dueDate: string, amount: number): Promise<ClientPayment> {
  const response = await api.patch(`/client-payments/${paymentId}`, { dueDate, amount });
  return response.data;
}

async function cancelClientPayment(paymentId: string): Promise<void> {
  await api.delete(`/client-payments/${paymentId}`);
}

async function continueService(workspaceId: string, dueDate: string, amount: number): Promise<ClientPayment> {
  const response = await api.post(`/workspaces/${workspaceId}/client-payments/continue`, { dueDate, amount });
  return response.data;
}

// Pure calendar-component arithmetic - no Date/toISOString roundtrip, which shifts by a day
// in any timezone ahead of UTC (e.g. IST) since toISOString() converts to UTC first.
// The backend is the sole source of truth for this date (it factors in any mid-cycle pause
// duration since the last confirmed payment) - the frontend just displays/pre-fills it rather
// than reimplementing the calculation, which is exactly what caused an off-by-one bug before.
async function fetchNextBoundary(workspaceId: string): Promise<string | null> {
  const response = await api.get(`/workspaces/${workspaceId}/client-payments/next-boundary`);
  return response.data.nextBoundary;
}

function todayLocalStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function fetchPauses(workspaceId: string): Promise<ServicePause[]> {
  return getAll(`/workspaces/${workspaceId}/pauses`);
}

async function pauseWorkspaceService(workspaceId: string, reason: string): Promise<ServicePause> {
  return (await api.post<ServicePause>(`/workspaces/${workspaceId}/pauses`, { reason })).data;
}

async function resumeWorkspaceService(workspaceId: string): Promise<ServicePause> {
  return (await api.post<ServicePause>(`/workspaces/${workspaceId}/pauses/active/resume`)).data;
}

async function endWorkspaceService(workspaceId: string): Promise<void> {
  await api.post(`/workspaces/${workspaceId}/client-payments/end-service`);
}

type WebhookKey = { webhookKey: string | null };
type LifecycleHistoryEntry = { id: string; stage: LifecycleStage; occurredAt: string; event: string };

async function fetchLifecycleHistory(workspaceId: string): Promise<LifecycleHistoryEntry[]> {
  return getAll(`/workspaces/${workspaceId}/lifecycle-history`);
}

type WorkspaceToolIconName = 'meetings' | 'chat' | 'leads' | 'campaigns' | 'analytics';

function WorkspaceToolIcon({ name }: { name: WorkspaceToolIconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-slate-500 transition-colors group-hover:text-emerald-700">
      {name === 'meetings' && <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6" /></>}
      {name === 'chat' && <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-5.5A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h8M8 14h5" /></>}
      {name === 'leads' && <><circle cx="9" cy="8" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8" /></>}
      {name === 'campaigns' && <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></>}
      {name === 'analytics' && <><path d="M4 19V5M4 19h16" /><path d="m7 15 4-4 3 2 5-6" /><path d="M16 7h3v3" /></>}
    </svg>
  );
}

export function WorkspaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isClient = user?.role === 'CLIENT';
  const isSalesCloser = user?.role === 'SALES_CLOSER';
  const isMediaBuyer = user?.role === 'MEDIA_BUYER';
  const queryClient = useQueryClient();
  const [checklistExpanded, setChecklistExpanded] = useState(true);

  useEffect(() => {
    if (location.hash === '#onboarding-checklist') {
      setChecklistExpanded(true);
      requestAnimationFrame(() => document.getElementById('onboarding-checklist')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location.hash]);

  const [assignFormOpen, setAssignFormOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [serviceFormOpen, setServiceFormOpen] = useState(false);
  const [monthlyFeeInput, setMonthlyFeeInput] = useState('');
  const [paidStartInput, setPaidStartInput] = useState('');
  const [payoutRuleAssignmentId, setPayoutRuleAssignmentId] = useState<string | null>(null);
  const [payoutRuleType, setPayoutRuleType] = useState<PayoutRuleType>('PERCENTAGE');
  const [payoutRuleRate, setPayoutRuleRate] = useState('');
  const [payoutRuleFrequency, setPayoutRuleFrequency] = useState<PayoutFrequency>('ONE_TIME');
  const [editingAmountPayoutId, setEditingAmountPayoutId] = useState<string | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [continueFormOpen, setContinueFormOpen] = useState(false);
  const [continueDateInput, setContinueDateInput] = useState('');
  const [continueAmountInput, setContinueAmountInput] = useState('');
  const [continueError, setContinueError] = useState<string | null>(null);
  const [endServiceConfirmOpen, setEndServiceConfirmOpen] = useState(false);
  const [paymentStatusError, setPaymentStatusError] = useState<string | null>(null);
  const [pauseFormOpen, setPauseFormOpen] = useState(false);
  const [pauseReasonInput, setPauseReasonInput] = useState('');
  const [pauseError, setPauseError] = useState<string | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentHistoryId, setPaymentHistoryId] = useState<string | null>(null);
  const [editDueDateInput, setEditDueDateInput] = useState('');
  const [editAmountInput, setEditAmountInput] = useState('');
  const [trialLaunchFormOpen, setTrialLaunchFormOpen] = useState(false);
  const [lifecycleHistoryOpen, setLifecycleHistoryOpen] = useState(false);
  const [clientLoginFormOpen, setClientLoginFormOpen] = useState(false);
  const [clientLoginName, setClientLoginName] = useState('');
  const [clientLoginEmail, setClientLoginEmail] = useState('');
  const [clientLoginPassword, setClientLoginPassword] = useState('');

  useEffect(() => {
    if (!lifecycleHistoryOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLifecycleHistoryOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [lifecycleHistoryOpen]);

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });

  const { data: lifecycleHistory, isLoading: lifecycleHistoryLoading } = useQuery({
    queryKey: ['workspace-lifecycle-history', id],
    queryFn: () => fetchLifecycleHistory(id!),
    enabled: !!id && lifecycleHistoryOpen,
  });
  const currency: Currency = workspace?.currency ?? 'USD';

  const { data: leadCount } = useQuery({
    queryKey: ['leads', id, 'count'],
    queryFn: () => fetchLeadsCount(id!),
    enabled: !!id && !isSalesCloser,
  });

  const { data: checklist, isLoading: checklistLoading, isError: checklistError } = useQuery({
    queryKey: ['checklist', id],
    queryFn: () => fetchChecklist(id!),
    enabled: !!id,
  });

  const { data: intakeForm } = useQuery({
    queryKey: ['intake-form', id],
    queryFn: async () => (await api.get<{ timeZone?: string | null }>(`/workspaces/${id}/intake-form`)).data,
    enabled: !!id && (isAdmin || isMediaBuyer),
    retry: false,
  });

  const { data: trial, isError: trialNotStarted, error: trialError } = useQuery({
    queryKey: ['trial', id],
    queryFn: () => fetchTrial(id!),
    enabled: !!id,
    retry: false,
  });

  const { data: assignments } = useQuery({
    queryKey: ['assignments', id],
    queryFn: () => fetchAssignments(id!),
    enabled: !!id,
  });

  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
    enabled: isAdmin,
  });

  const { data: payouts } = useQuery({
    queryKey: ['payouts', 'workspace', id],
    queryFn: () => fetchPayouts(id!),
    enabled: !!id && isAdmin,
  });

  const { data: clientLogin, isError: clientLoginMissing } = useQuery({
    queryKey: ['client-login', id],
    queryFn: () => fetchClientLogin(id!),
    enabled: !!id && isAdmin,
    retry: false,
  });

  const clientLoginMutation = useMutation({
    mutationFn: (input: { name: string; email: string; password: string }) => createClientLogin(id!, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-login', id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      setClientLoginFormOpen(false);
      setClientLoginName('');
      setClientLoginEmail('');
      setClientLoginPassword('');
    },
  });

  const { data: clientPayments } = useQuery({
    queryKey: ['client-payments', id],
    queryFn: () => fetchClientPayments(id!),
    enabled: !!id && isAdmin,
  });

  const { data: clientPaymentHistory, isLoading: paymentHistoryLoading } = useQuery({
    queryKey: ['client-payment-history', paymentHistoryId],
    queryFn: () => fetchClientPaymentHistory(paymentHistoryId!),
    enabled: !!paymentHistoryId,
  });

  const { data: nextBoundary } = useQuery({
    queryKey: ['next-boundary', id],
    queryFn: () => fetchNextBoundary(id!),
    enabled: !!id && isAdmin && !!clientPayments && clientPayments.length > 0,
  });

  const { data: pauses } = useQuery({
    queryKey: ['pauses', id],
    queryFn: () => fetchPauses(id!),
    enabled: !!id && (isAdmin || isClient),
  });

  const selectedEmployee = employees?.find((emp) => emp.id === selectedEmployeeId);
  const conflictingAssignment = selectedEmployee
    ? assignments?.find((a) => a.role === selectedEmployee.role && a.employeeId !== selectedEmployee.id)
    : undefined;

  const assignMutation = useMutation({
    mutationFn: () => createAssignment(id!, selectedEmployeeId, selectedEmployee!.role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments', id] });
      setAssignFormOpen(false);
      setSelectedEmployeeId('');
    },
  });

  const unassignMutation = useMutation({
    mutationFn: (assignmentId: string) => deleteAssignment(assignmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments', id] });
    },
  });

  const serviceDatesMutation = useMutation({
    mutationFn: () =>
      updateServiceDates(id!, {
        monthlyFee: monthlyFeeInput === '' ? null : Number(monthlyFeeInput),
        trialStartDate: workspace?.trialStartDate ?? null,
        paidServiceStartDate: paidStartInput || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      setServiceFormOpen(false);
    },
  });

  const startTrialMutation = useMutation({
    mutationFn: (payload: TrialLaunchPayload) => trial ? updateTrialStart(id!, payload) : startTrial(id!, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(['trial', id], data);
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      setTrialLaunchFormOpen(false);
    },
  });

  const payoutStatusMutation = useMutation({
    mutationFn: (payout: Payout) => updatePayoutStatus(payout.id, payout.status === 'PAID' ? 'PENDING' : 'PAID'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
    },
  });

  const payoutCancelMutation = useMutation({
    mutationFn: (payoutId: string) => cancelPayout(payoutId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
    },
  });

  const stageMutation = useMutation({
    mutationFn: (lifecycleStage: LifecycleStage) => updateStage(id!, lifecycleStage),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
    },
  });

  const paymentStatusMutation = useMutation({
    mutationFn: (paymentId: string) => updateClientPaymentStatus(paymentId, 'RECEIVED'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      setPaymentStatusError(null);
    },
    onError: (error: unknown) => {
      const message =
        (error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Couldn't update payment status.";
      setPaymentStatusError(message);
    },
  });

  const paymentReversalMutation = useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) => reverseClientPayment(paymentId, reason),
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payment-history', payment.id] });
      setPaymentStatusError(null);
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setPaymentStatusError(message ?? 'Could not correct this payment.');
    },
  });

  const paymentUpdateMutation = useMutation({
    mutationFn: ({ paymentId, dueDate, amount }: { paymentId: string; dueDate: string; amount: number }) =>
      updateClientPayment(paymentId, dueDate, amount),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['next-boundary', id] });
      setEditingPaymentId(null);
    },
  });

  const paymentCancelMutation = useMutation({
    mutationFn: (paymentId: string) => cancelClientPayment(paymentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['next-boundary', id] });
    },
  });

  const pauseServiceMutation = useMutation({
    mutationFn: () => pauseWorkspaceService(id!, pauseReasonInput),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pauses', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['next-boundary', id] });
      setPauseFormOpen(false);
      setPauseReasonInput('');
      setPauseError(null);
    },
    onError: (error: unknown) => {
      setPauseError((error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not pause service.');
    },
  });

  const resumeServiceMutation = useMutation({
    mutationFn: () => resumeWorkspaceService(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pauses', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['next-boundary', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      setPauseError(null);
    },
    onError: (error: unknown) => {
      setPauseError((error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not resume service.');
    },
  });

  const continueServiceMutation = useMutation({
    mutationFn: () => continueService(id!, continueDateInput, Number(continueAmountInput)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['pauses', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['next-boundary', id] });
      setContinueFormOpen(false);
      setContinueDateInput('');
      setContinueAmountInput('');
      setContinueError(null);
    },
    onError: (error: unknown) => {
      const message =
        (error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Couldn't confirm continuation.";
      setContinueError(message);
    },
  });

  const endServiceMutation = useMutation({
    mutationFn: () => endWorkspaceService(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['pauses', id] });
      setEndServiceConfirmOpen(false);
    },
  });

  const payoutRuleMutation = useMutation({
    mutationFn: () =>
      updatePayoutRule(payoutRuleAssignmentId!, {
        payoutType: payoutRuleRate === '' ? null : payoutRuleType,
        payoutRate: payoutRuleRate === '' ? null : Number(payoutRuleRate),
        payoutFrequency: payoutRuleRate === '' ? null : payoutRuleFrequency,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      setPayoutRuleAssignmentId(null);
    },
  });

  const payoutAmountMutation = useMutation({
    mutationFn: ({ payoutId, amount }: { payoutId: string; amount: number }) => updatePayoutAmount(payoutId, amount),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      setEditingAmountPayoutId(null);
    },
  });


  const { data: webhook, isPending: webhookLoading, isError: webhookLoadError } = useQuery({
    queryKey: ['workspace-webhook-key', id],
    queryFn: async ({ signal }) => (await api.get<WebhookKey>(`/workspaces/${id}/webhook-key`, { signal })).data,
    enabled: Boolean(isAdmin && id),
  });
  const webhookKeyMutation = useMutation({
    mutationFn: async () => (await api.post<WebhookKey>(`/workspaces/${id}/webhook-key`)).data,
    onSuccess: (data) => queryClient.setQueryData(['workspace-webhook-key', id], data),
  });

  function handleAssignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId) return;
    assignMutation.mutate();
  }

  function openServiceForm() {
    setMonthlyFeeInput(workspace?.monthlyFee != null ? String(workspace.monthlyFee) : '');
    setPaidStartInput(workspace?.paidServiceStartDate ?? '');
    setServiceFormOpen(true);
  }

  function handleServiceSubmit(e: FormEvent) {
    e.preventDefault();
    serviceDatesMutation.mutate();
  }

  function openPayoutRuleForm(a: Assignment) {
    setPayoutRuleType(a.payoutType ?? 'PERCENTAGE');
    setPayoutRuleRate(a.payoutRate != null ? String(a.payoutRate) : '');
    setPayoutRuleFrequency(a.payoutFrequency ?? 'ONE_TIME');
    setPayoutRuleAssignmentId(a.id);
  }

  function handlePayoutRuleSubmit(e: FormEvent) {
    e.preventDefault();
    payoutRuleMutation.mutate();
  }

  function openAmountEdit(payout: Payout) {
    setAmountInput(String(payout.amount));
    setEditingAmountPayoutId(payout.id);
  }

  function handleAmountSubmit(e: FormEvent, payoutId: string) {
    e.preventDefault();
    const amount = Number(amountInput);
    if (!Number.isNaN(amount)) {
      payoutAmountMutation.mutate({ payoutId, amount });
    }
  }

  function openContinueForm() {
    // Pre-fill with the backend's suggested boundary (already pause-adjusted) - still editable,
    // but a sensible starting point instead of blank.
    setContinueDateInput(nextBoundary ?? '');
    setContinueAmountInput(workspace?.monthlyFee != null ? String(workspace.monthlyFee) : '');
    setContinueError(null);
    setContinueFormOpen(true);
  }

  function handleContinueSubmit(e: FormEvent) {
    e.preventDefault();
    if (continueDateInput && continueAmountInput) {
      continueServiceMutation.mutate();
    }
  }

  function openPaymentEdit(payment: ClientPayment) {
    setEditDueDateInput(payment.dueDate);
    setEditAmountInput(String(payment.amount));
    setEditingPaymentId(payment.id);
  }

  function handlePaymentEditSubmit(e: FormEvent, paymentId: string) {
    e.preventDefault();
    const amount = Number(editAmountInput);
    if (editDueDateInput && !Number.isNaN(amount)) {
      paymentUpdateMutation.mutate({ paymentId, dueDate: editDueDateInput, amount });
    }
  }

  const activePause = pauses?.find((p) => !p.resumedAt);
  const firstMonthPayment = clientPayments?.find((payment) => payment.monthNumber === 1);
  const latestPayment = clientPayments?.reduce<ClientPayment | undefined>(
    (latest, payment) => !latest || payment.monthNumber > latest.monthNumber ? payment : latest,
    undefined
  );
  const paymentForServiceStatus = firstMonthPayment?.status === 'PENDING'
    ? firstMonthPayment
    : latestPayment?.status === 'PENDING' ? latestPayment : undefined;

  const isAssignedMediaBuyer = isMediaBuyer && !!assignments?.some(
    (a) => a.role === 'MEDIA_BUYER' && a.employeeId === user?.userId
  );
  const canSeeLeadAnalytics = isAdmin || isClient || isAssignedMediaBuyer;

  // Renewal or end-of-service decisions are available at the current month boundary.
  const todayStr = todayLocalStr();
  const scheduledPause = !!activePause && activePause.pausedAt > todayStr;
  const serviceEnded = workspace?.serviceStatus === 'ENDED';
  const canContinueService = !serviceEnded && !!nextBoundary && todayStr >= nextBoundary;
  const canManuallyPauseService = !serviceEnded && isAdmin
    && !!workspace?.paidServiceStartDate
    && workspace.paidServiceStartDate <= todayStr
    && !!nextBoundary
    && (!trial || trial.outcome === 'CONVERTED');

  return (
    <div>
      <Link to="/workspaces" className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← All workspaces
      </Link>

      {workspace && (
        <div className="mb-7 flex flex-col gap-4">
          <div>
            <Link to={`/workspaces/${id}/profile`} className="text-xl font-semibold text-gray-900 hover:underline">
              {workspace.businessName}
            </Link>
            <p className="flex items-center gap-2 text-sm text-gray-500">
              {workspace.country} · {workspace.industry} ·
              {isAdmin ? (
                <select
                  value={workspace.lifecycleStage}
                  onChange={(e) => stageMutation.mutate(e.target.value as LifecycleStage)}
                  disabled={stageMutation.isPending}
                  className="rounded-full border-0 bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 focus:outline-none disabled:opacity-50"
                >
                  {LIFECYCLE_STAGE_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.stages.map((stage) => (
                        <option key={stage} value={stage}>
                          {stage.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              ) : (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                  {workspace.lifecycleStage}
                </span>
              )}
              {isAdmin && <button type="button" onClick={() => setLifecycleHistoryOpen(true)} className="rounded-full px-2 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50">Status history</button>}
            </p>
          </div>
          <nav aria-label="Workspace tools" className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <Link to={`/workspaces/${id}/meetings`} className="group inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
              <WorkspaceToolIcon name="meetings" /> Meetings
            </Link>
            <Link to="/chat" className="group inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
              <WorkspaceToolIcon name="chat" /> Team chat
            </Link>
            {!isSalesCloser && (
              <Link to={`/workspaces/${id}/leads`} className="group inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
                <WorkspaceToolIcon name="leads" /> Leads <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{leadCount ?? 0}</span>
              </Link>
            )}
            {isAdmin && (
              <Link to={`/workspaces/${id}/campaigns`} className="group inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
                <WorkspaceToolIcon name="campaigns" /> Campaigns
              </Link>
            )}
            {canSeeLeadAnalytics && (
              <Link to={`/workspaces/${id}/lead-analytics`} className="group inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
                <WorkspaceToolIcon name="analytics" /> Analytics
              </Link>
            )}
          </nav>
        </div>
      )}

      {/* Checklist */}
      <div id="onboarding-checklist" className="mb-8 scroll-mt-6">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span aria-hidden="true" className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
              <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="4" y="3" width="12" height="14" rx="2" /><path strokeLinecap="round" strokeLinejoin="round" d="m7 8 1.2 1.2L10.5 7M11.5 8H14m-7 5 1.2 1.2 2.3-2.2m1 1H14" /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-slate-900">Client onboarding checklist</h2>
              {checklist && checklist.length > 0 ? <>
                <p className="mt-0.5 text-sm text-slate-600">
                  {checklist.filter(item => item.status === 'DONE' || item.status === 'NOT_APPLICABLE').length} of {checklist.length} steps resolved
                  {checklist.some(item => item.status === 'PENDING') && <> <span className="text-slate-400">·</span> Next: {checklist.find(item => item.status === 'PENDING')?.itemName}</>}
                </p>
                <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Client onboarding progress" aria-valuemin={0} aria-valuemax={checklist.length} aria-valuenow={checklist.filter(item => item.status === 'DONE' || item.status === 'NOT_APPLICABLE').length}>
                  <div className="h-full rounded-full bg-emerald-600 transition-[width]" style={{ width: `${(checklist.filter(item => item.status === 'DONE' || item.status === 'NOT_APPLICABLE').length / checklist.length) * 100}%` }} />
                </div>
              </> : <p className="mt-0.5 text-sm text-slate-600">Track setup tasks and review each onboarding step.</p>}
            </div>
          </div>
          <button type="button" aria-expanded={checklistExpanded} aria-controls="onboarding-checklist-content"
            onClick={() => setChecklistExpanded(open => !open)}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:self-center">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={`h-4 w-4 transition-transform ${checklistExpanded ? 'rotate-180' : ''}`}><path strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5" /></svg>
            {checklistExpanded ? 'Hide steps' : 'Expand checklist'}
          </button>
        </div>
        <div id="onboarding-checklist-content" className="mt-3" hidden={!checklistExpanded}>
          {checklistLoading && <p className="text-sm text-gray-500">Loading this workspace’s checklist…</p>}
          {checklistError && <p role="alert" className="text-sm text-red-700">The checklist couldn’t load. Refresh the page or reopen this workspace.</p>}
          {!checklistLoading && !checklistError && checklist?.length === 0 && <p className="text-sm text-gray-500">No checklist steps were returned for this workspace.</p>}
          {checklist && checklist.length > 0 && <ChecklistFlow items={checklist} workspaceId={id!} />}
        </div>
      </div>

      {/* Assigned Team */}
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Assigned Team</h2>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAssignFormOpen((open) => !open)}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Assign Employee
            </button>
          )}
        </div>

        {assignFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-4">
            <form
              onSubmit={handleAssignSubmit}
              role="dialog"
              aria-modal="true"
              aria-labelledby="assign-employee-title"
              className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 shadow-2xl"
            >
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h3 id="assign-employee-title" className="text-lg font-semibold text-gray-900">Assign employee</h3>
                  <p className="mt-1 text-sm text-gray-500">Choose a ScaleMint team member for {workspace?.businessName ?? 'this workspace'}.</p>
                </div>
                <button type="button" onClick={() => { setAssignFormOpen(false); setSelectedEmployeeId(''); }} className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900">Close</button>
              </div>
              <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-700">
                  Employee
                  <select
                    value={selectedEmployeeId}
                    onChange={(e) => setSelectedEmployeeId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:border-gray-500 focus:outline-none"
                  >
                    <option value="">Select an employee</option>
                    {employees?.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name || emp.email} ({emp.roleName || emp.role.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <p className="mb-1 text-sm font-medium text-gray-700">Role on this client</p>
                  <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
                    {selectedEmployee?.roleName || selectedEmployee?.role.replace(/_/g, ' ') || 'Select an employee first'}
                  </div>
                </div>
                {conflictingAssignment && (
                  <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    This will replace {conflictingAssignment.employeeName || conflictingAssignment.employeeEmail} as{' '}
                    {conflictingAssignment.roleName || conflictingAssignment.role.replace(/_/g, ' ')} on this client.
                  </p>
                )}
                {employees?.length === 0 && <p className="text-sm text-gray-500">Create an employee account before assigning someone to this workspace.</p>}
              </div>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => { setAssignFormOpen(false); setSelectedEmployeeId(''); }} className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                <button
                  type="submit"
                  disabled={assignMutation.isPending || !selectedEmployee}
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {assignMutation.isPending ? 'Assigning...' : 'Assign employee'}
                </button>
              </div>
            </form>
          </div>
        )}

        {assignments && assignments.length === 0 && (
          <p className="text-sm text-gray-500">No one assigned yet.</p>
        )}

        {assignments && assignments.length > 0 && (
          <div className="space-y-2">
            {assignments.map((a) => (
              <div key={a.id} className="rounded-lg border border-gray-200 bg-white p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-fit shrink-0 whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-1 font-medium text-xs text-gray-900">
                      {a.roleName || a.role.replace(/_/g, ' ')}
                    </span>
                    <span className="min-w-0 break-all text-sm text-gray-700">{a.employeeName || a.employeeEmail}</span>
                    {isAdmin && <span className="min-w-0 break-words text-xs leading-5 text-gray-500 sm:max-w-md">{payoutRuleLabel(a, currency, !!trial)}</span>}
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:shrink-0">
                      {(!trial || !['MEDIA_BUYER', 'SALES_CLOSER'].includes(a.role)) && (
                        <button
                          type="button"
                          onClick={() =>
                            payoutRuleAssignmentId === a.id ? setPayoutRuleAssignmentId(null) : openPayoutRuleForm(a)
                          }
                          className="text-xs font-medium text-gray-500 hover:text-gray-900"
                        >
                          {payoutRuleAssignmentId === a.id ? 'Cancel' : 'Payout Rule'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => unassignMutation.mutate(a.id)}
                          className="min-h-9 px-1 text-xs font-medium text-gray-500 hover:text-red-600"
                        aria-label="Remove"
                      >
                          Remove
                      </button>
                    </div>
                  )}
                </div>

                {payoutRuleAssignmentId === a.id && (
                  <form
                    onSubmit={handlePayoutRuleSubmit}
                    className="mt-3 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-3"
                  >
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">Type</label>
                      <select
                        value={payoutRuleType}
                        onChange={(e) => setPayoutRuleType(e.target.value as PayoutRuleType)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                      >
                        <option value="PERCENTAGE">% of monthly fee</option>
                        <option value="FLAT">Flat {CURRENCY_SYMBOLS[currency]} amount</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        {payoutRuleType === 'PERCENTAGE' ? 'Percent' : `Amount (${CURRENCY_SYMBOLS[currency]})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={payoutRuleRate}
                        onChange={(e) => setPayoutRuleRate(e.target.value)}
                        placeholder="Leave blank to remove"
                        className="w-32 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">Frequency</label>
                      <select
                        value={payoutRuleFrequency}
                        onChange={(e) => setPayoutRuleFrequency(e.target.value as PayoutFrequency)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                      >
                        <option value="ONE_TIME">One-time</option>
                        <option value="MONTHLY">Every month</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={payoutRuleMutation.isPending}
                      className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                    >
                      {payoutRuleMutation.isPending ? 'Saving...' : 'Save'}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Client Login */}
      {isAdmin && (
        <div className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Client Login</h2>
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            {clientLogin && (
              <p className="text-sm text-gray-700">
                <span className="font-medium text-gray-900">{clientLogin.name || '—'}</span> · {clientLogin.email}
              </p>
            )}
            {clientLoginMissing && !clientLogin && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-500">No client login is linked to this workspace yet.</p>
                <button
                  type="button"
                  onClick={() => { clientLoginMutation.reset(); setClientLoginFormOpen(true); }}
                  className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
                >
                  Create client login
                </button>
              </div>
            )}
          </div>
          {clientLoginFormOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-4">
              <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="client-login-title"
                autoComplete="on"
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  clientLoginMutation.mutate({ name: clientLoginName, email: clientLoginEmail, password: clientLoginPassword });
                }}
                className="w-full max-w-lg rounded-xl border border-gray-200 bg-white p-5 shadow-2xl"
              >
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h3 id="client-login-title" className="text-lg font-semibold text-gray-900">Create client login</h3>
                    <p className="mt-1 text-sm text-gray-500">This login will be linked to {workspace?.businessName ?? 'this workspace'}.</p>
                  </div>
                  <button type="button" onClick={() => setClientLoginFormOpen(false)} className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900">Close</button>
                </div>
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-gray-700">
                    Client name
                    <input name="name" autoComplete="name" value={clientLoginName} onChange={(event) => setClientLoginName(event.target.value)} onInput={(event) => setClientLoginName(event.currentTarget.value)} onBlur={(event) => setClientLoginName(event.currentTarget.value)} required className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-normal" />
                  </label>
                  <label className="block text-sm font-medium text-gray-700">
                    Email
                    <input name="email" type="email" autoComplete="email" value={clientLoginEmail} onChange={(event) => setClientLoginEmail(event.target.value)} onInput={(event) => setClientLoginEmail(event.currentTarget.value)} onBlur={(event) => setClientLoginEmail(event.currentTarget.value)} required className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-normal" />
                  </label>
                  <label className="block text-sm font-medium text-gray-700">
                    Temporary password
                    <input name="new-password" type="password" value={clientLoginPassword} onChange={(event) => setClientLoginPassword(event.target.value)} required autoComplete="new-password" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-normal" />
                  </label>
                </div>
                {clientLoginMutation.isError && <p role="alert" className="mt-3 text-sm text-red-600">Could not create the client login. Check that this email is not already in use.</p>}
                <div className="mt-6 flex justify-end gap-2">
                  <button type="button" onClick={() => setClientLoginFormOpen(false)} className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                  <button type="submit" disabled={clientLoginMutation.isPending} className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                    {clientLoginMutation.isPending ? 'Creating…' : 'Create login'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {(isAdmin || isClient) && id && <ClientTeamManager workspaceId={id} />}

      {/* Lead Webhook */}
      {isAdmin && (
        <div className="mb-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Lead Webhook</h2>
            <button
              type="button"
              onClick={() => webhookKeyMutation.mutate()}
              disabled={webhookLoading || webhookLoadError || webhookKeyMutation.isPending}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {webhookKeyMutation.isPending
                ? 'Generating...'
                : webhook?.webhookKey
                ? 'Regenerate Key'
                : 'Generate Key'}
            </button>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            {webhookLoading ? (
              <p role="status" className="text-sm text-gray-500">Loading webhook key…</p>
            ) : webhookLoadError ? (
              <p role="alert" className="text-sm text-gray-600">Couldn’t load the webhook key. Reload the workspace to retry.</p>
            ) : webhook?.webhookKey ? (
              <>
                <p className="mb-2 text-xs text-gray-500">
                  Point this client's website form at this URL so leads land in ScaleMint the instant they're submitted:
                </p>
                <code className="block break-all rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-800">
                  POST {window.location.origin}/api/webhooks/leads/{webhook.webhookKey}
                </code>
                <p className="mt-3 mb-1 text-xs text-gray-500">JSON body:</p>
                <code className="block whitespace-pre rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-800">
{`{
  "name": "Jane Doe",
  "phone": "5551234567",
  "email": "jane@example.com",
  "currentlyInsured": "No",
  "purchaseTimeline": "This month",
  "campaignName": "Spring Promo"
}`}
                </code>
                <p className="mt-2 text-xs text-gray-500">
                  "campaignName" is optional - leads without one land in a shared "Website - General" bucket, tracked
                  separately from Meta/Google campaigns under{' '}
                  <Link to={`/workspaces/${id}/campaigns`} className="underline">
                    Campaigns
                  </Link>
                  .
                </p>
              </>
            ) : (
              <p className="text-sm text-gray-500">No webhook key yet — generate one to connect this client's website form.</p>
            )}
          </div>
        </div>
      )}

      {/* Service Tracking + Payouts */}
      {(isAdmin || isClient || isAssignedMediaBuyer) && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Service Tracking</h2>
            {isAdmin && trial?.outcome !== 'DECLINED' && (
              <button
                type="button"
                onClick={() => (serviceFormOpen ? setServiceFormOpen(false) : openServiceForm())}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                {serviceFormOpen ? 'Cancel' : 'Edit'}
              </button>
            )}
          </div>

          <div className="mb-4 rounded-lg border border-gray-200 bg-white p-4">
            <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
              <div>
                <dt className="text-gray-500">Monthly fee</dt>
                <dd className="mt-1 font-medium text-gray-900">
                  {formatMoney(workspace?.monthlyFee, currency)}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Trial start</dt>
                <dd className="mt-1 font-medium text-gray-900">
                  {trial?.startedAt && trial.timeZone
                    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: trial.timeZone }).format(new Date(trial.startedAt))
                    : trial?.startDate ? formatDateOnly(trial.startDate) : '—'}
                </dd>
                {isAdmin && trial && !trial.outcome && <button type="button" onClick={() => { startTrialMutation.reset(); setTrialLaunchFormOpen(true); }} className="mt-1 text-xs font-medium text-indigo-700 hover:underline">Edit trial start</button>}
                {(isAdmin || isAssignedMediaBuyer) && !trial && trialNotStarted && <button type="button" onClick={() => { startTrialMutation.reset(); setTrialLaunchFormOpen(true); }} className="mt-1 text-xs font-medium text-indigo-700 hover:underline">Record trial start</button>}
              </div>
              <div>
                <dt className="text-gray-500">Paid service start</dt>
                <dd className="mt-1 font-medium text-gray-900">
                  {workspace?.paidServiceStartDate
                    ? formatDateOnly(workspace.paidServiceStartDate)
                    : trial?.outcome === 'DECLINED' ? 'Not starting — client declined' : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Client time zone</dt>
                <dd className="mt-1 font-medium text-gray-900">
                  {workspace?.timeZone ? timezoneLabel(workspace.timeZone) : 'Not set'}
                </dd>
              </div>
            </dl>

            {serviceFormOpen && (
              <form onSubmit={handleServiceSubmit} className="mt-4 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Monthly fee ({CURRENCY_SYMBOLS[currency]})</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={monthlyFeeInput}
                    onChange={(e) => setMonthlyFeeInput(e.target.value)}
                    className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Paid service start</label>
                  <input
                    type="date"
                    value={paidStartInput}
                    onChange={(e) => setPaidStartInput(e.target.value)}
                    className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                  <p className="mt-1 max-w-xs text-xs text-gray-500">Defaults to 15 days after the trial starts. Change it here if the client requests a different service start date.</p>
                </div>
                <button
                  type="submit"
                  disabled={serviceDatesMutation.isPending}
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {serviceDatesMutation.isPending ? 'Saving...' : 'Save'}
                </button>
              </form>
            )}
            {trial ? (
              <div className="mt-4 rounded-lg bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
                <p>
                  Trial ends {trial.endsAt && trial.timeZone
                    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: trial.timeZone }).format(new Date(trial.endsAt))
                    : formatDateOnly(trial.endDate)} · {trial.daysRemaining} days remaining
                  {trial.timeZone ? ` (${timezoneLabel(trial.timeZone)})` : ''}
                </p>
                {trial.launchEvidence && <p className="mt-1 text-xs text-indigo-800">Launch proof: {trial.launchEvidence}</p>}
              </div>
            ) : (isAdmin || isAssignedMediaBuyer) && trialNotStarted ? (
              <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-green-900">Record the first live ad delivery to start the 15-day trial. The service start date will be set 15 days later.</p>
                  <button type="button" onClick={() => { startTrialMutation.reset(); setTrialLaunchFormOpen(true); }} className="rounded-md bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
                    Record live ads and start trial
                  </button>
                </div>
                {trialError && (trialError as { response?: { status?: number } }).response?.status !== 404 && <p className="mt-2 text-sm text-amber-800">Could not load trial status.</p>}
              </div>
            ) : null}
            {trialLaunchFormOpen && (
              <TrialLaunchDialog
                key={`${trial?.startedAt ?? 'new'}-${intakeForm?.timeZone ?? ''}`}
                initialStartedAt={trial?.startedAt ?? null}
                initialTimeZone={trial?.timeZone ?? workspace?.timeZone ?? intakeForm?.timeZone ?? getBrowserTimezone()}
                initialEvidence={trial?.launchEvidence ?? null}
                isPending={startTrialMutation.isPending}
                errorMessage={startTrialMutation.isError
                  ? (startTrialMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not save the trial start.'
                  : null}
                onClose={() => setTrialLaunchFormOpen(false)}
                onSubmit={(payload) => startTrialMutation.mutate(payload)}
              />
            )}
          </div>

          <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Service Status</p>
                {workspace?.serviceStatus === 'TRIAL_REVIEW' ? (
                  <p className="mt-1 text-sm font-medium text-indigo-700">
                    Trial review needed — for Continue, set the monthly fee here first, then choose Continue or Decline in the Trial started checklist.
                  </p>
                ) : workspace?.serviceStatus === 'SCHEDULED' ? (
                  <p className="mt-1 text-sm font-medium text-indigo-700">Paid service is scheduled to start {workspace.paidServiceStartDate ? formatDateOnly(workspace.paidServiceStartDate) : 'later'}.</p>
                ) : workspace?.serviceStatus === 'AWAITING_PAYMENT' ? (
                  <p className="mt-1 text-sm font-medium text-amber-700">
                    Awaiting {paymentForServiceStatus ? `month ${paymentForServiceStatus.monthNumber} payment due ${formatDateOnly(paymentForServiceStatus.dueDate)}` : 'first payment'}; mark it received after confirming payment.
                  </p>
                ) : workspace?.serviceStatus === 'PAYMENT_OVERDUE' ? (
                  <p className="mt-1 text-sm font-medium text-red-700">
                    {paymentForServiceStatus ? `Month ${paymentForServiceStatus.monthNumber} payment is overdue since ${formatDateOnly(paymentForServiceStatus.dueDate)}.` : 'A service payment is overdue.'} Mark it received when paid or schedule a pause for the end of this billing period.
                  </p>
                ) : workspace?.serviceStatus === 'DECLINED' ? (
                  <p className="mt-1 text-sm font-medium text-gray-600">Client declined after the trial — no paid service is scheduled.</p>
                ) : workspace?.serviceStatus === 'ENDED' ? (
                  <p className="mt-1 text-sm font-medium text-gray-600">Paid service has ended. No future client payment or employee payout month will be created.</p>
                ) : workspace?.serviceStatus === 'PAUSED' ? (
                  <p className="mt-1 text-sm font-medium text-amber-700">
                    ⏸ Paused{activePause && ` since ${formatDateOnly(activePause.pausedAt)}`}
                    {' '}— awaiting continuation confirmation below
                  </p>
                ) : workspace?.serviceStatus === 'ACTIVE' ? (
                  <p className="mt-1 text-sm font-medium text-green-700">✓ Active</p>
                ) : (
                  <p className="mt-1 text-sm font-medium text-gray-500">{trial?.outcome == null && trial?.startedAt ? 'Free trial active' : 'In Process'}</p>
                )}
              </div>
              {isAdmin && activePause && !serviceEnded ? (
                <button
                  type="button"
                  onClick={() => { setPauseError(null); resumeServiceMutation.mutate(); }}
                  disabled={resumeServiceMutation.isPending}
                  className="rounded-md border border-green-300 px-3 py-1.5 text-xs font-medium text-green-800 hover:bg-green-50 disabled:opacity-50"
                >
                  {resumeServiceMutation.isPending ? 'Updating…' : scheduledPause ? 'Cancel scheduled pause' : 'Resume service'}
                </button>
              ) : canManuallyPauseService ? (
                <button
                  type="button"
                  onClick={() => { setPauseError(null); setPauseFormOpen((open) => !open); }}
                  className="rounded-md border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50"
                >
                  {pauseFormOpen ? 'Cancel pause' : 'Pause service'}
                </button>
              ) : null}
              {isAdmin && workspace?.serviceStatus === 'PAUSED' && (
                <button
                  type="button"
                  onClick={() => setEndServiceConfirmOpen(true)}
                  className="ml-2 rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >Decline future service</button>
              )}
            </div>

            {pauseFormOpen && isAdmin && !activePause && (
              <form
                onSubmit={(event) => { event.preventDefault(); if (pauseReasonInput.trim()) pauseServiceMutation.mutate(); }}
                className="mt-4 flex flex-wrap items-end gap-3 rounded-md border border-amber-200 bg-amber-50 p-3"
              >
                <p className="w-full text-xs text-gray-600">
                  Service will continue through {nextBoundary ? formatDateOnly(nextBoundary) : 'the current billing period'} and pause at the end of that period.
                </p>
                <div className="min-w-[240px] flex-1">
                  <label htmlFor="pause-reason" className="mb-1 block text-xs font-medium text-gray-600">Reason for pausing</label>
                  <input
                    id="pause-reason"
                    value={pauseReasonInput}
                    onChange={(event) => setPauseReasonInput(event.target.value)}
                    maxLength={500}
                    required
                    autoFocus
                    placeholder="For example, client requested a temporary pause"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!pauseReasonInput.trim() || pauseServiceMutation.isPending}
                  className="rounded-md bg-gray-900 px-3 py-2 text-xs font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                >
                  {pauseServiceMutation.isPending ? 'Pausing…' : 'Confirm pause'}
                </button>
              </form>
            )}
            {pauseError && <p role="alert" className="mt-2 text-sm text-red-600">{pauseError}</p>}
            {scheduledPause && activePause && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Pause scheduled for {formatDateOnly(activePause.pausedAt)}. Service continues until the current billing period ends.
              </p>
            )}

            {pauses && pauses.filter((p) => p.resumedAt).length > 0 && (
              <div className="mt-4 border-t border-gray-100 pt-3">
                <p className="mb-2 text-xs font-medium text-gray-500">History</p>
                <ul className="space-y-1 text-xs text-gray-600">
                  {pauses
                    .filter((p) => p.resumedAt)
                    .map((p) => (
                      <li key={p.id}>
                        {formatDateOnly(p.pausedAt)} → {formatDateOnly(p.resumedAt!)}
                        {p.reason && ` — ${p.reason}`}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>

          {isAdmin && clientPayments && clientPayments.length > 0 && (
            <div className="mb-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Client payments and employee payouts
                </h3>
                {paymentStatusError && <p className="text-xs text-red-600">{paymentStatusError}</p>}
                {canContinueService && !activePause ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (continueFormOpen ? setContinueFormOpen(false) : openContinueForm())}
                      className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                    >
                      {continueFormOpen ? 'Cancel' : 'Continue next month'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEndServiceConfirmOpen(true)}
                      className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >Decline future service</button>
                  </div>
                ) : (
                  nextBoundary && (
                    <span className="text-xs text-gray-400">
                      Current period runs through {formatDateOnly(nextBoundary)}
                    </span>
                  )
                )}
              </div>

              {continueFormOpen && (
                <form
                  onSubmit={handleContinueSubmit}
                  className="mb-3 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
                >
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Next service month starts</label>
                    <input
                      type="date"
                      value={continueDateInput}
                      readOnly
                      className="rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Monthly fee ({CURRENCY_SYMBOLS[currency]})</label>
                    <input
                      type="number"
                      value={continueAmountInput}
                      readOnly
                      className="w-32 rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={continueServiceMutation.isPending}
                    className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                  >
                    {continueServiceMutation.isPending ? 'Saving...' : 'Confirm continuation'}
                  </button>
                  {continueError && <p className="w-full text-sm text-red-600">{continueError}</p>}
                </form>
              )}

              <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Month</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Due</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientPayments.map((payment) => {
                      const isEditing = editingPaymentId === payment.id;
                      const isPending = payment.status === 'PENDING';
                      return (
                        <Fragment key={payment.id}>
                        <tr className="border-b border-gray-100 last:border-0">
                          <td className="px-4 py-3 font-medium text-gray-900">Month {payment.monthNumber}</td>
                          {isEditing ? (
                            <td className="px-4 py-3" colSpan={2}>
                              <form
                                onSubmit={(e) => handlePaymentEditSubmit(e, payment.id)}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <input
                                  type="date"
                                  value={editDueDateInput}
                                  onChange={(e) => setEditDueDateInput(e.target.value)}
                                  required
                                  autoFocus
                                  className="rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editAmountInput}
                                  onChange={(e) => setEditAmountInput(e.target.value)}
                                  required
                                  className="w-24 rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                                />
                                <button type="submit" className="text-xs text-gray-500 hover:text-gray-900">
                                  ✓
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPaymentId(null)}
                                  className="text-xs text-gray-400 hover:text-red-600"
                                >
                                  ×
                                </button>
                              </form>
                            </td>
                          ) : (
                            <>
                              <td className="px-4 py-3 font-medium text-gray-900">
                                {isPending ? (
                                  <button
                                    type="button"
                                    onClick={() => openPaymentEdit(payment)}
                                    className="hover:underline"
                                    title="Click to edit"
                                  >
                                    {formatMoney(payment.amount, currency)}
                                  </button>
                                ) : (
                                  formatMoney(payment.amount, currency)
                                )}
                              </td>
                              <td className="px-4 py-3 text-gray-500">
                                {isPending ? (
                                  <button
                                    type="button"
                                    onClick={() => openPaymentEdit(payment)}
                                    className="hover:underline"
                                    title="Click to edit"
                                  >
                                    {formatDateOnly(payment.dueDate)}
                                  </button>
                                ) : (
                                  formatDateOnly(payment.dueDate)
                                )}
                              </td>
                            </>
                          )}
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-medium ${
                                payment.status === 'RECEIVED'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {payment.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isPending ? (
                              <button
                                type="button"
                                disabled={paymentStatusMutation.isPending}
                                onClick={() => {
                                  if (window.confirm(`Confirm that ${formatMoney(payment.amount, currency)} for Month ${payment.monthNumber} has actually been received?`)) {
                                    paymentStatusMutation.mutate(payment.id);
                                  }
                                }}
                                className="text-xs font-medium text-gray-500 hover:text-gray-900 disabled:opacity-50"
                              >
                                Mark Received
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={paymentReversalMutation.isPending}
                                onClick={() => {
                                  const reason = window.prompt('Why does this received payment need correction?');
                                  if (!reason?.trim()) return;
                                  if (window.confirm('This returns the client payment to Pending. Employee payout entries remain because the service month was recorded. Continue?')) {
                                    paymentReversalMutation.mutate({ paymentId: payment.id, reason: reason.trim() });
                                  }
                                }}
                                className="text-xs font-medium text-amber-700 hover:text-amber-900 disabled:opacity-50"
                              >
                                Correct
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPaymentHistoryId((current) => current === payment.id ? null : payment.id)}
                              className="ml-3 text-xs font-medium text-gray-400 hover:text-gray-700"
                            >
                              {paymentHistoryId === payment.id ? 'Hide history' : 'History'}
                            </button>
                            {isPending && payment.monthNumber !== 1 && (
                              <button
                                type="button"
                                disabled={paymentCancelMutation.isPending}
                                onClick={() => {
                                  if (confirm('Cancel this payment entry? This removes it permanently.')) {
                                    paymentCancelMutation.mutate(payment.id);
                                  }
                                }}
                                className="ml-3 text-xs font-medium text-gray-400 hover:text-red-600 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                        {paymentHistoryId === payment.id && (
                          <tr className="border-b border-gray-100 bg-gray-50">
                            <td colSpan={5} className="px-4 py-3">
                              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Payment history</p>
                              {paymentHistoryLoading ? (
                                <p className="text-xs text-gray-500">Loading history…</p>
                              ) : clientPaymentHistory?.length ? (
                                <ul className="space-y-1 text-xs text-gray-600">
                                  {clientPaymentHistory.map((event) => (
                                    <li key={event.id}>
                                      {event.fromStatus} → {event.toStatus} · {event.reason} · {event.changedBy} · {new Date(event.changedAt).toLocaleString()}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-gray-500">No status changes recorded yet.</p>
                              )}
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {endServiceConfirmOpen && (canContinueService || workspace?.serviceStatus === 'PAUSED') && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="end-service-title">
                  <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
                    <h3 id="end-service-title" className="text-base font-semibold text-gray-900">Decline future service?</h3>
                    <p className="mt-2 text-sm text-gray-600">ScaleMint will stop creating future client invoices and employee payouts. Existing payment and payout history will stay recorded.</p>
                    {endServiceMutation.isError && <p role="alert" className="mt-3 text-sm text-red-700">{(endServiceMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not end service.'}</p>}
                    <div className="mt-4 flex justify-end gap-2">
                      <button type="button" onClick={() => setEndServiceConfirmOpen(false)} className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700">Keep service</button>
                      <button type="button" onClick={() => endServiceMutation.mutate()} disabled={endServiceMutation.isPending} className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{endServiceMutation.isPending ? 'Saving…' : 'Decline future service'}</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {payouts && payouts.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
              <p className="border-b border-gray-100 px-4 py-2 text-xs text-gray-500">Media buyer payouts are shown in INR and are due at the end of the service month. The closer commission uses the client’s billing currency.</p>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Due</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((payout) => (
                    <tr key={payout.id} className="border-b border-gray-100 last:border-0">
                      <td className="px-4 py-3 font-medium text-gray-900">
                        <Link to={`/employees/${payout.employeeId}`} className="hover:underline">
                          {payout.employeeName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{payoutRoleLabel(payout)}</td>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {editingAmountPayoutId === payout.id ? (
                          <form
                            onSubmit={(e) => handleAmountSubmit(e, payout.id)}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              autoFocus
                              value={amountInput}
                              onChange={(e) => setAmountInput(e.target.value)}
                              className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
                            />
                            <button type="submit" className="text-xs text-gray-500 hover:text-gray-900">
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingAmountPayoutId(null)}
                              className="text-xs text-gray-400 hover:text-red-600"
                            >
                              ×
                            </button>
                          </form>
                        ) : (
                          payout.status === 'PENDING' ? (
                            <button
                              type="button"
                              onClick={() => openAmountEdit(payout)}
                              className="hover:underline"
                              title="Click to edit amount"
                            >
                              {formatMoney(payout.amount, payout.currency)}
                            </button>
                          ) : formatMoney(payout.amount, payout.currency)
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{formatDateOnly(payout.dueDate)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            payout.status === 'PAID' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {payout.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {payout.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={payoutStatusMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`Confirm that ${formatMoney(payout.amount, payout.currency)} was paid to ${payout.employeeName}?`)) {
                                payoutStatusMutation.mutate(payout);
                              }
                            }}
                            className="text-xs font-medium text-gray-500 hover:text-gray-900 disabled:opacity-50"
                          >
                            Mark Paid
                          </button>
                        )}
                        {payout.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={payoutCancelMutation.isPending}
                            onClick={() => {
                              if (confirm('Cancel this payout? This removes it permanently.')) {
                                payoutCancelMutation.mutate(payout.id);
                              }
                            }}
                            className="ml-3 text-xs font-medium text-gray-400 hover:text-red-600 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {payouts && payouts.length === 0 && (
            <div className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-4 text-sm text-gray-500">
              Employee payouts appear here after the related client payment is marked received. A declined trial creates the media buyer’s trial payout separately.
            </div>
          )}
        </div>
      )}

      {isAdmin && lifecycleHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLifecycleHistoryOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="workspace-history-title"
            className="flex max-h-[min(80vh,680px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Workspace activity</p>
                <h2 id="workspace-history-title" className="mt-1 text-lg font-semibold text-gray-900">Status history</h2>
                <p className="mt-1 text-sm text-gray-500">{workspace?.businessName ?? 'Workspace'} · newest first</p>
              </div>
              <button
                type="button"
                onClick={() => setLifecycleHistoryOpen(false)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close status history"
              >
                <svg viewBox="0 0 20 20" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </header>
            <div className="overflow-y-auto px-6 py-5">
              {lifecycleHistoryLoading ? (
                <div className="flex items-center gap-3 py-8 text-sm text-gray-500">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                  Loading status history…
                </div>
              ) : lifecycleHistory?.length ? (
                <ol className="relative space-y-0">
                  {[...lifecycleHistory].reverse().map((entry, index, entries) => (
                    <li key={entry.id} className="relative flex gap-4 pb-6 last:pb-0">
                      {index < entries.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-gray-200" aria-hidden="true" />}
                      <span className={`relative mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] border-white ring-1 ${index === 0 ? 'bg-indigo-600 ring-indigo-200' : 'bg-gray-300 ring-gray-200'}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1 rounded-xl border border-gray-100 bg-gray-50/70 px-4 py-3">
                        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                          <p className="font-medium text-gray-900">{entry.stage.replace(/_/g, ' ')}</p>
                          <time className="text-xs text-gray-500" dateTime={entry.occurredAt}>
                            {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.occurredAt))}
                          </time>
                        </div>
                        <p className="mt-1 text-xs capitalize text-gray-500">{entry.event.replace(/_/g, ' ').toLowerCase()}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="py-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                    <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
                      <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <p className="mt-3 text-sm font-medium text-gray-800">No status changes yet</p>
                  <p className="mt-1 text-sm text-gray-500">Workspace status updates will appear here.</p>
                </div>
              )}
            </div>
            <footer className="flex justify-end border-t border-gray-100 bg-gray-50/70 px-6 py-4">
              <button type="button" onClick={() => setLifecycleHistoryOpen(false)} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Close</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
