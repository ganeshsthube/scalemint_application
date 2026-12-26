import { useState, type FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import type { Campaign, CampaignSpendEntry } from '../types/campaign';
import type { LeadSource } from '../types/lead';
import type { Workspace } from '../types/workspace';
import { formatMoney, CURRENCY_SYMBOLS, type Currency } from '../lib/currency';
import { fetchLeadSources } from '../lib/leadSources';

async function fetchCampaigns(workspaceId: string): Promise<Campaign[]> {
  return getAll(`/workspaces/${workspaceId}/campaigns`);
}

async function fetchWorkspace(workspaceId: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${workspaceId}`);
  return response.data;
}

async function createCampaign(workspaceId: string, name: string, source: LeadSource): Promise<Campaign> {
  const response = await api.post(`/workspaces/${workspaceId}/campaigns`, { name, source });
  return response.data;
}

async function addSpend(campaignId: string, amount: number, periodLabel: string): Promise<CampaignSpendEntry> {
  const response = await api.post(`/campaigns/${campaignId}/spend`, { amount, periodLabel: periodLabel || undefined });
  return response.data;
}

async function fetchSpendHistory(campaignId: string): Promise<CampaignSpendEntry[]> {
  return getAll(`/campaigns/${campaignId}/spend`);
}

function SpendHistory({ campaignId, currency }: { campaignId: string; currency: Currency }) {
  const { data: history } = useQuery({
    queryKey: ['campaign-spend', campaignId],
    queryFn: () => fetchSpendHistory(campaignId),
  });

  if (!history || history.length === 0) {
    return <p className="text-xs text-gray-500">No spend logged yet.</p>;
  }

  return (
    <ul className="space-y-1 text-xs text-gray-600">
      {history.map((entry) => (
        <li key={entry.id} className="flex justify-between">
          <span>{entry.periodLabel || new Date(entry.recordedAt).toLocaleDateString()}</span>
          <span className="font-medium text-gray-900">{formatMoney(entry.amount, currency)}</span>
        </li>
      ))}
    </ul>
  );
}

export function WorkspaceCampaignsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [source, setSource] = useState<LeadSource>('META');

  const [spendFormCampaignId, setSpendFormCampaignId] = useState<string | null>(null);
  const [spendAmount, setSpendAmount] = useState('');
  const [spendPeriod, setSpendPeriod] = useState('');

  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });
  const currency: Currency = workspace?.currency ?? 'USD';

  const { data: campaigns, isLoading, isError, refetch } = useQuery({
    queryKey: ['campaigns', id],
    queryFn: () => fetchCampaigns(id!),
    enabled: !!id,
  });

  const { data: leadSources = [] } = useQuery({
    queryKey: ['lead-source-options'],
    queryFn: fetchLeadSources,
    staleTime: 60_000,
  });

  const createMutation = useMutation({
    mutationFn: () => createCampaign(id!, name, source),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setName('');
      setFormOpen(false);
    },
  });

  const spendMutation = useMutation({
    mutationFn: () => addSpend(spendFormCampaignId!, Number(spendAmount), spendPeriod),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      queryClient.invalidateQueries({ queryKey: ['campaign-spend', spendFormCampaignId] });
      setSpendAmount('');
      setSpendPeriod('');
      setSpendFormCampaignId(null);
    },
  });

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) createMutation.mutate();
  }

  function handleSpendSubmit(e: FormEvent) {
    e.preventDefault();
    if (spendAmount) spendMutation.mutate();
  }

  return (
    <div>
      <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back to workspace
      </Link>

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Campaigns & Ad Spend</h1>
          <p className="mt-1 text-sm text-gray-500">
            Website leads with no campaign tag land in their own "Website - General" bucket, kept separate from
            Meta/Google campaigns. Log spend manually per campaign to see cost-per-lead and cost-per-close.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((open) => !open)}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          {formOpen ? 'Cancel' : 'New Campaign'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleCreateSubmit} className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Campaign name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as LeadSource)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              {leadSources.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Creating...' : 'Create'}
          </button>
        </form>
      )}

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}
      {isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="mb-2">Couldn't load campaigns. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {campaigns && campaigns.length === 0 && (
        <p className="text-sm text-gray-500">No campaigns yet - they're created automatically as leads come in, or you can add one above.</p>
      )}

      {campaigns && campaigns.length > 0 && (
        <div className="space-y-3">
          {campaigns.map((campaign) => (
            <div key={campaign.id} className="rounded-lg border border-gray-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-gray-900">{campaign.name}</p>
                  <span className="text-xs text-gray-500">{campaign.sourceLabel || campaign.source}</span>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Leads</p>
                    <p className="font-medium text-gray-900">{campaign.leadCount}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Won</p>
                    <p className="font-medium text-gray-900">{campaign.wonCount}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Spend</p>
                    <p className="font-medium text-gray-900">{formatMoney(campaign.totalSpend, currency)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Cost/lead</p>
                    <p className="font-medium text-gray-900">{formatMoney(campaign.costPerLead, currency)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Cost/close</p>
                    <p className="font-medium text-gray-900">{formatMoney(campaign.costPerClose, currency)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpendFormCampaignId(spendFormCampaignId === campaign.id ? null : campaign.id)}
                    className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Log Spend
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedCampaignId(expandedCampaignId === campaign.id ? null : campaign.id)}
                    className="text-xs font-medium text-gray-500 hover:text-gray-900"
                  >
                    {expandedCampaignId === campaign.id ? 'Hide history' : 'History'}
                  </button>
                </div>
              </div>

              {spendFormCampaignId === campaign.id && (
                <form onSubmit={handleSpendSubmit} className="mt-3 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-3">
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Amount ({CURRENCY_SYMBOLS[currency]})</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={spendAmount}
                      onChange={(e) => setSpendAmount(e.target.value)}
                      required
                      autoFocus
                      className="w-32 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Period (optional)</label>
                    <input
                      type="text"
                      value={spendPeriod}
                      onChange={(e) => setSpendPeriod(e.target.value)}
                      placeholder="e.g. November 2026"
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={spendMutation.isPending}
                    className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                  >
                    {spendMutation.isPending ? 'Saving...' : 'Save'}
                  </button>
                </form>
              )}

              {expandedCampaignId === campaign.id && (
                <div className="mt-3 border-t border-gray-100 pt-3">
                  <SpendHistory campaignId={campaign.id} currency={currency} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
