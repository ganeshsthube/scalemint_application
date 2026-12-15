import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import type { LeadAnalytics, StageCount, TrendPoint, QualityCount, StageVelocity, LostReasonCount, Granularity } from '../types/leadAnalytics';
import type { Campaign } from '../types/campaign';
import type { Workspace } from '../types/workspace';
import { formatMoney, type Currency } from '../lib/currency';

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

interface RangePreset {
  key: string;
  label: string;
  granularity: Granularity;
  range: () => { startDate: string; endDate: string };
}

const PRESETS: RangePreset[] = [
  { key: 'last7', label: 'Last 7 days', granularity: 'DAY', range: () => ({ startDate: fmtDate(daysAgo(6)), endDate: fmtDate(new Date()) }) },
  { key: 'last30', label: 'Last 30 days', granularity: 'DAY', range: () => ({ startDate: fmtDate(daysAgo(29)), endDate: fmtDate(new Date()) }) },
  { key: 'last90', label: 'Last 90 days', granularity: 'WEEK', range: () => ({ startDate: fmtDate(daysAgo(89)), endDate: fmtDate(new Date()) }) },
  {
    key: 'thisMonth',
    label: 'This month',
    granularity: 'WEEK',
    range: () => {
      const now = new Date();
      return { startDate: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)), endDate: fmtDate(now) };
    },
  },
  {
    key: 'lastMonth',
    label: 'Last month',
    granularity: 'WEEK',
    range: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { startDate: fmtDate(start), endDate: fmtDate(end) };
    },
  },
];

const GRANULARITY_OPTIONS: { value: Granularity; label: string }[] = [
  { value: 'DAY', label: 'Daily' },
  { value: 'WEEK', label: 'Weekly' },
  { value: 'MONTH', label: 'Monthly' },
];

async function fetchAnalytics(workspaceId: string, startDate: string, endDate: string, granularity: Granularity): Promise<LeadAnalytics> {
  const response = await api.get(`/workspaces/${workspaceId}/lead-analytics`, {
    params: { startDate, endDate, granularity },
  });
  return response.data;
}

async function fetchCampaigns(workspaceId: string): Promise<Campaign[]> {
  return getAll(`/workspaces/${workspaceId}/campaigns`);
}

async function fetchWorkspace(workspaceId: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${workspaceId}`);
  return response.data;
}

function stageLabel(stage: string): string {
  return stage.replace('_', ' ');
}

function periodLabel(dateStr: string, granularity: Granularity): string {
  const d = new Date(dateStr);
  if (granularity === 'MONTH') return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

function granularityNoun(granularity: Granularity): string {
  return granularity === 'DAY' ? 'Day' : granularity === 'WEEK' ? 'Week' : 'Month';
}

function formatHours(hours: number): string {
  if (hours < 24) return `${hours}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

// Ordinal blue ramp for the forward-progress stages; status colors for the two terminal
// outcomes, since WON/LOST are a different kind of signal (success/failure) than "how far
// along the funnel" - see dataviz skill: ordinal ramp for ordered stages, status reserved
// for state, never reused as a plain series color.
const FUNNEL_COLORS: Record<string, string> = {
  NEW: '#86b6ef',
  CONTACTED: '#6da7ec',
  QUALIFIED: '#5598e7',
  APPOINTMENT: '#3987e5',
  QUOTE_SENT: '#2a78d6',
  WON: '#0ca30c',
  LOST: '#d03b3b',
};

const QUALITY_COLORS: Record<string, string> = {
  HIGH: '#0ca30c',
  NEEDS_REVIEW: '#fab219',
  LOW: '#ec835a',
  DUPLICATE: '#d03b3b',
  INVALID_PHONE: '#d03b3b',
};

function FunnelChart({ funnel }: { funnel: StageCount[] }) {
  const maxCount = Math.max(1, ...funnel.map((f) => f.count));
  const barHeight = 28;
  const gap = 10;
  const labelWidth = 110;
  const chartWidth = 480;
  const height = funnel.length * (barHeight + gap);

  return (
    <svg viewBox={`0 0 ${labelWidth + chartWidth + 50} ${height}`} className="w-full" style={{ maxHeight: 280 }}>
      {funnel.map((f, i) => {
        const y = i * (barHeight + gap);
        const w = (f.count / maxCount) * chartWidth;
        return (
          <g key={f.stage}>
            <text x={labelWidth - 8} y={y + barHeight / 2 + 4} textAnchor="end" fontSize="11" fill="#52514e">
              {stageLabel(f.stage)}
            </text>
            <rect x={labelWidth} y={y} width={Math.max(w, 2)} height={barHeight} rx={4} fill={FUNNEL_COLORS[f.stage] || '#898781'}>
              <title>{`${stageLabel(f.stage)}: ${f.count}`}</title>
            </rect>
            <text x={labelWidth + w + 8} y={y + barHeight / 2 + 4} fontSize="11" fill="#0b0b0b" fontWeight={600}>
              {f.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function QualityChart({ breakdown }: { breakdown: QualityCount[] }) {
  const maxCount = Math.max(1, ...breakdown.map((q) => q.count));
  const barHeight = 24;
  const gap = 10;
  const labelWidth = 110;
  const chartWidth = 480;
  const height = breakdown.length * (barHeight + gap);

  return (
    <svg viewBox={`0 0 ${labelWidth + chartWidth + 50} ${height}`} className="w-full" style={{ maxHeight: 240 }}>
      {breakdown.map((q, i) => {
        const y = i * (barHeight + gap);
        const w = (q.count / maxCount) * chartWidth;
        return (
          <g key={q.qualityFlag}>
            <text x={labelWidth - 8} y={y + barHeight / 2 + 4} textAnchor="end" fontSize="11" fill="#52514e">
              {stageLabel(q.qualityFlag)}
            </text>
            <rect x={labelWidth} y={y} width={Math.max(w, 2)} height={barHeight} rx={4} fill={QUALITY_COLORS[q.qualityFlag] || '#898781'}>
              <title>{`${stageLabel(q.qualityFlag)}: ${q.count}`}</title>
            </rect>
            <text x={labelWidth + w + 8} y={y + barHeight / 2 + 4} fontSize="11" fill="#0b0b0b" fontWeight={600}>
              {q.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// Fixed categorical order (dataviz skill rule: assign hues in order, never cycle) - these are
// genuinely distinct reasons, not a severity scale, so each gets its own hue rather than one color.
const LOST_REASON_COLORS: Record<string, string> = {
  PRICE: '#2a78d6',
  ALREADY_INSURED: '#1baf7a',
  UNRESPONSIVE: '#eda100',
  BAD_TIMING: '#008300',
  NOT_INTERESTED: '#4a3aa7',
  DUPLICATE_OR_INVALID: '#e34948',
  OTHER: '#e87ba4',
  UNSPECIFIED: '#898781',
};

function LostReasonChart({ breakdown }: { breakdown: LostReasonCount[] }) {
  const nonZero = breakdown.filter((r) => r.count > 0);
  const maxCount = Math.max(1, ...nonZero.map((r) => r.count));
  const barHeight = 24;
  const gap = 10;
  const labelWidth = 130;
  const chartWidth = 460;
  const height = nonZero.length * (barHeight + gap);

  return (
    <svg viewBox={`0 0 ${labelWidth + chartWidth + 50} ${height}`} className="w-full" style={{ maxHeight: 240 }}>
      {nonZero.map((r, i) => {
        const y = i * (barHeight + gap);
        const w = (r.count / maxCount) * chartWidth;
        return (
          <g key={r.lostReason}>
            <text x={labelWidth - 8} y={y + barHeight / 2 + 4} textAnchor="end" fontSize="11" fill="#52514e">
              {stageLabel(r.lostReason)}
            </text>
            <rect x={labelWidth} y={y} width={Math.max(w, 2)} height={barHeight} rx={4} fill={LOST_REASON_COLORS[r.lostReason] || '#898781'}>
              <title>{`${stageLabel(r.lostReason)}: ${r.count}`}</title>
            </rect>
            <text x={labelWidth + w + 8} y={y + barHeight / 2 + 4} fontSize="11" fill="#0b0b0b" fontWeight={600}>
              {r.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function StageVelocityChart({ velocity }: { velocity: StageVelocity[] }) {
  const maxHours = Math.max(1, ...velocity.map((v) => v.avgHours ?? 0));
  const barHeight = 28;
  const gap = 14;
  const labelWidth = 110;
  const chartWidth = 420;
  const height = velocity.length * (barHeight + gap);

  return (
    <svg viewBox={`0 0 ${labelWidth + chartWidth + 90} ${height}`} className="w-full" style={{ maxHeight: 280 }}>
      {velocity.map((v, i) => {
        const y = i * (barHeight + gap);
        const hasData = v.avgHours != null;
        const w = hasData ? (v.avgHours! / maxHours) * chartWidth : 0;
        return (
          <g key={v.stage}>
            <text x={labelWidth - 8} y={y + barHeight / 2 + 4} textAnchor="end" fontSize="11" fill="#52514e">
              {stageLabel(v.stage)}
            </text>
            <rect x={labelWidth} y={y} width={Math.max(w, 2)} height={barHeight} rx={4} fill={FUNNEL_COLORS[v.stage] || '#898781'}>
              <title>
                {hasData
                  ? `${stageLabel(v.stage)}: avg ${formatHours(v.avgHours!)}, median ${formatHours(v.medianHours!)} (${v.completedSampleSize} leads)`
                  : `${stageLabel(v.stage)}: no leads have completed this stage yet`}
              </title>
            </rect>
            <text x={labelWidth + w + 8} y={y + barHeight / 2 + 4} fontSize="11" fill="#0b0b0b" fontWeight={600}>
              {hasData ? formatHours(v.avgHours!) : '—'}
            </text>
            {v.currentlyStuckCount > 0 && (
              <text x={labelWidth + w + 8} y={y + barHeight / 2 + 16} fontSize="9" fill="#d03b3b">
                {v.currentlyStuckCount} stuck{v.oldestStuckHours != null ? ` (oldest ${formatHours(v.oldestStuckHours)})` : ''}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function TrendLeadsChart({ trend, granularity }: { trend: TrendPoint[]; granularity: Granularity }) {
  const maxCount = Math.max(1, ...trend.map((t) => t.leadCount));
  const width = 560;
  const height = 160;
  const barGap = 6;
  const barWidth = (width - barGap * (trend.length - 1)) / Math.max(1, trend.length);

  return (
    <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full" style={{ maxHeight: 200 }}>
      {trend.map((t, i) => {
        const x = i * (barWidth + barGap);
        const barH = (t.leadCount / maxCount) * (height - 10);
        const y = height - barH;
        return (
          <g key={t.periodStart}>
            <rect x={x} y={y} width={barWidth} height={Math.max(barH, 1)} rx={3} fill="#2a78d6">
              <title>{`${periodLabel(t.periodStart, granularity)}: ${t.leadCount} leads`}</title>
            </rect>
            <text x={x + barWidth / 2} y={height + 16} textAnchor="middle" fontSize="9" fill="#898781">
              {periodLabel(t.periodStart, granularity)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function TrendCostChart({ trend, granularity, currency }: { trend: TrendPoint[]; granularity: Granularity; currency: Currency }) {
  const values = trend.map((t) => t.costPerLead ?? 0);
  const maxValue = Math.max(1, ...values);
  const width = 560;
  const height = 160;
  const stepX = width / Math.max(1, trend.length - 1);

  const points = trend.map((t, i) => {
    const x = i * stepX;
    const y = t.costPerLead == null ? null : height - (t.costPerLead / maxValue) * (height - 20);
    return { x, y, t };
  });

  const linePoints = points.filter((p) => p.y != null).map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full" style={{ maxHeight: 200 }}>
      {linePoints && <polyline points={linePoints} fill="none" stroke="#1baf7a" strokeWidth={2} />}
      {points.map((p, i) =>
        p.y != null ? (
          <circle key={i} cx={p.x} cy={p.y} r={4} fill="#1baf7a">
            <title>{`${periodLabel(p.t.periodStart, granularity)}: ${formatMoney(p.t.costPerLead, currency)}/lead`}</title>
          </circle>
        ) : null
      )}
      {points.map((p, i) => (
        <text key={i} x={p.x} y={height + 16} textAnchor="middle" fontSize="9" fill="#898781">
          {periodLabel(p.t.periodStart, granularity)}
        </text>
      ))}
    </svg>
  );
}

function PeriodControls({
  activePreset,
  startDate,
  endDate,
  granularity,
  onPreset,
  onCustomRange,
  onGranularity,
}: {
  activePreset: string | null;
  startDate: string;
  endDate: string;
  granularity: Granularity;
  onPreset: (preset: RangePreset) => void;
  onCustomRange: (startDate: string, endDate: string) => void;
  onGranularity: (g: Granularity) => void;
}) {
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const isCustom = activePreset === null;

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.key}
            onClick={() => onPreset(preset)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              activePreset === preset.key
                ? 'border-gray-900 bg-gray-900 text-white'
                : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {preset.label}
          </button>
        ))}
        <div className={`flex items-center gap-1.5 rounded-md border px-2 py-1 ${isCustom ? 'border-gray-900' : 'border-gray-300'}`}>
          <input
            type="date"
            value={draftStart}
            onChange={(e) => setDraftStart(e.target.value)}
            className="text-xs text-gray-700 outline-none"
          />
          <span className="text-xs text-gray-400">to</span>
          <input
            type="date"
            value={draftEnd}
            onChange={(e) => setDraftEnd(e.target.value)}
            className="text-xs text-gray-700 outline-none"
          />
          <button
            onClick={() => onCustomRange(draftStart, draftEnd)}
            className="ml-1 rounded bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-200"
          >
            Apply
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-md border border-gray-200 p-1">
        {GRANULARITY_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onGranularity(opt.value)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              granularity === opt.value ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceLeadAnalyticsPage() {
  const { id } = useParams<{ id: string }>();

  const defaultPreset = PRESETS[1]; // Last 30 days
  const defaultRange = defaultPreset.range();
  const [activePreset, setActivePreset] = useState<string | null>(defaultPreset.key);
  const [startDate, setStartDate] = useState(defaultRange.startDate);
  const [endDate, setEndDate] = useState(defaultRange.endDate);
  const [granularity, setGranularity] = useState<Granularity>(defaultPreset.granularity);

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });
  const currency = workspace?.currency ?? 'USD';

  const { data: analytics, isLoading, isError } = useQuery({
    queryKey: ['lead-analytics', id, startDate, endDate, granularity],
    queryFn: () => fetchAnalytics(id!, startDate, endDate, granularity),
    enabled: !!id,
    retry: false,
  });

  // Campaign spend/revenue is financial data, kept admin-only (see CampaignController) - a
  // client or media buyer viewing this page simply won't see this section; retry:false avoids
  // three pointless retries on the expected 403 for them.
  const { data: campaigns } = useQuery({
    queryKey: ['campaigns', id],
    queryFn: () => fetchCampaigns(id!),
    enabled: !!id,
    retry: false,
  });

  function handlePreset(preset: RangePreset) {
    const range = preset.range();
    setActivePreset(preset.key);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setGranularity(preset.granularity);
  }

  function handleCustomRange(newStart: string, newEnd: string) {
    if (!newStart || !newEnd || newStart > newEnd) return;
    setActivePreset(null);
    setStartDate(newStart);
    setEndDate(newEnd);
  }

  return (
    <div>
      <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back to workspace
      </Link>

      <h1 className="mb-1 text-xl font-semibold text-gray-900">Lead Analytics</h1>
      <p className="mb-6 text-sm text-gray-500">
        Where leads come from, where they drop off, and how fast they get contacted.
      </p>

      <PeriodControls
        activePreset={activePreset}
        startDate={startDate}
        endDate={endDate}
        granularity={granularity}
        onPreset={handlePreset}
        onCustomRange={handleCustomRange}
        onGranularity={setGranularity}
      />

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}
      {isError && <p className="text-sm text-red-600">Couldn't load analytics.</p>}

      {analytics && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Stage Funnel</h2>
              <FunnelChart funnel={analytics.funnel} />
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Lead Quality</h2>
              <QualityChart breakdown={analytics.qualityBreakdown} />
            </div>
          </div>

          {analytics.lostReasonBreakdown.some((r) => r.count > 0) && (
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Lost Reasons</h2>
              <LostReasonChart breakdown={analytics.lostReasonBreakdown} />
            </div>
          )}

          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Speed to Lead</h2>
            {analytics.speedToLead.sampleSize === 0 ? (
              <p className="text-sm text-gray-500">No leads have been contacted yet in this period - nothing to measure.</p>
            ) : (
              <div className="flex flex-wrap gap-8">
                <div>
                  <p className="text-xs text-gray-500">Average time to first contact</p>
                  <p className="mt-1 text-2xl font-semibold text-gray-900">{analytics.speedToLead.avgHours}h</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Median time to first contact</p>
                  <p className="mt-1 text-2xl font-semibold text-gray-900">{analytics.speedToLead.medianHours}h</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Based on</p>
                  <p className="mt-1 text-2xl font-semibold text-gray-900">{analytics.speedToLead.sampleSize} leads</p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Time in Stage</h2>
            <p className="mb-3 text-xs text-gray-500">
              Average time leads spend in each stage before moving on. Red labels show leads currently stuck there.
            </p>
            <StageVelocityChart velocity={analytics.stageVelocity} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Leads per {granularityNoun(granularity)}
              </h2>
              <TrendLeadsChart trend={analytics.trend} granularity={granularity} />
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Cost per Lead per {granularityNoun(granularity)}
              </h2>
              <TrendCostChart trend={analytics.trend} granularity={granularity} currency={currency} />
            </div>
          </div>

          {campaigns && campaigns.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Campaign Performance (all-time)</h2>
                <Link to={`/workspaces/${id}/campaigns`} className="text-xs font-medium text-gray-500 hover:text-gray-900">
                  Manage campaigns →
                </Link>
              </div>
              <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Campaign</th>
                      <th className="px-4 py-3 font-medium">Source</th>
                      <th className="px-4 py-3 font-medium">Leads</th>
                      <th className="px-4 py-3 font-medium">Won</th>
                      <th className="px-4 py-3 font-medium">Spend</th>
                      <th className="px-4 py-3 font-medium">Cost/Lead</th>
                      <th className="px-4 py-3 font-medium">Cost/Close</th>
                      <th className="px-4 py-3 font-medium">Revenue</th>
                      <th className="px-4 py-3 font-medium">ROAS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...campaigns]
                      .sort((a, b) => (a.costPerLead ?? Infinity) - (b.costPerLead ?? Infinity))
                      .map((c) => (
                        <tr key={c.id} className="border-b border-gray-100 last:border-0">
                          <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                          <td className="px-4 py-3 text-gray-500">{c.source}</td>
                          <td className="px-4 py-3 text-gray-900">{c.leadCount}</td>
                          <td className="px-4 py-3 text-gray-900">{c.wonCount}</td>
                          <td className="px-4 py-3 text-gray-900">{formatMoney(c.totalSpend, currency)}</td>
                          <td className="px-4 py-3 text-gray-900">{formatMoney(c.costPerLead, currency)}</td>
                          <td className="px-4 py-3 text-gray-900">{formatMoney(c.costPerClose, currency)}</td>
                          <td className="px-4 py-3 text-gray-900">{formatMoney(c.totalRevenue, currency)}</td>
                          <td className="px-4 py-3 text-gray-900">{c.roas != null ? `${c.roas}x` : '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
