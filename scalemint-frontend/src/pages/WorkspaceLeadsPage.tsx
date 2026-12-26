import { useEffect, useState, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll, type CollectionPage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Workspace } from '../types/workspace';
import type { CreateLeadInput, Lead, LeadCsvPreview, LeadImportResult, LeadSource, LeadStage, LostReason, QualityFlag, UpdateLeadInput } from '../types/lead';
import { LEAD_STAGES, LOST_REASONS } from '../types/lead';
import type { Campaign } from '../types/campaign';
import { formatMoney } from '../lib/currency';
import { fetchLeadSources } from '../lib/leadSources';
import { LeadDetail, LeadPipeline, LeadSheetSettings, stageLabel } from '../components/LeadInbox';

const NEW_CAMPAIGN = '__new__';

async function fetchWorkspace(id: string, clientTeamMember: boolean): Promise<Pick<Workspace, 'id' | 'businessName' | 'currency' | 'timeZone'>> {
  const response = await api.get(clientTeamMember ? `/workspaces/${id}/lead-context` : `/workspaces/${id}`);
  return response.data;
}

async function fetchCampaigns(workspaceId: string): Promise<Campaign[]> {
  return getAll(`/workspaces/${workspaceId}/campaigns`);
}

async function fetchLeadCampaigns(workspaceId: string): Promise<Campaign[]> {
  return getAll(`/workspaces/${workspaceId}/lead-campaigns`);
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

async function previewLeadsCsv(workspaceId: string, file: File, source: LeadSource): Promise<LeadCsvPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('source', source);
  const response = await api.post(`/workspaces/${workspaceId}/leads/import/preview`, formData);
  return response.data;
}

async function importLeadsCsv(workspaceId: string, file: File, source: LeadSource, campaignName: string | undefined,
                              fieldMappings: Record<string, string>): Promise<LeadImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('source', source);
  if (campaignName) {
    formData.append('campaignName', campaignName);
  }
  formData.append('fieldMappings', JSON.stringify(fieldMappings));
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
  const isClientTeamMember = user?.role === 'CLIENT_TEAM_MEMBER';
  const isSalesCloser = user?.role === 'SALES_CLOSER';
  const canImportLeads = isAdmin || user?.role === 'MEDIA_BUYER' || isClientTeamMember;
  const canExportLeads = isAdmin || user?.role === 'CLIENT' || isClientTeamMember || user?.role === 'MEDIA_BUYER';
  const canChangeStage = isAdmin || user?.role === 'CLIENT' || isClientTeamMember;
  const canEditLead = isAdmin || user?.role === 'CLIENT' || user?.role === 'MEDIA_BUYER' || isClientTeamMember;

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [serviceLine, setServiceLine] = useState('');
  const [source, setSource] = useState<CreateLeadInput['source']>('MANUAL');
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
  const [editDealValueDirty, setEditDealValueDirty] = useState(false);
  const [editLostReason, setEditLostReason] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<LeadCsvPreview | null>(null);
  const [importMappings, setImportMappings] = useState<Record<string, string>>({});
  const [mappingSaved, setMappingSaved] = useState(false);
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
  const [receivedFrom, setReceivedFrom] = useState('');
  const [receivedTo, setReceivedTo] = useState('');
  const [sort, setSort] = useState('createdAt,desc');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasFilters = Boolean(search || query || leadStage || leadSource || leadCampaign || leadQuality || receivedFrom || receivedTo);

  function resetFilters() {
    setSearch('');
    setQuery('');
    setLeadStage('');
    setLeadSource('');
    setLeadCampaign('');
    setLeadQuality('');
    setReceivedFrom('');
    setReceivedTo('');
    setPage(0);
  }

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!, isClientTeamMember),
    enabled: !!id,
  });

  const { data: leadSources = [] } = useQuery({
    queryKey: ['lead-source-options'],
    queryFn: fetchLeadSources,
    staleTime: 60_000,
  });

  const leadParams = {
    page, size, sort, q: query || undefined,
    'filter.stage': leadStage || undefined,
    'filter.source': leadSource || undefined,
    'filter.campaignId': leadCampaign || undefined,
    'filter.qualityFlag': leadQuality || undefined,
    'filter.receivedFrom': receivedFrom || undefined,
    'filter.receivedTo': receivedTo || undefined,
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
    queryFn: () => isClientTeamMember ? fetchLeadCampaigns(id!) : fetchCampaigns(id!),
    enabled: !!id,
  });

  const createMutation = useMutation({
    meta: { successMessage: 'Lead added successfully.', errorMessage: 'The lead could not be added. Check the details and try again.' },
    mutationFn: (input: CreateLeadInput) => createLead(id!, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setName('');
      setPhone('');
      setEmail('');
      setLocation('');
      setServiceLine('');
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
      setEditDealValueDirty(false);
    },
  });

  const exportMutation = useMutation({
    meta: { successMessage: 'Lead export downloaded.', errorMessage: 'Could not export these leads. Please try again.' },
    mutationFn: async () => (await api.get<Blob>(`/workspaces/${id}/leads/export`, {
      params: leadParams, responseType: 'blob',
    })).data,
    onSuccess: blob => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'scalemint-leads.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  const importMutation = useMutation({
    meta: {
      successMessage: (data: unknown) => {
        const result = data as LeadImportResult;
        return `CSV import complete: ${result.imported} imported, ${result.duplicates} duplicates skipped, ${result.invalid} rows skipped.`;
      },
      errorMessage: 'The CSV could not be imported. Check the file format and try again.',
    },
    mutationFn: () => importLeadsCsv(id!, importFile!, importSource, resolveCampaignName(importCampaignChoice, importNewCampaignName), importMappings),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['leads', id] });
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
      setImportResult(result);
      setImportFile(null);
      setImportPreview(null);
      setImportMappings({});
    },
  });

  const importPreviewMutation = useMutation({
    mutationFn: ({ file, source: previewSource }: { file: File; source: LeadSource }) => previewLeadsCsv(id!, file, previewSource),
    onSuccess: (preview) => {
      setImportPreview(preview);
      setImportMappings(preview.suggestedMappings);
      setImportResult(null);
    },
    onError: () => {
      setImportPreview(null);
      setImportMappings({});
    },
  });

  const saveMappingMutation = useMutation({
    mutationFn: async () => (await api.put(`/workspaces/${id}/lead-intake-mappings`, { fieldMappings: importMappings }, { params: { source: importSource } })).data,
    onSuccess: () => setMappingSaved(true),
  });

  useEffect(() => {
    if (!formOpen && !importOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || createMutation.isPending || importMutation.isPending || editMutation.isPending) return;
      setFormOpen(false);
      setImportOpen(false);
      setEditingLeadId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [formOpen, importOpen, createMutation.isPending, importMutation.isPending, editMutation.isPending]);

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
      email: email || undefined,
      source,
      location: location || undefined,
      serviceLine: serviceLine || undefined,
      currentlyInsured: currentlyInsured || undefined,
      purchaseTimeline: purchaseTimeline || undefined,
      campaignName: resolveCampaignName(campaignChoice, newCampaignName),
    });
  }

  function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    if (importFile) importMutation.mutate();
  }

  function updateImportFile(file: File | null) {
    setImportFile(file);
    setMappingSaved(false);
    setImportResult(null);
    setImportPreview(null);
    setImportMappings({});
    if (file) importPreviewMutation.mutate({ file, source: importSource });
  }

  function updateImportSource(value: LeadSource) {
    setImportSource(value);
    setMappingSaved(false);
    setImportResult(null);
    if (importFile) importPreviewMutation.mutate({ file: importFile, source: value });
  }

  function openEdit(lead: Lead) {
    setEditName(lead.name);
    setEditPhone(lead.phone ?? '');
    setEditEmail(lead.email ?? '');
    setEditCampaignChoice(lead.campaignName ?? '');
    setEditNewCampaignName('');
    setEditDealValue(lead.dealValue != null ? String(lead.dealValue) : '');
    setEditDealValueDirty(false);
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
        ...(editDealValueDirty ? dealValue == null ? { clearDealValue: true } : !Number.isNaN(dealValue) ? { dealValue } : {} : {}),
        lostReason: editLostReason ? (editLostReason as LostReason) : undefined,
      },
    });
  }

  return (
    <div>
      {!isClientTeamMember && <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back to {workspace?.businessName || 'workspace'}
      </Link>}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-900 p-5 text-white sm:p-7">
        <div>
          {workspace && <p className="text-sm font-medium text-teal-200">{workspace.businessName}</p>}
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Lead inbox</h1>
          <p className="mt-1 text-sm text-slate-300">Follow up with website and Meta leads in one pipeline.</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          {canExportLeads && <button type="button" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate()}
            className="rounded-lg border border-slate-500 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
            {exportMutation.isPending ? 'Preparing…' : 'Export leads'}
          </button>}
          {canImportLeads && (
            <button
              type="button"
              onClick={() => {
                setImportOpen(true);
                setImportResult(null);
              }}
              className="rounded-lg border border-slate-500 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Import CSV
            </button>
          )}
          {!isSalesCloser && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="rounded-lg bg-teal-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-200"
            >
              New Lead
            </button>
          )}
        </div>
      </div>
      {id && openLeadId && <LeadDetail key={openLeadId} workspaceId={id} leadId={openLeadId}
        currency={workspace?.currency ?? 'USD'} canEdit={canEditLead} canChangeStage={canChangeStage}
        close={() => openLead(null)} onEdit={canEditLead ? lead => { openLead(null); openEdit(lead); } : undefined} />}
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-2 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !importMutation.isPending) setImportOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="import-leads-title" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div><h2 id="import-leads-title" className="text-lg font-semibold text-slate-900">Import leads from CSV</h2><p className="mt-1 text-sm text-slate-500">Upload a lead export and add it to this workspace.</p></div>
          <button type="button" aria-label="Close import dialog" disabled={importMutation.isPending} onClick={() => setImportOpen(false)} className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button>
        </div>
        <form onSubmit={handleImportSubmit} className="space-y-4 p-6">
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">CSV file</label>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => updateImportFile(e.target.files?.[0] ?? null)}
              required
              className="block w-full text-sm text-gray-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Source</label>
            <select
              value={importSource}
              onChange={(e) => updateImportSource(e.target.value as LeadSource)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              {leadSources.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          {importPreviewMutation.isPending && <p className="text-sm text-slate-500">Reading the CSV and suggesting field matches…</p>}
          {importPreviewMutation.isError && <p role="alert" className="text-sm text-rose-700">Couldn’t preview this CSV. Check that it has one header row and is saved as UTF-8.</p>}
          {importPreview && <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <p className="font-semibold text-slate-900">{importPreview.rowCount} rows found</p>
              <p className="text-slate-600">About {importPreview.likelyDuplicateRows} duplicate · {importPreview.rowsMissingContact} without email or phone</p>
            </div>
            <p className="text-xs text-slate-600">Confirm the matches below. Unmapped columns are saved with each lead as source answers; they won’t be discarded.</p>
            <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
              {importPreview.mappingFields.map(field => <label key={field.key} className="grid gap-1 text-xs font-medium text-slate-700">
                {field.label}{!field.canonical && <span className="font-normal text-slate-500">(attribution)</span>}
                <select className={leadControl} value={importMappings[field.key] ?? ''} onChange={event => {
                  setMappingSaved(false);
                  setImportMappings(current => {
                    const next = { ...current };
                    if (event.target.value) next[field.key] = event.target.value; else delete next[field.key];
                    return next;
                  });
                }}>
                  <option value="">Not mapped</option>
                  {importPreview.headers.map(header => <option key={`${field.key}-${header}`} value={header}>{header}</option>)}
                </select>
              </label>)}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
              <button type="button" disabled={saveMappingMutation.isPending || Object.keys(importMappings).length === 0}
                onClick={() => saveMappingMutation.mutate()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                {saveMappingMutation.isPending ? 'Saving mapping…' : 'Save mapping for this source'}
              </button>
              <span className="text-xs text-slate-500">Reused for future CSV imports and Google Sheets sync in this workspace.</span>
              {mappingSaved && <span role="status" className="text-xs font-medium text-emerald-700">Saved</span>}
              {saveMappingMutation.isError && <span role="alert" className="text-xs text-rose-700">Couldn’t save mapping.</span>}
            </div>
            {importPreview.sampleRows.length > 0 && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <p className="px-3 py-2 text-xs font-semibold text-slate-700">First {importPreview.sampleRows.length} rows</p>
              <table className="min-w-full text-left text-xs"><thead><tr>{importPreview.headers.slice(0, 6).map(header => <th key={header} className="border-t border-slate-100 px-3 py-2 font-medium text-slate-500">{header}</th>)}</tr></thead>
                <tbody>{importPreview.sampleRows.map((row, index) => <tr key={index}>{importPreview.headers.slice(0, 6).map(header => <td key={header} className="max-w-40 truncate border-t border-slate-100 px-3 py-2 text-slate-700" title={row[header]}>{row[header] || '—'}</td>)}</tr>)}</tbody></table>
            </div>}
          </section>}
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
          <p className="text-xs leading-5 text-gray-500 sm:col-span-2">
            Export leads from Meta Ads Manager / Lead Center (or any CSV with name, email, and phone columns) and
            upload it here. Rows matching an existing lead's phone or email are skipped automatically. Leave the
            campaign as auto-detect to use the CSV's own campaign column per row, or pick one to assign every
            row in this file to it.
          </p>
        {importMutation.isError && <p role="alert" className="text-sm text-rose-600">Import failed. Please check the CSV and try again.</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={importMutation.isPending} onClick={() => setImportOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Close</button><button type="submit" disabled={importMutation.isPending || importPreviewMutation.isPending || !importFile || !importPreview} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{importMutation.isPending ? 'Importing…' : 'Upload & import'}</button></div>
        </form>
        {importResult && (
          <div className="mx-6 mb-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-700">
            <p className="font-medium text-slate-900">Imported {importResult.imported}, skipped {importResult.duplicates} duplicate{importResult.duplicates === 1 ? '' : 's'}, {importResult.invalid} invalid row{importResult.invalid === 1 ? '' : 's'}.</p>
            {importResult.customFieldsSaved > 0 && <p className="mt-1 text-xs">Source answers or attribution were preserved for {importResult.customFieldsSaved} imported lead{importResult.customFieldsSaved === 1 ? '' : 's'}.</p>}
            {importResult.errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs">{importResult.errors.map((err, i) => <li key={i}>{err}</li>)}</ul>}
          </div>
        )}
        </section></div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-2 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !createMutation.isPending) setFormOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="new-lead-title" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5"><div><h2 id="new-lead-title" className="text-lg font-semibold text-slate-900">Add a new lead</h2><p className="mt-1 text-sm text-slate-500">Enter the contact details and choose where this lead came from.</p></div><button type="button" aria-label="Close new lead dialog" disabled={createMutation.isPending} onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button></div>
        <form onSubmit={handleSubmit} autoComplete="on" className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
          <div className="flex-1 min-w-[160px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
            <input
              type="text"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onInput={(e) => setName(e.currentTarget.value)}
              onBlur={(e) => setName(e.currentTarget.value)}
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
            <input name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} onInput={e => setEmail(e.currentTarget.value)} onBlur={e => setEmail(e.currentTarget.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none" />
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
              {leadSources.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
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
            <label className="mb-1 block text-sm font-medium text-gray-700">Location</label>
            <input type="text" value={location} onChange={e => setLocation(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Service line</label>
            <input type="text" value={serviceLine} onChange={e => setServiceLine(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none" />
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
          {createMutation.isError && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">Could not add this lead. Please try again.</p>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2"><button type="button" disabled={createMutation.isPending} onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button><button type="submit" disabled={createMutation.isPending} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{createMutation.isPending ? 'Adding…' : 'Add lead'}</button></div>
        </form>
        </section></div>
      )}

      {!leadsError && (
        <section className="mb-4 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Lead filters</h2>
          <button type="button" aria-expanded={filtersOpen} aria-controls="lead-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M3 5h14M3 10h14M3 15h14" />
            </svg>
            {filtersOpen ? 'Hide filters' : 'Show filters'}
          </button>
        </div>
        {filtersOpen && <form
          id="lead-filters"
          className="grid gap-3 border-t border-gray-100 p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => { event.preventDefault(); setQuery(search.trim()); setPage(0); }}
        >
          <label className="space-y-1 text-sm sm:col-span-2">
            <span>Search leads</span>
            <span className="flex gap-2">
              <input className={leadControl} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={254} placeholder="Name, email, phone, or campaign" />
              <button className="min-h-11 rounded-md bg-gray-900 px-3 text-sm text-white">Search</button>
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
              {leadSources.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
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
          <div className="grid grid-cols-2 gap-3 sm:col-span-2">
            <label className="space-y-1 text-sm">Received from
              <input type="date" className={leadControl} value={receivedFrom} max={receivedTo || undefined}
                onChange={event => { setReceivedFrom(event.target.value); setPage(0); }} />
            </label>
            <label className="space-y-1 text-sm">Received through
              <input type="date" className={leadControl} value={receivedTo} min={receivedFrom || undefined}
                onChange={event => { setReceivedTo(event.target.value); setPage(0); }} />
            </label>
          </div>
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
        </form>}
        </section>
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
        <div className="grid gap-3 sm:hidden">
          {leads.map(lead => {
            const followUpClosed = lead.stage === 'WON' || lead.stage === 'LOST';
            const followUpOverdue = !!lead.followUpAt && !followUpClosed
              && Date.parse(lead.followUpAt) <= Date.now();
            const followUpText = followUpClosed ? 'Closed'
              : followUpOverdue ? 'Overdue'
              : lead.followUpAt ? 'Scheduled' : 'No follow-up';
            return <article key={lead.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-start gap-3">
                {canChangeStage && <input type="checkbox" aria-label={`Select ${lead.name}`} checked={selected.includes(lead.id)}
                  className="mt-1 h-5 w-5 shrink-0 accent-teal-700"
                  onChange={e => setSelection({ scope: selectionScope, ids: e.target.checked
                    ? [...selected, lead.id] : selected.filter(value => value !== lead.id) })} />}
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openLead(lead.id)}>
                  <span className="block truncate text-base font-semibold text-slate-900">{lead.name}</span>
                </button>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${qualityColors[lead.qualityFlag]}`}>{qualityLabels[lead.qualityFlag]}</span>
              </div>
              <div className="mt-2 flex flex-col text-sm">
                {lead.phone ? <a className="min-h-10 inline-flex items-center text-teal-800 underline-offset-2 hover:underline" href={`tel:${lead.phone}`}>{lead.phone}</a> : <span className="min-h-10 inline-flex items-center text-slate-400">No phone</span>}
                {lead.email ? <a className="min-h-10 inline-flex min-w-0 items-center break-all text-teal-800 underline-offset-2 hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a> : <span className="min-h-10 inline-flex items-center text-slate-400">No email</span>}
              </div>
              <div className="mt-2 grid grid-cols-2 items-end gap-3 border-t border-slate-100 pt-3">
                <label className="grid max-w-56 gap-1 text-[11px] font-medium text-slate-500">Stage
                  {canChangeStage ? <select aria-label={`Stage for ${lead.name}`} value={lead.stage}
                    onChange={e => stageMutation.mutate({ leadId: lead.id, stage: e.target.value as LeadStage })}
                    className={`min-h-11 w-full rounded-lg border-0 px-2 text-xs font-semibold ${stageColors[lead.stage]}`}>
                    {LEAD_STAGES.map(stage => <option key={stage} value={stage}>{stageLabel[stage]}</option>)}
                  </select> : <span className={`inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold ${stageColors[lead.stage]}`}>{stageLabel[lead.stage]}</span>}
                </label>
                <div className="min-w-0 pb-1">
                  <p className="text-[11px] font-medium text-slate-500">Follow-up</p>
                  <p className={`mt-1 truncate text-xs font-semibold ${followUpOverdue ? 'text-rose-700' : lead.followUpAt && !followUpClosed ? 'text-sky-800' : 'text-slate-500'}`}>{followUpText}</p>
                </div>
              </div>
            </article>;
          })}
        </div>
      )}

      {view === 'list' && leads && leads.length > 0 && (
        <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm sm:block">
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
                <th className="px-4 py-3 font-medium" title="Optional earned commission or revenue for a won lead. Do not enter the policy's full value.">
                  <span>Deal value</span><span className="block text-xs font-normal text-gray-500">Optional earned revenue</span>
                </th>
                <th className="px-4 py-3 font-medium">Next follow-up</th>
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
                  <td className="px-4 py-3 text-gray-600">{lead.sourceLabel || lead.source}</td>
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
                        onChange={(e) => { setEditDealValue(e.target.value); setEditDealValueDirty(true); }}
                        placeholder="Commission / revenue"
                        title="Optional. Enter earned commission/revenue for a won lead, not the policy's full value."
                        className="w-24 rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                      />
                    ) : (
                      <span className="text-gray-600">{formatMoney(lead.dealValue, workspace?.currency ?? 'USD')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {lead.followUpAt ? <>
                      {lead.nextAction && <span className="block max-w-48 truncate" title={lead.nextAction}>{lead.nextAction}</span>}
                      <time className="block text-xs text-gray-500" dateTime={lead.followUpAt}>{new Date(lead.followUpAt).toLocaleString()}</time>
                      {lead.stage !== 'WON' && lead.stage !== 'LOST' && new Date(lead.followUpAt).getTime() <= Date.now()
                        ? <span className="text-xs font-semibold text-rose-700">Overdue</span>
                        : null}
                    </> : <span className="text-gray-400">—</span>}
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
