import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../lib/currency';
import type { Workspace } from '../types/workspace';
import type { Lead } from '../types/lead';
import type { LeadAnalytics } from '../types/leadAnalytics';

interface LeadPage {
  items: Lead[];
  total: number;
}

function dateInZone(timeZone: string, date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function rangeForMonth(timeZone: string): { startDate: string; endDate: string } {
  const endDate = dateInZone(timeZone);
  const start = new Date(`${endDate}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  return { startDate: start.toISOString().slice(0, 10), endDate };
}

function receivedLabel(lead: Lead, timeZone: string): string {
  if (lead.sourceSubmittedAt) {
    return new Intl.DateTimeFormat(undefined, { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(lead.sourceSubmittedAt));
  }
  // createdAt is a legacy local timestamp without an offset; don't invent a cross-zone time.
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(lead.createdAt));
}

export function ClientDashboardPage() {
  const { user } = useAuth();
  const workspaceId = user?.workspaceId;
  const { data: workspace, isError: workspaceError } = useQuery({
    queryKey: ['client-dashboard-workspace', workspaceId],
    queryFn: async () => (await api.get<Workspace>(`/workspaces/${workspaceId}`)).data,
    enabled: !!workspaceId,
  });
  const timeZone = workspace?.timeZone || 'UTC';
  const range = useMemo(() => rangeForMonth(timeZone), [timeZone]);
  const { data: analytics, isLoading: analyticsLoading, isError: analyticsError } = useQuery({
    queryKey: ['client-dashboard-analytics', workspaceId, range],
    queryFn: async () => (await api.get<LeadAnalytics>(`/workspaces/${workspaceId}/lead-analytics`, { params: { ...range, granularity: 'WEEK' } })).data,
    enabled: !!workspaceId && user?.role === 'CLIENT',
  });
  const { data: newLeads, isLoading: leadsLoading, isError: leadsError } = useQuery({
    queryKey: ['client-dashboard-new-leads', workspaceId],
    queryFn: async () => (await api.get<LeadPage>(`/workspaces/${workspaceId}/leads`, {
      params: { page: 0, size: 5, sort: 'createdAt,desc', 'filter.stage': 'NEW' },
    })).data,
    enabled: !!workspaceId && user?.role === 'CLIENT',
  });

  const spend = analytics?.trend.reduce((sum, point) => sum + point.spend, 0) ?? 0;
  const leadsInPeriod = analytics?.trend.reduce((sum, point) => sum + point.leadCount, 0) ?? 0;
  const wonInPeriod = analytics?.funnel.find(item => item.stage === 'WON')?.count ?? 0;
  const currency = workspace?.currency ?? 'USD';

  if (!workspaceId || user?.role !== 'CLIENT') {
    return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">This dashboard is available to client accounts.</div>;
  }

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-teal-800">Client overview</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{workspace?.businessName || 'Your workspace'}</h1>
        <p className="mt-1 text-sm text-slate-600">A quick view of recorded ad spend and leads needing attention.</p>
      </div>
      <Link to={`/workspaces/${workspaceId}`} className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Workspace setup</Link>
    </header>

    {workspaceError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Workspace details couldn’t load. Refresh this page and try again.</p>}

    <section aria-label="Last 30 days" className="grid gap-3 sm:grid-cols-3">
      <article className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ad spend recorded · 30 days</p>
        <p className="mt-2 text-2xl font-semibold text-slate-950">{analyticsLoading ? 'Loading…' : spend > 0 ? formatMoney(spend, currency) : 'Not recorded'}</p>
        <p className="mt-1 text-xs text-slate-500">Entered campaign spend; Meta isn’t connected for automatic reporting yet.</p>
      </article>
      <article className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Leads received · 30 days</p>
        <p className="mt-2 text-2xl font-semibold text-slate-950">{analyticsLoading ? 'Loading…' : leadsInPeriod}</p>
        <p className="mt-1 text-xs text-slate-500">Includes leads from connected intake sources.</p>
      </article>
      <article className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Marked won · 30 days</p>
        <p className="mt-2 text-2xl font-semibold text-slate-950">{analyticsLoading ? 'Loading…' : wonInPeriod}</p>
        <p className="mt-1 text-xs text-slate-500">Based on the current stage of leads received in this period.</p>
      </article>
    </section>

    {analyticsError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Performance numbers couldn’t load. Your leads are still available below.</p>}

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
        <div>
          <h2 className="font-semibold text-slate-950">New leads to review</h2>
          <p className="mt-1 text-sm text-slate-600">{newLeads?.total ?? 0} currently marked New</p>
        </div>
        <Link to={`/workspaces/${workspaceId}/leads`} className="text-sm font-semibold text-teal-800 hover:underline">Open lead inbox →</Link>
      </div>
      {leadsLoading ? <p role="status" className="p-5 text-sm text-slate-500">Loading leads…</p>
        : leadsError ? <p role="alert" className="p-5 text-sm text-rose-700">New leads couldn’t load. Open the lead inbox to retry.</p>
        : !newLeads?.items.length ? <div className="p-5">
          <p className="text-sm font-medium text-slate-800">You’re caught up.</p>
          <p className="mt-1 text-sm text-slate-600">New inquiries will appear here when they arrive.</p>
        </div>
        : <ul className="divide-y divide-slate-100">
          {newLeads.items.map(lead => <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900">{lead.name}</p>
              <p className="mt-1 text-xs text-slate-500">{lead.sourceLabel}{lead.campaignName ? ` · ${lead.campaignName}` : ''} · {receivedLabel(lead, timeZone)}</p>
            </div>
            <div className="flex items-center gap-3">
              {lead.phone && <a href={`tel:${lead.phone}`} aria-label={`Call ${lead.name}`} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Call</a>}
              <Link to={`/workspaces/${workspaceId}/leads?lead=${encodeURIComponent(lead.id)}`} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">Review</Link>
            </div>
          </li>)}
        </ul>}
    </section>
  </div>;
}
