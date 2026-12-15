import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type CollectionPage } from '../lib/api';
import { LEAD_STAGES, type Lead, type LeadStage } from '../types/lead';

export const stageLabel: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified',
  APPOINTMENT: 'Appointment', QUOTE_SENT: 'Quote sent', WON: 'Won', LOST: 'Lost',
};

export const sourceLabel: Record<Lead['source'], string> = {
  META: 'Meta', WEBSITE: 'Website', GOOGLE: 'Google',
};

const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const input = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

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
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">{sourceLabel[lead.source]}</span>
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

export function LeadDetail({ workspaceId, leadId, canEdit, canChangeStage, close }: {
  workspaceId: string; leadId: string; canEdit: boolean; canChangeStage: boolean; close: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const path = `/workspaces/${workspaceId}/leads/${leadId}`;
  const [notes, setNotes] = useState<string | null>(null);
  const [labels, setLabels] = useState<string | null>(null);
  const [nextAction, setNextAction] = useState<string | null>(null);
  const [followUpAt, setFollowUpAt] = useState<string | null>(null);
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
  const stage = useMutation({
    mutationFn: (value: LeadStage) => api.patch(`/leads/${leadId}/stage`, { stage: value }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] }),
  });
  const save = useMutation({
    mutationFn: (value: { notes?: string; labels?: string; ownerId?: string; clearOwner?: boolean; nextAction?: string; followUpAt?: string; clearFollowUpAt?: boolean }) =>
      api.patch(`/leads/${leadId}`, value),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] });
      setNotes(null);
      setLabels(null);
      setNextAction(null);
      setFollowUpAt(null);
    },
  });
  const lead = detail.data;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="lead-detail-title" tabIndex={-1} className="max-h-full w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl outline-none sm:p-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">Lead details</p>
          <h2 id="lead-detail-title" className="mt-1 break-all text-xl font-semibold text-slate-900">{lead?.name ?? 'Lead'}</h2>
        </div>
        <button className={button} onClick={close}>Close</button>
      </header>
      {detail.isPending && <p className="mt-3 text-sm text-slate-600">Loading lead…</p>}
      {detail.isError && <p role="alert" className="mt-3 text-sm text-red-700">This lead could not be opened.</p>}
      {lead && (
        <div className="mt-4 grid gap-5 lg:grid-cols-3">
          <dl className="space-y-2 text-sm text-slate-700">
            <div><dt className="font-semibold">Source</dt><dd>{sourceLabel[lead.source]}{lead.campaignName && ` · ${lead.campaignName}`}</dd></div>
            <div><dt className="font-semibold">Received</dt><dd>{new Date(lead.sourceSubmittedAt ?? lead.createdAt).toLocaleString()}</dd></div>
            <div><dt className="font-semibold">Contact</dt><dd className="break-all">{lead.email || 'No email'}<br />{lead.phone || 'No phone'}</dd></div>
            <div>
              <dt className="font-semibold">Owner</dt>
              <dd>{canEdit && owners.data ? (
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
              <dt className="font-semibold">Stage</dt>
              <dd>{canChangeStage ? (
                <select aria-label="Lead stage" className={input} value={lead.stage} disabled={stage.isPending} onChange={e => stage.mutate(e.target.value as LeadStage)}>
                  {LEAD_STAGES.map(value => <option key={value} value={value}>{stageLabel[value]}</option>)}
                </select>
              ) : stageLabel[lead.stage]}</dd>
            </div>
            <div className="pt-2">
              <dt className="font-semibold">Next action</dt>
              <dd className="mt-1">
                {canEdit ? <form className="grid gap-2" onSubmit={event => {
                  event.preventDefault();
                  save.mutate({
                    ...(nextAction !== null ? { nextAction } : {}),
                    ...(followUpAt === null ? {} : followUpAt
                      ? { followUpAt: new Date(followUpAt).toISOString() }
                      : { clearFollowUpAt: true }),
                  });
                }}>
                  <input aria-label="Next action" className={`${input} w-full`} maxLength={200} placeholder="e.g. Call to confirm coverage needs"
                    value={nextAction ?? lead.nextAction ?? ''} disabled={save.isPending} onChange={event => setNextAction(event.target.value)} />
                  <label className="grid gap-1 text-xs font-medium text-slate-600">Follow up (your local time)
                    <input aria-label="Follow-up date and time" type="datetime-local" className={`${input} w-full min-w-0`} value={followUpAt ?? localDateTimeValue(lead.followUpAt)} disabled={save.isPending} onChange={event => setFollowUpAt(event.target.value)} />
                  </label>
                  <button className={`${button} justify-self-start`} disabled={save.isPending || (nextAction === null && followUpAt === null)}>Save follow-up</button>
                </form> : <>
                  <span>{lead.nextAction || 'No next action set'}</span>
                  {lead.followUpAt && <time className="mt-1 block text-xs text-slate-500" dateTime={lead.followUpAt}>{new Date(lead.followUpAt).toLocaleString()}</time>}
                </>}
              </dd>
            </div>
          </dl>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Notes</h3>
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
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Stage activity</h3>
            {history.isPending && <p className="text-sm text-slate-500">Loading activity…</p>}
            {history.isError && <p className="text-sm text-red-700">Activity could not be loaded.</p>}
            {history.data?.length === 0 && <p className="text-sm text-slate-500">No stage changes yet.</p>}
            <ol className="max-h-52 space-y-2 overflow-y-auto text-sm text-slate-700">
              {history.data?.map((change, index) => <li key={`${change.at}-${index}`}>{change.from && `${stageLabel[change.from]} → `}{stageLabel[change.to]}<br /><time className="text-xs text-slate-500" dateTime={change.at}>{new Date(change.at).toLocaleString()}</time></li>)}
            </ol>
          </div>
        </div>
      )}
      {(stage.isError || save.isError) && <p role="alert" className="mt-3 text-sm text-red-700">The change could not be saved. Try again.</p>}
    </section>
    </div>
  );
}

type SheetStatus = {
  credentialsConfigured: boolean;
  automaticSync: boolean;
  connection: { spreadsheetId: string; tabName: string; nextRow: number; skippedRows: number; lastSuccess: string | null; lastError: string | null } | null;
};

export function LeadSheetSettings({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const key = ['lead-sheet', workspaceId];
  const url = `/workspaces/${workspaceId}/lead-sheet`;
  const status = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => (await api.get<SheetStatus>(url, { signal })).data,
    refetchInterval: 15000,
  });
  const [spreadsheet, setSpreadsheet] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: async (action: 'save' | 'sync' | 'disconnect') => {
      if (action === 'save') await api.put(url, { spreadsheetId: id.trim(), tabName: tabName });
      if (action === 'sync') await api.post(`${url}/sync`);
      if (action === 'disconnect') await api.delete(url);
    },
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['leads', workspaceId] })]);
      setSpreadsheet(null);
      setTab(null);
    },
  });
  const connection = status.data?.connection;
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
        <p className="my-3 text-sm text-slate-600">
          {status.data.credentialsConfigured
            ? status.data.automaticSync ? 'Automatic sync is enabled.' : 'Automatic sync is paused on this server.'
            : 'Set GOOGLE_SHEETS_CREDENTIALS_FILE on the server and share the private Sheet with that service account.'}
          {' '}Keep the source tab append-only. The first sync starts at row 2.
        </p>
        <form onSubmit={save} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Spreadsheet ID<input required minLength={10} maxLength={128} className={input} value={id} onChange={e => setSpreadsheet(e.target.value)} /></label>
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Tab name<input required maxLength={100} className={input} value={tabName} onChange={e => setTab(e.target.value)} /></label>
          <button className={button} disabled={change.isPending}>Save connection</button>
          {connection && <>
            <button type="button" className={button} disabled={change.isPending || !status.data.credentialsConfigured} onClick={() => change.mutate('sync')}>Sync now</button>
            <button type="button" className={button} disabled={change.isPending} onClick={() => change.mutate('disconnect')}>Disconnect</button>
          </>}
        </form>
        {connection && <p className="mt-3 text-xs text-slate-600">
          Next row {connection.nextRow} · {connection.skippedRows} skipped · {connection.lastSuccess ? `Last successful check ${new Date(connection.lastSuccess).toLocaleString()}` : 'Awaiting first successful check'}
        </p>}
        {connection?.lastError && <p role="alert" className="mt-2 text-sm text-red-700">{connection.lastError}</p>}
      </>}
      {change.isError && <p role="alert" className="mt-2 text-sm text-red-700">The Sheet connection could not be updated.</p>}
    </details>
  );
}
