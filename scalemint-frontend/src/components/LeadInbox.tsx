import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll, type CollectionPage } from '../lib/api';
import { showToast } from '../lib/mutationFeedback';
import { formatMoney, type Currency } from '../lib/currency';
import { LEAD_STAGES, type Lead, type LeadStage, type UpdateLeadInput } from '../types/lead';
import { DateTimePicker } from './DateTimePicker';

export const stageLabel: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified',
  APPOINTMENT: 'Appointment', QUOTE_SENT: 'Quote sent', WON: 'Won', LOST: 'Lost',
};

export const sourceLabel = (lead: Pick<Lead, 'source' | 'sourceLabel'>) => lead.sourceLabel || lead.source;

const button = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 sm:min-h-0';
const input = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:min-h-0';

function localDateTimeValue(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function LeadPipeline({ workspaceId, filters, selectedStage, openLead, showStage }: {
  workspaceId: string;
  filters: Record<string, string | number | undefined>;
  selectedStage: string;
  openLead: (id: string) => void;
  showStage: (stage: LeadStage) => void;
}) {
  const stages = LEAD_STAGES.filter(stage => !selectedStage || stage === selectedStage);
  const columns = useQueries({
    queries: stages.map(stage => {
      const params = { ...filters, 'filter.stage': stage, page: 0, size: 5 };
      return {
        queryKey: ['leads', workspaceId, 'pipeline', params],
        queryFn: async ({ signal }: { signal: AbortSignal }) =>
          (await api.get<CollectionPage<Lead>>(`/workspaces/${workspaceId}/leads`, { params, signal })).data,
        refetchInterval: 15000,
      };
    }),
  });
  return (
    <section aria-label="Lead pipeline" className="grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-4">
      {stages.map((stage, index) => {
        const column = columns[index];
        return (
          <section key={stage} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-100/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">{stageLabel[stage]}</h2>
              <span className="rounded-full bg-white px-2.5 py-1 text-xs tabular-nums text-slate-600">{column.data?.total ?? '—'}</span>
            </div>
            {column.isPending && <p className="p-2 text-sm text-slate-500">Loading leads…</p>}
            {column.isError && <button className={button} onClick={() => void column.refetch()}>Retry loading {stageLabel[stage].toLowerCase()}</button>}
            {column.data?.total === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">No leads in this stage</p>}
            <ul className="space-y-3">
              {column.data?.items.map(lead => (
                <li key={lead.id}>
                  <button onClick={() => openLead(lead.id)} className="block w-full rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-500 hover:shadow-md">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="break-all text-sm font-semibold text-slate-900">{lead.name}</span>
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">{sourceLabel(lead)}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-600">{lead.campaignName || lead.email || lead.phone || 'No contact details'}</p>
                  </button>
                </li>
              ))}
            </ul>
            {(column.data?.total ?? 0) > 5 && <button className="mt-3 text-sm font-medium text-teal-800 hover:underline" onClick={() => showStage(stage)}>View all {column.data?.total}</button>}
          </section>
        );
      })}
    </section>
  );
}

type StageChange = { from: LeadStage | null; to: LeadStage; at: string };
type ContactAttemptMethod = 'CALL' | 'TEXT' | 'EMAIL' | 'OTHER';
type ContactAttemptOutcome = 'NO_ANSWER' | 'LEFT_VOICEMAIL' | 'CONNECTED' | 'MESSAGE_SENT' | 'REPLIED' | 'APPOINTMENT_BOOKED' | 'OTHER';
type ContactAttempt = {
  id: string;
  method: ContactAttemptMethod;
  outcome: ContactAttemptOutcome;
  note: string | null;
  attemptedAt: string;
  createdByName: string;
};
type FollowUpOutcome = 'SPOKE_WITH_LEAD' | 'NO_ANSWER' | 'LEFT_VOICEMAIL' | 'MESSAGE_SENT' | 'REPLIED' | 'APPOINTMENT_BOOKED' | 'NO_FURTHER_FOLLOWUP' | 'OTHER';
type FollowUp = {
  id: string;
  leadId: string;
  action: string;
  dueAt: string;
  assignedToId: string | null;
  assignedToName: string | null;
  status: 'OPEN' | 'COMPLETED' | 'CANCELLED';
  outcome: FollowUpOutcome | null;
  completionNote: string | null;
  contactMethod: ContactAttemptMethod | null;
  completedAt: string | null;
  completedByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancellationReason: string | null;
  createdAt: string;
};

const contactMethodLabel: Record<ContactAttemptMethod, string> = {
  CALL: 'Call', TEXT: 'Text', EMAIL: 'Email', OTHER: 'Other',
};
const contactOutcomeLabel: Record<ContactAttemptOutcome, string> = {
  NO_ANSWER: 'No answer', LEFT_VOICEMAIL: 'Left voicemail', CONNECTED: 'Spoke with lead', MESSAGE_SENT: 'Message sent',
  REPLIED: 'Received a reply', APPOINTMENT_BOOKED: 'Appointment booked', OTHER: 'Other',
};
const followUpOutcomeLabel: Record<FollowUpOutcome, string> = {
  SPOKE_WITH_LEAD: 'Spoke with lead', NO_ANSWER: 'No answer', LEFT_VOICEMAIL: 'Left voicemail',
  MESSAGE_SENT: 'Message sent', REPLIED: 'Received a reply', APPOINTMENT_BOOKED: 'Appointment booked',
  NO_FURTHER_FOLLOWUP: 'No further follow-up needed', OTHER: 'Other',
};

export function LeadDetail({ workspaceId, leadId, currency, canEdit, canChangeStage, close, onEdit }: {
  workspaceId: string; leadId: string; currency: Currency; canEdit: boolean; canChangeStage: boolean; close: () => void; onEdit?: (lead: Lead) => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const path = `/workspaces/${workspaceId}/leads/${leadId}`;
  const [notes, setNotes] = useState<string | null>(null);
  const [labels, setLabels] = useState<string | null>(null);
  const [followUpAction, setFollowUpAction] = useState('');
  const [followUpDueAt, setFollowUpDueAt] = useState('');
  const [followUpAssigneeId, setFollowUpAssigneeId] = useState('');
  const [editingFollowUpId, setEditingFollowUpId] = useState<string | null>(null);
  const [completingFollowUp, setCompletingFollowUp] = useState(false);
  const [completionOutcome, setCompletionOutcome] = useState<FollowUpOutcome>('NO_ANSWER');
  const [completionMethod, setCompletionMethod] = useState<ContactAttemptMethod | 'NONE'>('NONE');
  const [completionNote, setCompletionNote] = useState('');
  const [dealValue, setDealValue] = useState<string | null>(null);
  const [attemptMethod, setAttemptMethod] = useState<ContactAttemptMethod>('CALL');
  const [attemptOutcome, setAttemptOutcome] = useState<ContactAttemptOutcome>('NO_ANSWER');
  const [attemptNote, setAttemptNote] = useState('');
  const [mobileSection, setMobileSection] = useState<'lead' | 'notes' | 'activity'>('lead');
  const owners = useQuery({
    queryKey: ['lead-owners', workspaceId],
    queryFn: async ({ signal }) => (await api.get<CollectionPage<{ id: string; name: string }>>(
      `/workspaces/${workspaceId}/lead-owners`, { signal, params: { size: 100 } },
    )).data.items,
  });
  const detail = useQuery({
    queryKey: ['leads', workspaceId, 'detail', leadId],
    queryFn: async ({ signal }) => (await api.get<Lead>(path, { signal })).data,
  });
  const history = useQuery({
    queryKey: ['leads', workspaceId, 'history', leadId],
    queryFn: async ({ signal }) => (await api.get<CollectionPage<StageChange>>(
      `${path}/stage-history`, { signal, params: { size: 50 } },
    )).data.items,
  });
  const attempts = useQuery({
    queryKey: ['leads', workspaceId, 'contact-attempts', leadId],
    queryFn: () => getAll<ContactAttempt>(`${path}/contact-attempts`),
  });
  const followUps = useQuery({
    queryKey: ['leads', workspaceId, 'follow-ups', leadId],
    queryFn: () => getAll<FollowUp>(`${path}/follow-ups`),
  });
  const activeFollowUp = followUps.data?.find(item => item.status === 'OPEN');
  const stage = useMutation({
    mutationFn: (value: LeadStage) => api.patch(`/leads/${leadId}/stage`, { stage: value }),
    onSuccess: async () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ['leads', workspaceId, 'follow-ups', leadId] }),
    ]),
  });
  const save = useMutation({
    mutationFn: (value: UpdateLeadInput & { labels?: string; ownerId?: string; clearOwner?: boolean }) =>
      api.patch(`/leads/${leadId}`, value),
    onSuccess: async (_response, value) => {
      await queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] });
      if ('notes' in value) setNotes(null);
      if ('labels' in value) setLabels(null);
      if ('dealValue' in value || 'clearDealValue' in value) setDealValue(null);
    },
  });
  const saveFollowUp = useMutation({
    meta: { successMessage: 'Follow-up saved.', errorMessage: 'The follow-up could not be saved.' },
    mutationFn: async () => {
      const dueAt = new Date(followUpDueAt).toISOString();
      if (editingFollowUpId) {
        return (await api.patch<FollowUp>(`/lead-follow-ups/${editingFollowUpId}`, {
          action: followUpAction, dueAt,
          ...(followUpAssigneeId ? { assignedToId: followUpAssigneeId } : { clearAssignee: true }),
        })).data;
      }
      return (await api.post<FollowUp>(`${path}/follow-ups`, {
        action: followUpAction, dueAt, assignedToId: followUpAssigneeId || undefined,
      })).data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['leads', workspaceId, 'follow-ups', leadId] }),
        queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] }),
      ]);
      setFollowUpAction('');
      setFollowUpDueAt('');
      setFollowUpAssigneeId('');
      setEditingFollowUpId(null);
    },
  });
  const completeFollowUp = useMutation({
    meta: { successMessage: 'Follow-up marked complete.', errorMessage: 'The follow-up could not be completed.' },
    mutationFn: () => api.post<FollowUp>(`/lead-follow-ups/${activeFollowUp!.id}/complete`, {
      outcome: completionOutcome,
      ...(completionMethod !== 'NONE' ? { contactMethod: completionMethod } : {}),
      note: completionNote.trim() || undefined,
    }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['leads', workspaceId, 'follow-ups', leadId] }),
        queryClient.invalidateQueries({ queryKey: ['leads', workspaceId, 'contact-attempts', leadId] }),
        queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] }),
      ]);
      setCompletingFollowUp(false);
      setCompletionOutcome('NO_ANSWER');
      setCompletionMethod('NONE');
      setCompletionNote('');
    },
  });
  const addAttempt = useMutation({
    meta: { successMessage: 'Contact attempt logged.', errorMessage: 'The contact attempt could not be saved.' },
    mutationFn: () => api.post<ContactAttempt>(`${path}/contact-attempts`, {
      method: attemptMethod, outcome: attemptOutcome, note: attemptNote.trim() || undefined,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['leads', workspaceId, 'contact-attempts', leadId] });
      setAttemptNote('');
    },
  });
  const lead = detail.data;
  const isTerminalLead = lead?.stage === 'WON' || lead?.stage === 'LOST';
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-2 backdrop-blur-[2px] sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="lead-detail-title" tabIndex={-1} className="flex max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none sm:max-h-[calc(100dvh-3rem)]">
      <header className="z-20 flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">Lead details</p>
          <h2 id="lead-detail-title" className="mt-1 break-all text-xl font-semibold text-slate-900">{lead?.name ?? 'Lead'}</h2>
        </div>
        <div className="flex shrink-0 gap-2">
          {onEdit && lead && <button type="button" className={`${button} sm:hidden`} onClick={() => onEdit(lead)}>Edit</button>}
          <button type="button" className={button} onClick={close}>Close</button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
      {detail.isPending && <p className="mt-3 text-sm text-slate-600">Loading lead…</p>}
      {detail.isError && <p role="alert" className="mt-3 text-sm text-red-700">This lead could not be opened.</p>}
      {lead && (
        <>
        <nav aria-label="Lead detail sections" className="sticky top-0 z-10 -mx-4 grid grid-cols-3 gap-1 border-b border-slate-100 bg-white/95 px-3 py-2 backdrop-blur sm:-mx-6 lg:hidden">
          {([{ id: 'lead', label: 'Lead & follow-up' }, { id: 'notes', label: 'Notes' }, { id: 'activity', label: 'Activity' }] as const).map(item => (
            <button key={item.id} type="button" aria-current={mobileSection === item.id ? 'page' : undefined}
              onClick={() => setMobileSection(item.id)}
              className={`min-h-11 rounded-lg px-2 text-xs font-semibold ${mobileSection === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-4 grid items-start gap-4 lg:gap-5 lg:grid-cols-2">
          <section className={`${mobileSection === 'lead' ? '' : 'hidden lg:block'} min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5`}>
          <h3 className="mb-4 text-sm font-semibold text-slate-900">Lead & follow-up</h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-4 text-sm text-slate-700 sm:grid-cols-2">
            <div><dt className="font-semibold text-slate-500">Source</dt><dd className="mt-1">{sourceLabel(lead)}{lead.campaignName && ` · ${lead.campaignName}`}</dd></div>
            <div><dt className="font-semibold text-slate-500">Received</dt><dd className="mt-1">{new Date(lead.sourceSubmittedAt ?? lead.createdAt).toLocaleString()}</dd></div>
            <div><dt className="font-semibold text-slate-500">Contact</dt><dd className="mt-1 break-all">{lead.email || 'No email'}<br />{lead.phone || 'No phone'}</dd></div>
            {(lead.location || lead.serviceLine || lead.currentlyInsured || lead.purchaseTimeline) && <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Qualification details</dt>
              <dd className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
                {lead.serviceLine && <span>Service: {lead.serviceLine}</span>}
                {lead.location && <span>Location: {lead.location}</span>}
                {lead.currentlyInsured && <span>Currently insured: {lead.currentlyInsured}</span>}
                {lead.purchaseTimeline && <span>Buying timeline: {lead.purchaseTimeline}</span>}
              </dd>
            </div>}
            {Object.keys(lead.customFields ?? {}).length > 0 && <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Other answers from source</dt>
              <dd className="mt-2 grid gap-2 sm:grid-cols-2">
                {Object.entries(lead.customFields ?? {}).map(([key, value]) => <div key={key} className="min-w-0 rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-xs font-medium text-slate-500">{key}</p><p className="mt-0.5 break-words text-sm text-slate-800">{value}</p>
                </div>)}
              </dd>
            </div>}
            {Object.keys(lead.attribution ?? {}).length > 0 && <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Campaign attribution</dt>
              <dd className="mt-2 flex flex-wrap gap-2">{Object.entries(lead.attribution ?? {}).map(([key, value]) => <span key={key} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"><b>{key}</b>: {value}</span>)}</dd>
            </div>}
            {lead.consentText && <div className="sm:col-span-2"><dt className="font-semibold text-slate-500">Consent recorded</dt><dd className="mt-1 whitespace-pre-wrap text-sm">{lead.consentText}{lead.consentTimestamp && <span className="mt-1 block text-xs text-slate-500">{new Date(lead.consentTimestamp).toLocaleString()}</span>}</dd></div>}
            <div>
              <dt className="font-semibold text-slate-500">Owner</dt>
              <dd className="mt-1">{canEdit && owners.data ? (
                <select aria-label="Lead owner" className={`${input} max-w-full`}
                  value={lead.ownerId ?? ''} disabled={save.isPending}
                  onChange={e => save.mutate({
                    ownerId: e.target.value || undefined, clearOwner: !e.target.value,
                    notes: notes ?? undefined, labels: labels ?? undefined,
                  })}>
                  <option value="">Unassigned</option>
                  {lead.ownerId && !owners.data.some(owner => owner.id === lead.ownerId) && <option value={lead.ownerId} disabled>Former team member</option>}
                  {owners.data.map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                </select>
              ) : owners.data?.find(owner => owner.id === lead.ownerId)?.name ?? (lead.ownerId ? 'Assigned' : 'Unassigned')}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Stage</dt>
              <dd className="mt-1">{canChangeStage ? (
                  <select aria-label="Lead stage" className={`${input} w-full max-w-full`} value={lead.stage} disabled={stage.isPending} onChange={e => stage.mutate(e.target.value as LeadStage)}>
                  {LEAD_STAGES.map(value => <option key={value} value={value}>{stageLabel[value]}</option>)}
                </select>
              ) : stageLabel[lead.stage]}</dd>
            </div>
            <div className="border-t border-slate-100 pt-4 sm:col-span-2">
              <dt className="font-semibold text-slate-500">Deal value (earned revenue)</dt>
              <dd className="mt-1">
                {canEdit ? <form className="grid gap-2" onSubmit={event => {
                  event.preventDefault();
                  const value = dealValue?.trim() ?? '';
                  save.mutate(value === '' ? { clearDealValue: true } : { dealValue: Number(value) });
                }}>
                  <input aria-label="Deal value" type="number" min="0" step="0.01" className={`${input} w-full`} placeholder={`Amount (${currency})`}
                    value={dealValue ?? (lead.dealValue == null ? '' : String(lead.dealValue))} disabled={save.isPending}
                    onChange={event => setDealValue(event.target.value)} />
                  <p className="text-xs leading-5 text-slate-500">Optional. For a won policy, enter your commission or other revenue earned—not the policy’s full value. Leave blank if unknown. Used in revenue and ad return reports.</p>
                  <button className={`${button} justify-self-start`} disabled={save.isPending || dealValue === null}>Save deal value</button>
                </form> : <>
                  <span>{formatMoney(lead.dealValue, currency)}</span>
                  <p className="mt-1 text-xs leading-5 text-slate-500">Earned commission or revenue for a won lead; excluded when blank.</p>
                </>}
              </dd>
            </div>
            <div className="border-t border-slate-100 pt-4 sm:col-span-2">
              <dt className="font-semibold text-slate-900">Follow-up</dt>
              <dd className="mt-2 space-y-3">
                {followUps.isPending && <p className="text-xs text-slate-500">Loading follow-ups…</p>}
                {followUps.isError && <p role="alert" className="text-xs text-rose-700">Follow-ups could not be loaded.</p>}
                {activeFollowUp && !editingFollowUpId && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{activeFollowUp.action}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${Date.parse(activeFollowUp.dueAt) <= Date.now() ? 'bg-rose-100 text-rose-800' : 'bg-sky-100 text-sky-800'}`}>
                      {Date.parse(activeFollowUp.dueAt) <= Date.now() ? 'Overdue' : 'Upcoming'}
                    </span>
                  </div>
                  <time className="mt-1 block text-xs text-slate-600" dateTime={activeFollowUp.dueAt}>{new Date(activeFollowUp.dueAt).toLocaleString()}</time>
                  <p className="mt-1 text-xs text-slate-500">Assigned to {activeFollowUp.assignedToName || 'No one'}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canEdit && <>
                      <button type="button" className={button} onClick={() => {
                        setEditingFollowUpId(activeFollowUp.id);
                        setFollowUpAction(activeFollowUp.action);
                        setFollowUpDueAt(localDateTimeValue(activeFollowUp.dueAt));
                        setFollowUpAssigneeId(activeFollowUp.assignedToId ?? '');
                      }}>Edit / reschedule</button>
                      <button type="button" className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-700" onClick={() => setCompletingFollowUp(true)}>Mark complete</button>
                    </>}
                  </div>
                </div>}
                {completingFollowUp && activeFollowUp && <form className="grid gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3" onSubmit={event => { event.preventDefault(); completeFollowUp.mutate(); }}>
                  <p className="text-sm font-semibold text-slate-900">Complete: {activeFollowUp.action}</p>
                  <label className="grid gap-1 text-xs font-medium text-slate-600">Outcome
                    <select className={input} value={completionOutcome} disabled={completeFollowUp.isPending} onChange={event => {
                      const outcome = event.target.value as FollowUpOutcome;
                      setCompletionOutcome(outcome);
                      if (outcome === 'NO_FURTHER_FOLLOWUP') setCompletionMethod('NONE');
                    }}>
                      {Object.entries(followUpOutcomeLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-slate-600">Also add to contact history
                    <select className={input} value={completionMethod} disabled={completeFollowUp.isPending || completionOutcome === 'NO_FURTHER_FOLLOWUP'} onChange={event => setCompletionMethod(event.target.value as ContactAttemptMethod | 'NONE')}>
                      <option value="NONE">No contact attempt</option>
                      {Object.entries(contactMethodLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <textarea className={input} rows={2} maxLength={1000} placeholder="Optional note"
                    value={completionNote} disabled={completeFollowUp.isPending} onChange={event => setCompletionNote(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <button className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800" disabled={completeFollowUp.isPending}>{completeFollowUp.isPending ? 'Saving…' : 'Confirm completion'}</button>
                    <button type="button" className={button} disabled={completeFollowUp.isPending} onClick={() => setCompletingFollowUp(false)}>Keep open</button>
                  </div>
                </form>}
                {canEdit && !isTerminalLead && (!activeFollowUp || editingFollowUpId) && <form className="grid gap-2 rounded-xl border border-slate-200 p-3" onSubmit={event => { event.preventDefault(); saveFollowUp.mutate(); }}>
                  <p className="text-xs font-semibold text-slate-700">{editingFollowUpId ? 'Update follow-up' : followUps.data?.some(item => item.status === 'COMPLETED') ? 'Schedule the next follow-up' : 'Schedule a follow-up'}</p>
                  <input aria-label="Follow-up action" className={input} maxLength={200} required placeholder="e.g. Call about coverage options"
                    value={followUpAction} disabled={saveFollowUp.isPending} onChange={event => setFollowUpAction(event.target.value)} />
                  <label className="grid gap-1 text-xs font-medium text-slate-600">Due (your local time)
                    <DateTimePicker ariaLabel="Follow-up due date and time" value={followUpDueAt} disabled={saveFollowUp.isPending} onChange={setFollowUpDueAt} />
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-slate-600">Assigned to
                    <select className={input} value={followUpAssigneeId} disabled={saveFollowUp.isPending} onChange={event => setFollowUpAssigneeId(event.target.value)}>
                      <option value="">Lead owner / client</option>
                      {owners.data?.map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                    </select>
                  </label>
                  <div className="flex gap-2">
                    <button className={button} disabled={saveFollowUp.isPending || !followUpAction.trim() || !followUpDueAt}>{saveFollowUp.isPending ? 'Saving…' : editingFollowUpId ? 'Save changes' : 'Schedule follow-up'}</button>
                    {editingFollowUpId && <button type="button" className={button} disabled={saveFollowUp.isPending} onClick={() => { setEditingFollowUpId(null); setFollowUpAction(''); setFollowUpDueAt(''); setFollowUpAssigneeId(''); }}>Cancel</button>}
                  </div>
                </form>}
                {isTerminalLead && <p className="text-xs text-slate-500">No follow-up can be scheduled for a won or lost lead.</p>}
              </dd>
            </div>
          </dl>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Follow-up history</h4>
            {followUps.data?.filter(item => item.status !== 'OPEN').length === 0 && <p className="text-sm text-slate-500">Completed and closed follow-ups will appear here.</p>}
            <ol className="space-y-3 text-sm text-slate-700 lg:max-h-48 lg:overflow-y-auto">
              {followUps.data?.filter(item => item.status !== 'OPEN').map(item => <li key={item.id} className="border-l-2 border-slate-200 pl-3">
                <p className="font-medium">{item.action} · {item.status === 'COMPLETED' ? 'Completed' : 'Closed'}</p>
                {item.outcome && <p className="text-slate-600">{item.contactMethod ? `${contactMethodLabel[item.contactMethod]} · ` : ''}{followUpOutcomeLabel[item.outcome]}</p>}
                {item.cancellationReason && <p className="text-slate-600">{item.cancellationReason}</p>}
                {item.completionNote && <p className="whitespace-pre-wrap text-slate-600">{item.completionNote}</p>}
                <p className="text-xs text-slate-500">{new Date(item.completedAt ?? item.cancelledAt ?? item.createdAt).toLocaleString()} · {item.completedByName ?? item.cancelledByName ?? ''}</p>
              </li>)}
            </ol>
          </div>
          </section>
          <div className={`${mobileSection === 'notes' || mobileSection === 'activity' ? '' : 'hidden lg:block'} min-w-0 space-y-4 lg:space-y-5`}>
          <section className={`${mobileSection === 'notes' ? '' : 'hidden lg:block'} rounded-xl border border-slate-200 bg-white p-4 sm:p-5`}>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Notes & labels</h3>
            {canEdit ? (
              <form onSubmit={e => {
                e.preventDefault();
                save.mutate({ notes: notes ?? undefined, labels: labels ?? undefined });
              }}>
                <textarea aria-label="Lead notes" className={`${input} w-full`} rows={4} maxLength={4000} value={notes ?? lead.notes ?? ''} disabled={save.isPending} onChange={e => setNotes(e.target.value)} />
                <label className="my-2 grid gap-1 text-xs font-semibold">Labels
                  <input className={input} placeholder="Separate labels with commas" maxLength={255}
                    value={labels ?? lead.labels ?? ''} disabled={save.isPending} onChange={e => setLabels(e.target.value)} />
                </label>
                <button className={button} disabled={(notes === null && labels === null) || save.isPending}>Save notes and labels</button>
              </form>
            ) : <>
              <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{lead.notes || 'No notes yet.'}</p>
              {lead.labels && <p className="mt-2 break-words text-sm text-slate-600">{lead.labels}</p>}
            </>}
          </section>
          <section className={`${mobileSection === 'activity' ? '' : 'hidden lg:block'} rounded-xl border border-slate-200 bg-white p-4 sm:p-5`}>
            <h3 className="mb-4 text-sm font-semibold text-slate-900">Activity</h3>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Stage changes</h4>
            {history.isPending && <p className="text-sm text-slate-500">Loading activity…</p>}
            {history.isError && <p className="text-sm text-red-700">Activity could not be loaded.</p>}
            {history.data?.length === 0 && <p className="text-sm text-slate-500">No stage changes yet.</p>}
            <ol className="space-y-2 text-sm text-slate-700 lg:max-h-52 lg:overflow-y-auto">
              {history.data?.map((change, index) => <li key={`${change.at}-${index}`}>{change.from && `${stageLabel[change.from]} → `}{stageLabel[change.to]}<br /><time className="text-xs text-slate-500" dateTime={change.at}>{new Date(change.at).toLocaleString()}</time></li>)}
            </ol>
            {canEdit && <form className="mt-3 grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3" onSubmit={event => { event.preventDefault(); addAttempt.mutate(); }}>
              <p className="text-xs font-semibold text-slate-700">Log a contact attempt</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select aria-label="Contact method" className={input} value={attemptMethod} disabled={addAttempt.isPending} onChange={event => setAttemptMethod(event.target.value as ContactAttemptMethod)}>
                  {Object.entries(contactMethodLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <select aria-label="Contact outcome" className={input} value={attemptOutcome} disabled={addAttempt.isPending} onChange={event => setAttemptOutcome(event.target.value as ContactAttemptOutcome)}>
                  {Object.entries(contactOutcomeLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <textarea aria-label="Contact attempt note" className={input} rows={2} maxLength={1000} placeholder="Optional note"
                value={attemptNote} disabled={addAttempt.isPending} onChange={event => setAttemptNote(event.target.value)} />
              <button className={`${button} justify-self-start`} disabled={addAttempt.isPending}>{addAttempt.isPending ? 'Saving…' : 'Log attempt'}</button>
            </form>}
            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Contact history</h4>
            {attempts.isPending && <p className="text-sm text-slate-500">Loading contact history…</p>}
            {attempts.isError && <p className="text-sm text-red-700">Contact history could not be loaded.</p>}
            {attempts.data?.length === 0 && <p className="text-sm text-slate-500">No contact attempts logged yet.</p>}
            <ol className="space-y-3 text-sm text-slate-700 lg:max-h-48 lg:overflow-y-auto">
              {attempts.data?.map(attempt => <li key={attempt.id} className="border-l-2 border-slate-200 pl-3">
                <p className="font-medium">{contactMethodLabel[attempt.method]} · {contactOutcomeLabel[attempt.outcome]}</p>
                {attempt.note && <p className="whitespace-pre-wrap text-slate-600">{attempt.note}</p>}
                <p className="text-xs text-slate-500">{new Date(attempt.attemptedAt).toLocaleString()} · {attempt.createdByName}</p>
              </li>)}
            </ol>
          </section>
          </div>
        </div>
        </>
      )}
      {(stage.isError || save.isError || addAttempt.isError || saveFollowUp.isError || completeFollowUp.isError) && <p role="alert" className="mt-3 text-sm text-red-700">The change could not be saved. Try again.</p>}
      </div>
    </section>
    </div>
  );
}

type SheetHealth = 'NOT_CONNECTED' | 'CREDENTIALS_MISSING' | 'AUTOMATIC_SYNC_PAUSED' | 'WAITING_FOR_FIRST_SYNC' | 'HEALTHY' | 'STALE' | 'ERROR';

type SheetStatus = {
  credentialsConfigured: boolean;
  automaticSync: boolean;
  health?: SheetHealth;
  connection: {
    spreadsheetId: string;
    tabName: string;
    nextRow: number;
    skippedRows: number;
    lastAttempt?: string | null;
    lastSuccess: string | null;
    lastImported?: number;
    totalImported?: number;
    lastDuplicates?: number;
    totalDuplicates?: number;
    lastSkipped?: number;
    lastError: string | null;
    mappedFields?: string[];
    preservedFields?: string[];
  } | null;
};

const sheetHealthStyle: Record<SheetHealth, { label: string; classes: string }> = {
  NOT_CONNECTED: { label: 'Not connected', classes: 'bg-slate-100 text-slate-700' },
  CREDENTIALS_MISSING: { label: 'Google access needs setup', classes: 'bg-amber-100 text-amber-900' },
  AUTOMATIC_SYNC_PAUSED: { label: 'Automatic sync paused', classes: 'bg-amber-100 text-amber-900' },
  WAITING_FOR_FIRST_SYNC: { label: 'Waiting for first sync', classes: 'bg-sky-100 text-sky-900' },
  HEALTHY: { label: 'Connected · syncing', classes: 'bg-emerald-100 text-emerald-800' },
  STALE: { label: 'Sync appears stale', classes: 'bg-amber-100 text-amber-900' },
  ERROR: { label: 'Needs attention', classes: 'bg-rose-100 text-rose-800' },
};

export function LeadSheetSettings({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const key = ['lead-sheet', workspaceId];
  const url = `/workspaces/${workspaceId}/lead-sheet`;
  const status = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => (await api.get<SheetStatus>(url, { signal })).data,
    refetchInterval: 30000,
  });
  const [spreadsheet, setSpreadsheet] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const change = useMutation({
    meta: { silent: true },
    mutationFn: async (action: 'save' | 'sync' | 'disconnect'): Promise<SheetStatus | null> => {
      if (action === 'save') return (await api.put<SheetStatus>(url, { spreadsheetId: id.trim(), tabName })).data;
      if (action === 'sync') return (await api.post<SheetStatus>(`${url}/sync`)).data;
      await api.delete(url);
      return null;
    },
    onSuccess: async (result, action) => {
      if (result) queryClient.setQueryData(key, result);
      await Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] })]);
      setSpreadsheet(null);
      setTab(null);
      if (action === 'save') showToast('success', 'Google Sheets connection saved.');
      else if (action === 'disconnect') showToast('success', 'Google Sheets disconnected.');
      else if (result?.health === 'ERROR') showToast('error', result.connection?.lastError ?? 'The Sheet sync failed. Review the connection status.');
      else showToast('success', `Sync check complete: ${result?.connection?.lastImported ?? 0} new leads imported.`);
    },
  });
  const connection = status.data?.connection;
  const healthDisplay = status.data
    ? status.data.health ? sheetHealthStyle[status.data.health] : { label: 'Update the backend for sync health details', classes: 'bg-slate-100 text-slate-700' }
    : null;
  const id = spreadsheet ?? connection?.spreadsheetId ?? '';
  const tabName = tab ?? connection?.tabName ?? '';
  function save(e: FormEvent) {
    e.preventDefault();
    change.mutate('save');
  }
  return (
    <details className="mb-5 rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold text-slate-900">Meta Instant Form · Google Sheets</summary>
      {status.isError && <p role="alert" className="mt-3 text-sm text-red-700">Could not load the Sheet connection.</p>}
      {status.isPending && <p className="mt-3 text-sm text-slate-600">Loading settings…</p>}
      {status.data && <>
        <div className="my-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${healthDisplay?.classes}`}>{healthDisplay?.label}</span>
              <span className="text-xs text-slate-500">{connection ? `${connection.tabName} · ${connection.spreadsheetId}` : 'Connect the Meta leads sheet for this workspace.'}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
          {status.data.credentialsConfigured
            ? status.data.automaticSync ? 'Automatic sync is enabled.' : 'Automatic sync is paused on this server.'
            : 'Set GOOGLE_SHEETS_CREDENTIALS_FILE on the server and share the private Sheet with that service account.'}
            {' '}Keep the source tab append-only. The first sync starts at row 2.
            </p>
          </div>
          {connection && <button type="button" className={button}
            disabled={change.isPending || !status.data.credentialsConfigured}
            onClick={() => change.mutate('sync')}>
            {change.isPending && change.variables === 'sync' ? 'Syncing…' : connection.lastError ? 'Retry sync' : 'Sync now'}
          </button>}
          {connection && <dl className="grid w-full grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div><dt className="text-xs text-slate-500">Last attempt</dt><dd className="mt-1 font-medium text-slate-800">{connection.lastAttempt ? new Date(connection.lastAttempt).toLocaleString() : 'Not yet'}</dd></div>
            <div><dt className="text-xs text-slate-500">Last successful check</dt><dd className="mt-1 font-medium text-slate-800">{connection.lastSuccess ? new Date(connection.lastSuccess).toLocaleString() : 'Not yet'}</dd></div>
            <div><dt className="text-xs text-slate-500">Imported last sync</dt><dd className="mt-1 font-medium text-slate-800">{connection.lastImported ?? 0}</dd></div>
            <div><dt className="text-xs text-slate-500">Imported total</dt><dd className="mt-1 font-medium text-slate-800">{connection.totalImported ?? 0} <span className="text-xs font-normal text-slate-500">since tracking began</span></dd></div>
            <div><dt className="text-xs text-slate-500">Duplicates skipped</dt><dd className="mt-1 font-medium text-slate-800">{connection.lastDuplicates ?? 0} last sync · {connection.totalDuplicates ?? 0} total</dd></div>
            <div><dt className="text-xs text-slate-500">Invalid rows skipped</dt><dd className="mt-1 font-medium text-slate-800">{connection.lastSkipped ?? 0} last sync · {connection.skippedRows} total</dd></div>
          </dl>}
          {connection?.lastError && <p role="alert" className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-rose-800">{connection.lastError}</p>}
          {connection?.lastSuccess && <div className="w-full border-t border-slate-200 pt-3 text-xs text-slate-600">
            <p><span className="font-semibold text-slate-700">Recognized fields:</span> {connection.mappedFields?.length ? connection.mappedFields.join(', ') : 'None recorded yet'}</p>
            <p className="mt-1"><span className="font-semibold text-slate-700">Preserved source columns:</span> {connection.preservedFields?.length ? connection.preservedFields.join(', ') : 'None'}</p>
          </div>}
        </div>
        <form onSubmit={save} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Spreadsheet ID<input required minLength={10} maxLength={128} className={input} value={id} onChange={e => setSpreadsheet(e.target.value)} /></label>
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Tab name<input required maxLength={100} className={input} value={tabName} onChange={e => setTab(e.target.value)} /></label>
          <button className={button} disabled={change.isPending}>Save connection</button>
          {connection && <>
            <button type="button" className={button} disabled={change.isPending} onClick={() => change.mutate('disconnect')}>Disconnect</button>
          </>}
        </form>
        {connection && <p className="mt-2 text-xs text-slate-500">Sheet cursor: row {connection.nextRow}. Change the spreadsheet or tab to restart from row 2.</p>}
      </>}
      {change.isError && <p role="alert" className="mt-2 text-sm text-red-700">The Sheet connection could not be updated.</p>}
    </details>
  );
}
