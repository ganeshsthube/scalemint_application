import { useState, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll, type CollectionPage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Workspace } from '../types/workspace';
import type { CreateLeadInput, Lead, LeadImportResult, LeadSource, LeadStage, LostReason, QualityFlag, UpdateLeadInput } from '../types/lead';
import { LEAD_STAGES, LOST_REASONS } from '../types/lead';
import type { Campaign } from '../types/campaign';
import { formatMoney } from '../lib/currency';
import { LeadDetail, LeadPipeline, LeadSheetSettings, sourceLabel, stageLabel } from '../components/LeadInbox';

const NEW_CAMPAIGN = '__new__';

async function fetchWorkspace(id: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${id}`);
  return response.data;
}

async function fetchCampaigns(workspaceId: string): Promise<Campaign[]> {
  return getAll(`/workspaces/${workspaceId}/campaigns`);
}

async function createLead(workspaceId: string, input: CreateLeadInput): Promise<Lead> {
  const response = await api.post(`/workspaces/${workspaceId}/leads`, input);
  return response.data;
}

async function updateLeadStage(leadId: string, stage: LeadStage): Promise<Lead> {
  const response = await api.patch(`/leads/${leadId}/stage`, { stage });
  return response.data;
}

async function updateLead(leadId: string, input: UpdateLeadInput): Promise<Lead> {
  const response = await api.patch(`/leads/${leadId}`, input);
  return response.data;
}

async function importLeadsCsv(workspaceId: string, file: File, source: LeadSource, campaignName?: string): Promise<LeadImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('source', source);
  if (campaignName) {
    formData.append('campaignName', campaignName);
  }
  // Don't set Content-Type explicitly - axios/the browser needs to generate it itself so it
  // includes the multipart boundary; a hardcoded value here breaks server-side parsing.
  const response = await api.post(`/workspaces/${workspaceId}/leads/import`, formData);
  return response.data;
}

const qualityColors: Record<QualityFlag, string> = {
  HIGH: 'bg-green-100 text-green-800',
  LOW: 'bg-gray-200 text-gray-600',
  NEEDS_REVIEW: 'bg-gray-100 text-gray-600',
  DUPLICATE: 'bg-amber-100 text-amber-800',
  INVALID_PHONE: 'bg-red-100 text-red-700',
};

const qualityLabels: Record<QualityFlag, string> = {
  HIGH: 'High priority',
  LOW: 'Low priority',
  NEEDS_REVIEW: 'Needs review',
  DUPLICATE: 'Duplicate',
  INVALID_PHONE: 'Invalid phone',
};

const lostReasonLabels: Record<LostReason, string> = {
  PRICE: 'Price',
  ALREADY_INSURED: 'Already insured',
  UNRESPONSIVE: 'Unresponsive',
  BAD_TIMING: 'Bad timing',
  NOT_INTERESTED: 'Not interested',
  DUPLICATE_OR_INVALID: 'Duplicate/invalid',
  OTHER: 'Other',
};

const stageColors: Record<LeadStage, string> = {
  NEW: 'bg-blue-100 text-blue-800',
  CONTACTED: 'bg-amber-100 text-amber-800',
  QUALIFIED: 'bg-violet-100 text-violet-800',
  APPOINTMENT: 'bg-indigo-100 text-indigo-800',
  QUOTE_SENT: 'bg-cyan-100 text-cyan-800',
  WON: 'bg-green-100 text-green-800',
  LOST: 'bg-gray-200 text-gray-600',
};

export function WorkspaceLeadsPage() {
  const { id } = useParams<{ id: string }>();
  const [urlParams, setUrlParams] = useSearchParams();
  const openLeadId = urlParams.get('lead');
  const [view, setView] = useState<'list' | 'pipeline'>('list');
  const [selection, setSelection] = useState<{ scope: string; ids: string[] }>({ scope: '', ids: [] });
  const [bulkStage, setBulkStage] = useState<LeadStage>('CONTACTED');
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isSalesCloser = user?.role === 'SALES_CLOSER';
  const canImportLeads = isAdmin || user?.role === 'MEDIA_BUYER';
  const canChangeStage = isAdmin || user?.role === 'CLIENT';
  const canEditLead = isAdmin || user?.role === 'CLIENT' || user?.role === 'MEDIA_BUYER';

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<CreateLeadInput['source']>('WEBSITE');
  const [currentlyInsured, setCurrentlyInsured] = useState('');
  const [purchaseTimeline, setPurchaseTimeline] = useState('');
  const [campaignChoice, setCampaignChoice] = useState('');
  const [newCampaignName, setNewCampaignName] = useState('');

  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCampaignChoice, setEditCampaignChoice] = useState('');
  const [editNewCampaignName, setEditNewCampaignName] = useState('');
  const [editDealValue, setEditDealValue] = useState('');
  const [editLostReason, setEditLostReason] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importSource, setImportSource] = useState<LeadSource>('META');
  const [importResult, setImportResult] = useState<LeadImportResult | null>(null);
  const [importCampaignChoice, setImportCampaignChoice] = useState('');
  const [importNewCampaignName, setImportNewCampaignName] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [leadStage, setLeadStage] = useState('');
  const [leadSource, setLeadSource] = useState('');
  const [leadCampaign, setLeadCampaign] = useState('');
  const [leadQuality, setLeadQuality] = useState('');
  const [sort, setSort] = useState('createdAt,desc');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const hasFilters = Boolean(search || query || leadStage || leadSource || leadCampaign || leadQuality);

  function resetFilters() {
    setSearch('');
    setQuery('');
    setLeadStage('');
    setLeadSource('');
    setLeadCampaign('');
    setLeadQuality('');
    setPage(0);
  }

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });

  const leadParams = {
    page, size, sort, q: query || undefined,
    'filter.stage': leadStage || undefined,
    'filter.source': leadSource || undefined,
    'filter.campaignId': leadCampaign || undefined,
    'filter.qualityFlag': leadQuality || undefined,
  };
  const selectionScope = JSON.stringify([id, leadParams]);
  const selected = selection.scope === selectionScope ? selection.ids : [];
  const bulkMutation = useMutation({
    mutationFn: () => api.patch(`/workspaces/${id}/leads/bulk-stage`, { ids: selected, stage: bulkStage }),
    onSuccess: () => {
      setSelection({ scope: '', ids: [] });
      return queryClient.invalidateQueries({ queryKey: ['leads', id] });
    },
  });
  function openLead(leadId: string | null) {
    const next = new URLSearchParams(urlParams);
    if (leadId) next.set('lead', leadId);
    else next.delete('lead');
    setUrlParams(next);
  }
  const { data: leadPage, isLoading, isError: leadsError } = useQuery({
    queryKey: ['leads', id, 'page', leadParams],
    queryFn: async ({ signal }) => (await api.get<CollectionPage<Lead>>(`/workspaces/${id}/leads`, { params: leadParams, signal })).data,
    enabled: !!id && view === 'list',
    retry: false,
    refetchInterval: editingLeadId ? false : 15000,
  });
  const leads = leadPage?.items;
  const leadControl = 'min-h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';

  const { data: campaigns } = useQuery({
    queryKey: ['campaigns', id],
    queryFn: () => fetchCampaigns(id!),
    enabled: !!id,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateLeadInput) => createLead(id!, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setName('');
      setPhone('');
      setCurrentlyInsured('');
      setPurchaseTimeline('');
      setCampaignChoice('');
      setNewCampaignName('');
      setFormOpen(false);
    },
  });

  const stageMutation = useMutation({
    mutationFn: ({ leadId, stage }: { leadId: string; stage: LeadStage }) =>
      updateLeadStage(leadId, stage),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ leadId, input }: { leadId: string; input: UpdateLeadInput }) => updateLead(leadId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setEditingLeadId(null);
    },
  });

  const importMutation = useMutation({
    mutationFn: () => importLeadsCsv(id!, importFile!, importSource, resolveCampaignName(importCampaignChoice, importNewCampaignName)),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setImportResult(result);
      setImportFile(null);
    },
  });

  // '' => let the backend fall back to the source's default bucket; NEW_CAMPAIGN => use the
  // free-text field; anything else is an existing campaign's name, selected verbatim.
  function resolveCampaignName(choice: string, newName: string): string | undefined {
    if (choice === NEW_CAMPAIGN) return newName.trim() || undefined;
    return choice || undefined;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    createMutation.mutate({
      name,
      phone: phone || undefined,
      source,
      currentlyInsured: currentlyInsured || undefined,
      purchaseTimeline: purchaseTimeline || undefined,
      campaignName: resolveCampaignName(campaignChoice, newCampaignName),
    });
  }

  function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    if (importFile) importMutation.mutate();
  }

  function openEdit(lead: Lead) {
    setEditName(lead.name);
    setEditPhone(lead.phone ?? '');
    setEditEmail(lead.email ?? '');
    setEditCampaignChoice(lead.campaignName ?? '');
    setEditNewCampaignName('');
    setEditDealValue(lead.dealValue != null ? String(lead.dealValue) : '');
    setEditLostReason(lead.lostReason ?? '');
    setEditingLeadId(lead.id);
  }

  function handleEditSave(leadId: string) {
    const dealValue = editDealValue.trim() === '' ? undefined : Number(editDealValue);
    editMutation.mutate({
      leadId,
      input: {
        name: editName,
        phone: editPhone,
        email: editEmail,
        campaignName: editCampaignChoice === NEW_CAMPAIGN ? editNewCampaignName.trim() : editCampaignChoice,
        dealValue: dealValue != null && !Number.isNaN(dealValue) ? dealValue : undefined,
        lostReason: editLostReason ? (editLostReason as LostReason) : undefined,
      },
    });
  }

  return (
    <div>
      <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back to {workspace?.businessName || 'workspace'}
      </Link>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-900 p-5 text-white sm:p-7">
        <div>
          {workspace && <p className="text-sm font-medium text-teal-200">{workspace.businessName}</p>}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Lead inbox</h1>
          <p className="mt-1 text-sm text-slate-300">Follow up with website and Meta leads in one pipeline.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImportLeads && (
            <button
              type="button"
              onClick={() => {
                setImportOpen((open) => !open);
                setImportResult(null);
              }}
              className="rounded-lg border border-slate-500 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              {importOpen ? 'Cancel' : 'Import CSV'}
            </button>
          )}
          {!isSalesCloser && (
            <button
              type="button"
              onClick={() => setFormOpen((open) => !open)}
              className="rounded-lg bg-teal-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-200"
            >
              {formOpen ? 'Cancel' : 'New Lead'}
            </button>
          )}
        </div>
      </div>
      {id && openLeadId && <LeadDetail key={openLeadId} workspaceId={id} leadId={openLeadId}
        canEdit={canEditLead} canChangeStage={canChangeStage} close={() => openLead(null)} />}
      {id && isAdmin && <LeadSheetSettings key={id} workspaceId={id} />}
      <div className="mb-4 inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1" aria-label="Lead view" role="group">
        {(['list', 'pipeline'] as const).map(option => (
          <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === option ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
            {option === 'list' ? 'List' : 'Pipeline'}
          </button>
        ))}
      </div>

      {importOpen && (
        <form
          onSubmit={handleImportSubmit}
          className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
        >
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">CSV file</label>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
              required
              className="block w-full text-sm text-gray-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Source</label>
            <select
              value={importSource}
              onChange={(e) => setImportSource(e.target.value as LeadSource)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="META">Meta</option>
              <option value="GOOGLE">Google</option>
              <option value="WEBSITE">Website</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Campaign (optional override)</label>
            <select
              value={importCampaignChoice}
              onChange={(e) => setImportCampaignChoice(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="">Auto-detect from CSV column</option>
              {campaigns?.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
              <option value={NEW_CAMPAIGN}>+ New campaign...</option>
            </select>
            {importCampaignChoice === NEW_CAMPAIGN && (
              <input
                type="text"
                value={importNewCampaignName}
                onChange={(e) => setImportNewCampaignName(e.target.value)}
                placeholder="New campaign name"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={importMutation.isPending || !importFile}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {importMutation.isPending ? 'Importing...' : 'Upload & Import'}
          </button>
          <p className="w-full text-xs text-gray-500">
            Export leads from Meta Ads Manager / Lead Center (or any CSV with name, email, and phone columns) and
            upload it here. Rows matching an existing lead's phone or email are skipped automatically. Leave the
            campaign as auto-detect to use the CSV's own campaign column per row, or pick one to assign every
            row in this file to it.
          </p>
        </form>
      )}

      {importResult && (
        <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
          <p className="font-medium text-gray-900">
            Imported {importResult.imported}, skipped {importResult.duplicates} duplicate
            {importResult.duplicates === 1 ? '' : 's'}, {importResult.invalid} invalid row
            {importResult.invalid === 1 ? '' : 's'}.
          </p>
          {importResult.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-gray-600">
              {importResult.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
        >
          <div className="flex-1 min-w-[160px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div className="flex-1 min-w-[160px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as CreateLeadInput['source'])}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="WEBSITE">Website</option>
              <option value="META">Meta</option>
              <option value="GOOGLE">Google</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Currently insured?</label>
            <select
              value={currentlyInsured}
              onChange={(e) => setCurrentlyInsured(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="">Unknown</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Buying timeline</label>
            <select
              value={purchaseTimeline}
              onChange={(e) => setPurchaseTimeline(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="">Unknown</option>
              <option value="This week">This week</option>
              <option value="This month">This month</option>
              <option value="Just browsing">Just browsing</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Campaign</label>
            <select
              value={campaignChoice}
              onChange={(e) => setCampaignChoice(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="">No campaign (uncategorized)</option>
              {campaigns?.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
              <option value={NEW_CAMPAIGN}>+ New campaign...</option>
            </select>
            {campaignChoice === NEW_CAMPAIGN && (
              <input
                type="text"
                value={newCampaignName}
                onChange={(e) => setNewCampaignName(e.target.value)}
                placeholder="New campaign name"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Adding...' : 'Add Lead'}
          </button>
        </form>
      )}

      {!leadsError && (
        <form
          className="mb-4 grid gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => { event.preventDefault(); setQuery(search.trim()); setPage(0); }}
        >
          <label className="space-y-1 text-sm sm:col-span-2">
            <span>Search leads</span>
            <span className="flex gap-2">
              <input className={leadControl} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={254} placeholder="Name, email, phone, or campaign" />
              <button className="rounded-md bg-gray-900 px-3 text-sm text-white">Search</button>
            </span>
          </label>
          <label className="space-y-1 text-sm">Stage
            <select className={leadControl} value={leadStage} onChange={(event) => { setLeadStage(event.target.value); setPage(0); }}>
              <option value="">All stages</option>
              {LEAD_STAGES.map((stage) => <option key={stage}>{stage}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Source
            <select className={leadControl} value={leadSource} onChange={(event) => { setLeadSource(event.target.value); setPage(0); }}>
              <option value="">All sources</option>
              <option value="META">Meta</option>
              <option value="GOOGLE">Google</option>
              <option value="WEBSITE">Website</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">Campaign
            <select className={leadControl} value={leadCampaign} onChange={(event) => { setLeadCampaign(event.target.value); setPage(0); }}>
              <option value="">All campaigns</option>
              {campaigns?.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Quality
            <select className={leadControl} value={leadQuality} onChange={(event) => { setLeadQuality(event.target.value); setPage(0); }}>
              <option value="">All quality levels</option>
              {Object.entries(qualityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Sort by
            <select className={leadControl} value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}>
              <option value="createdAt,desc">Newest first</option>
              <option value="createdAt,asc">Oldest first</option>
              <option value="name,asc">Name A–Z</option>
              <option value="name,desc">Name Z–A</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">Per page
            <select className={leadControl} value={size} onChange={(event) => { setSize(Number(event.target.value)); setPage(0); }}>
              {[10, 25, 50, 100].map((count) => <option key={count}>{count}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="min-h-10 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 enabled:hover:bg-gray-50 disabled:opacity-50"
            >
              Reset filters
            </button>
          </div>
        </form>
      )}
      {id && view === 'pipeline' && <LeadPipeline workspaceId={id} filters={leadParams} selectedStage={leadStage}
        openLead={openLead} showStage={stage => { setLeadStage(stage); setPage(0); setView('list'); }} />}
      {view === 'list' && leadsError && <p role="alert" className="text-sm text-gray-500">Couldn’t load leads. Check your access or try again.</p>}
      {view === 'list' && !leadsError && isLoading && <p className="text-sm text-gray-500">Loading leads...</p>}
      {view === 'list' && leads?.length === 0 && <p className="text-sm text-gray-500">No leads match this page and its filters.</p>}
      {view === 'list' && canChangeStage && selected.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm">
          <span className="font-semibold">{selected.length} selected</span>
          <select aria-label="Stage for selected leads" className="rounded-lg border border-teal-200 bg-white p-2"
            value={bulkStage} onChange={e => setBulkStage(e.target.value as LeadStage)}>
            {LEAD_STAGES.map(stage => <option key={stage} value={stage}>{stageLabel[stage]}</option>)}
          </select>
          <button type="button" className="rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:opacity-50"
            disabled={bulkMutation.isPending} onClick={() => bulkMutation.mutate()}>Move selected</button>
          {bulkMutation.isError && <span role="alert" className="text-red-700">Could not move the selected leads.</span>}
        </div>
      )}

      {view === 'list' && leads && leads.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="min-w-[1120px] w-full text-left text-sm [&_th]:px-5 [&_th]:py-4 [&_td]:px-5 [&_td]:py-4">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
              <tr>
                {canChangeStage && <th scope="col" className="pl-3">
                  <input type="checkbox" aria-label="Select leads on this page"
                    checked={leads.every(lead => selected.includes(lead.id))}
                    onChange={e => setSelection({ scope: selectionScope, ids: e.target.checked ? leads.map(lead => lead.id) : [] })} />
                </th>}
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Campaign</th>
                <th className="px-4 py-3 font-medium">Quality</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Deal Value</th>
                <th className="px-4 py-3 font-medium">Received</th>
                {canEditLead && <th className="px-4 py-3"></th>}
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="border-b border-gray-100 text-[14px] leading-6 transition-colors hover:bg-slate-50/70 last:border-0">
                  {canChangeStage && <td className="pl-3">
                    <input type="checkbox" aria-label={`Select ${lead.name}`} checked={selected.includes(lead.id)}
                      onChange={e => setSelection({ scope: selectionScope, ids: e.target.checked
                        ? [...selected, lead.id] : selected.filter(value => value !== lead.id) })} />
                  </td>}
                  {editingLeadId === lead.id ? (
                    <>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
                        />
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-4 py-3 font-medium text-gray-900"><button type="button" className="text-left hover:text-teal-800 hover:underline" onClick={() => openLead(lead.id)}>{lead.name}</button></td>
                      <td className="px-4 py-3 text-gray-600">{lead.phone || '—'}</td>
                    </>
                  )}
                  <td className="px-4 py-3 text-gray-600">{sourceLabel[lead.source]}</td>
                  <td className="px-4 py-3">
                    {editingLeadId === lead.id ? (
                      <div>
                        <select
                          value={editCampaignChoice}
                          onChange={(e) => setEditCampaignChoice(e.target.value)}
                          className="w-full rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                        >
                          <option value="">No campaign (uncategorized)</option>
                          {campaigns?.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                          <option value={NEW_CAMPAIGN}>+ New campaign...</option>
                        </select>
                        {editCampaignChoice === NEW_CAMPAIGN && (
                          <input
                            type="text"
                            value={editNewCampaignName}
                            onChange={(e) => setEditNewCampaignName(e.target.value)}
                            placeholder="New campaign name"
                            className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                          />
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-600">{lead.campaignName || '—'}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${qualityColors[lead.qualityFlag]}`}>
                      {qualityLabels[lead.qualityFlag]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {canChangeStage ? (
                      <select
                        value={lead.stage}
                        onChange={(e) =>
                          stageMutation.mutate({ leadId: lead.id, stage: e.target.value as LeadStage })
                        }
                        className={`rounded-full border-0 px-2 py-1 text-xs font-medium ${stageColors[lead.stage]}`}
                      >
                        {LEAD_STAGES.map((stage) => (
                          <option key={stage} value={stage}>
                            {stage}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${stageColors[lead.stage]}`}>
                        {lead.stage}
                      </span>
                    )}
                    {lead.stage === 'LOST' && editingLeadId === lead.id ? (
                      <select
                        value={editLostReason}
                        onChange={(e) => setEditLostReason(e.target.value)}
                        className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                      >
                        <option value="">Why lost? (optional)</option>
                        {LOST_REASONS.map((reason) => (
                          <option key={reason} value={reason}>
                            {lostReasonLabels[reason]}
                          </option>
                        ))}
                      </select>
                    ) : lead.stage === 'LOST' && lead.lostReason ? (
                      <p className="mt-1 text-xs text-gray-500">{lostReasonLabels[lead.lostReason]}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {editingLeadId === lead.id ? (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editDealValue}
                        onChange={(e) => setEditDealValue(e.target.value)}
                        placeholder="e.g. 5000"
                        className="w-24 rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                      />
                    ) : (
                      <span className="text-gray-600">{formatMoney(lead.dealValue, workspace?.currency ?? 'USD')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {new Date(lead.sourceSubmittedAt ?? lead.createdAt).toLocaleDateString()}
                  </td>
                  {canEditLead && (
                    <td className="px-4 py-3 text-right">
                      {editingLeadId === lead.id ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={editMutation.isPending}
                            onClick={() => handleEditSave(lead.id)}
                            className="text-xs font-medium text-gray-900 hover:underline disabled:opacity-50"
                          >
                            {editMutation.isPending ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLeadId(null)}
                            className="text-xs text-gray-400 hover:text-red-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEdit(lead)}
                          className="text-xs font-medium text-gray-500 hover:text-gray-900"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view === 'list' && leadPage && (
        <nav aria-label="Lead pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
          <button type="button" className="rounded-md border border-gray-300 px-3 py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span aria-live="polite">
            {leadPage.totalPages > 0 && `Page ${Math.min(page + 1, leadPage.totalPages)} of ${leadPage.totalPages} · `}
            {leadPage.total} {leadPage.total === 1 ? 'lead' : 'leads'}
          </span>
          <button type="button" className="rounded-md border border-gray-300 px-3 py-2 disabled:opacity-40" disabled={page + 1 >= leadPage.totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </div>
  );
}
