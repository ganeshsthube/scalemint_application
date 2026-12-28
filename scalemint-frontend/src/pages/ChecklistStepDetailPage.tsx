import { useEffect, useState, type FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ContractSigningPad } from '../components/ContractSigningPad';
import { IntakeForm } from '../components/IntakeForm';
import { TrialLaunchDialog, type TrialLaunchPayload } from '../components/TrialLaunchDialog';
import { getBrowserTimezone } from '../lib/timezone';
import { formatDateOnly } from '../lib/dates';
import type { SignaturePlacement } from '../lib/signature';
import type { ChecklistItem, ChecklistStepCheck, ItemStatus } from '../types/checklist';
import type { Contract, ContractType } from '../types/contract';
import type { ClientIntakeForm } from '../types/intakeForm';
import type { Workspace } from '../types/workspace';

async function fetchChecklist(workspaceId: string): Promise<ChecklistItem[]> {
  return getAll(`/workspaces/${workspaceId}/checklist`);
}

async function fetchWorkspace(workspaceId: string): Promise<Workspace> {
  const response = await api.get<Workspace>(`/workspaces/${workspaceId}`);
  return response.data;
}

async function updateStatus(itemId: string, status: ItemStatus): Promise<ChecklistItem> {
  const response = await api.patch(`/checklist/${itemId}/status`, { status });
  return response.data;
}

async function fetchStepChecks(itemId: string): Promise<ChecklistStepCheck[]> {
  return getAll(`/checklist/${itemId}/checks`);
}

async function updateStepCheck(itemId: string, checkKey: string, checked: boolean): Promise<ChecklistStepCheck[]> {
  const response = await api.patch(`/checklist/${itemId}/checks/${encodeURIComponent(checkKey)}`, { checked });
  return response.data;
}

type TrialInfo = {
  id: string;
  workspaceId: string;
  startDate: string;
  endDate: string;
  startedAt: string | null;
  endsAt: string | null;
  timeZone: string | null;
  launchEvidence: string | null;
  daysRemaining: number;
  outcome: 'CONVERTED' | 'DECLINED' | 'EXTENDED' | null;
};

async function saveTrialStart(workspaceId: string, payload: TrialLaunchPayload, existing: boolean): Promise<TrialInfo> {
  const url = `/workspaces/${workspaceId}/trial${existing ? '/start' : ''}`;
  const data = { durationDays: 15, ...payload };
  const response = existing
    ? await api.patch<TrialInfo>(url, data)
    : await api.post<TrialInfo>(url, data);
  return response.data;
}

async function fetchContractForStep(itemId: string): Promise<Contract> {
  const response = await api.get(`/checklist/${itemId}/contract`);
  return response.data;
}

async function uploadContract(
  workspaceId: string,
  payload: { checklistItemId: string; contractType: ContractType; file: File }
): Promise<Contract> {
  const formData = new FormData();
  formData.append('checklistItemId', payload.checklistItemId);
  formData.append('contractType', payload.contractType);
  formData.append('file', payload.file);
  // Don't set Content-Type explicitly - axios/the browser needs to generate it itself so it
  // includes the multipart boundary; a hardcoded value here breaks server-side parsing.
  const response = await api.post(`/workspaces/${workspaceId}/contract/upload`, formData);
  return response.data;
}

async function fetchContractBlob(contractId: string): Promise<Blob> {
  const response = await api.get(`/contracts/${contractId}/file`, { responseType: 'blob' });
  return response.data as Blob;
}

async function describeContractFileError(error: unknown): Promise<string> {
  const response = (error as { response?: { status?: number; data?: unknown } })?.response;
  if (!response) return 'Could not reach the ScaleMint backend. Check that it is running and try again.';

  let serverMessage: string | undefined;
  if (response.data instanceof Blob) {
    try {
      const payload = JSON.parse(await response.data.text()) as { error?: string; message?: string };
      serverMessage = payload.error ?? payload.message;
    } catch {
      // The backend may return a non-JSON error body; the HTTP status is still useful.
    }
  } else if (typeof response.data === 'string') {
    serverMessage = response.data;
  } else if (response.data && typeof response.data === 'object') {
    const payload = response.data as { error?: string; message?: string };
    serverMessage = payload.error ?? payload.message;
  }

  if (response.status === 401) return 'Your session has expired. Sign in again, then reopen this agreement.';
  if (response.status === 403) return 'Your account does not have access to this agreement.';
  if (serverMessage) return `Document request failed (HTTP ${response.status}): ${serverMessage}`;
  return `Document request failed (HTTP ${response.status ?? 'unknown'}).`;
}

async function viewContractFile(contractId: string) {
  // Reserve the tab during the click event. Browsers block window.open when it runs
  // after the authenticated file request finishes.
  const previewWindow = window.open('about:blank', '_blank');
  if (!previewWindow) throw new Error('Your browser blocked the document window. Allow pop-ups for ScaleMint and try again.');
  previewWindow.opener = null;
  previewWindow.document.title = 'Loading document';
  previewWindow.document.body.textContent = 'Loading document…';

  try {
    const blob = await fetchContractBlob(contractId);
    const url = URL.createObjectURL(blob);
    previewWindow.location.replace(url);
    window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  } catch (error) {
    previewWindow.close();
    throw error;
  }
}

async function signContract(contractId: string, signedByName: string, placements?: SignaturePlacement[]): Promise<Contract> {
  const response = await api.post(`/contracts/${contractId}/sign`, { signedByName, placements });
  return response.data;
}

const partyLabels: Record<ChecklistItem['responsibleParty'], string> = {
  ADMIN: 'ScaleMint Admin',
  EMPLOYEE: 'Assigned Employee',
  CLIENT: 'Client',
};

const contractStatusColors: Record<Contract['status'], string> = {
  DRAFT: 'bg-gray-200 text-gray-600',
  READY: 'bg-gray-200 text-gray-600',
  SENT: 'bg-blue-100 text-blue-800',
  VIEWED: 'bg-blue-100 text-blue-800',
  SIGNED: 'bg-green-100 text-green-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-gray-200 text-gray-600',
  EXPIRED: 'bg-red-100 text-red-800',
};

interface ChecklistStepDetailPageProps {
  workspaceId?: string;
  itemId?: string;
  onClose?: () => void;
}

export function ChecklistStepDetailPage(props: ChecklistStepDetailPageProps = {}) {
  const routeParams = useParams<{ id: string; itemId: string }>();
  const id = props.workspaceId ?? routeParams.id;
  const itemId = props.itemId ?? routeParams.itemId;
  const isModal = !!props.onClose;
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isSalesCloser = user?.role === 'SALES_CLOSER';
  const isEmployee = !!user && user.role !== 'ADMIN' && user.role !== 'CLIENT';
  const queryClient = useQueryClient();

  const [contractFile, setContractFile] = useState<File | null>(null);
  const [signedByName, setSignedByName] = useState('');
  const [signAgreed, setSignAgreed] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [replaceDocumentOpen, setReplaceDocumentOpen] = useState(false);
  const [documentViewPending, setDocumentViewPending] = useState(false);
  const [documentViewError, setDocumentViewError] = useState<string | null>(null);
  const [trialLaunchFormOpen, setTrialLaunchFormOpen] = useState(false);
  const [paidServiceStartDate, setPaidServiceStartDate] = useState('');
  const [paidServiceStartDateTouched, setPaidServiceStartDateTouched] = useState(false);

  async function handleViewDocument(contractId: string) {
    setDocumentViewPending(true);
    setDocumentViewError(null);
    try {
      await viewContractFile(contractId);
    } catch (error) {
      setDocumentViewError(error instanceof Error && error.message.startsWith('Your browser blocked')
        ? error.message
        : await describeContractFileError(error));
    } finally {
      setDocumentViewPending(false);
    }
  }

  const { data: items, isError: checklistError } = useQuery({
    queryKey: ['checklist', id],
    queryFn: () => fetchChecklist(id!),
    enabled: !!id,
    retry: false,
  });

  const item = items?.find((i) => i.id === itemId);
  const isCallStep = item?.stepType === 'CALL';
  const isContractStep = item?.stepType === 'CONTRACT';
  const isIntakeFormStep = item?.stepType === 'INTAKE_FORM';
  const isClientConfirmationStep = item?.responsibleParty === 'CLIENT' && !isContractStep && !isIntakeFormStep;
  const isClient = user?.role === 'CLIENT';
  const isTrialStartedStep = item?.itemName === 'Trial started';
  const isPreLaunchCheckStep = item?.itemName === 'Pre-launch checks complete';
  const isFollowUpPlanStep = item?.itemName === 'Lead follow-up plan confirmed';
  const isDetailedCheckStep = isPreLaunchCheckStep || isFollowUpPlanStep;
  const isContinuationStep = item?.itemName === 'Partnership contract signed' || item?.itemName === 'First month payment received';
  const isMediaBuyer = user?.role === 'MEDIA_BUYER';
  const canManageDetailedChecks = isAdmin || isMediaBuyer || (isClient && isFollowUpPlanStep);
  const canRecordTrialStart = isAdmin || (user?.role === 'MEDIA_BUYER' && isTrialStartedStep);
  // Client info is shared between the closer/client; lead follow-up confirmation belongs to the
  // client. Admin owns the remaining checklist steps.
  const canCompleteStep = isAdmin
    || (user?.role === 'MEDIA_BUYER' && isTrialStartedStep)
    || (isEmployee && item?.responsibleParty === 'EMPLOYEE')
    || (isSalesCloser && isIntakeFormStep)
    || (isClient && (isIntakeFormStep || isClientConfirmationStep));
  const contractType: ContractType = item?.itemName.toLowerCase().includes('trial')
    ? 'TRIAL_AGREEMENT'
    : 'PARTNERSHIP_AGREEMENT';

  const { data: contract, isError: contractMissing } = useQuery({
    queryKey: ['contract', itemId],
    queryFn: () => fetchContractForStep(itemId!),
    enabled: !!itemId && isContractStep,
    retry: false,
  });

  const isUnsigned = contract && contract.status !== 'SIGNED' && contract.status !== 'COMPLETED';
  const isPdfOrImage = !!contract?.originalFileName && /\.(pdf|png|jpe?g)$/i.test(contract.originalFileName);
  const readyToPlaceSignature = isClient && isUnsigned && isPdfOrImage && signAgreed && !!signedByName;

  const { data: contractBlob } = useQuery({
    queryKey: ['contract-blob', contract?.id],
    queryFn: () => fetchContractBlob(contract!.id),
    enabled: !!contract?.id && readyToPlaceSignature,
  });

  const { data: trial, error: trialError } = useQuery({
    queryKey: ['trial', id],
    queryFn: async () => (await api.get<TrialInfo>(`/workspaces/${id}/trial`)).data,
    enabled: !!id && (isTrialStartedStep || isContinuationStep),
    retry: false,
  });

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id && isContinuationStep,
    retry: false,
  });

  useEffect(() => {
    if (!trial || !workspace || paidServiceStartDateTouched) return;
    const zone = trial.timeZone ?? getBrowserTimezone();
    const todayParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const today = `${todayParts.find((part) => part.type === 'year')?.value}-${todayParts.find((part) => part.type === 'month')?.value}-${todayParts.find((part) => part.type === 'day')?.value}`;
    const fallbackDate = trial.endDate > today ? trial.endDate : today;
    // Service Tracking can hold an admin-approved date different from the estimate.
    // Keep that value as the default instead of silently replacing it with today.
    setPaidServiceStartDate(workspace.paidServiceStartDate ?? fallbackDate);
  }, [trial, workspace, paidServiceStartDateTouched]);
  const paidServiceStartMin = trial?.endDate;
  const trialErrorStatus = (trialError as { response?: { status?: number } } | null)?.response?.status;

  const { data: intakeForm } = useQuery({
    queryKey: ['intake-form', id],
    queryFn: async () => (await api.get<ClientIntakeForm>(`/workspaces/${id}/intake-form`)).data,
    enabled: !!id && (isIntakeFormStep || (isTrialStartedStep && (isAdmin || user?.role === 'MEDIA_BUYER'))),
    retry: false,
  });

  const { data: stepChecks, isLoading: stepChecksLoading, isError: stepChecksError } = useQuery({
    queryKey: ['checklist-step-checks', itemId],
    queryFn: () => fetchStepChecks(itemId!),
    enabled: !!itemId && isDetailedCheckStep && canManageDetailedChecks,
    retry: false,
  });

  const stepCheckMutation = useMutation({
    mutationFn: ({ checkKey, checked }: { checkKey: string; checked: boolean }) => updateStepCheck(itemId!, checkKey, checked),
    onSuccess: (savedChecks) => {
      queryClient.setQueryData(['checklist-step-checks', itemId], savedChecks);
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: ItemStatus) => updateStatus(itemId!, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
    },
  });

  const trialStartMutation = useMutation({
    mutationFn: async (payload: TrialLaunchPayload) => {
      const savedTrial = await saveTrialStart(id!, payload, !!trial);
      queryClient.setQueryData(['trial', id], savedTrial);
      await updateStatus(itemId!, 'DONE');
      return savedTrial;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trial', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      setTrialLaunchFormOpen(false);
    },
  });
  const intakeCompletionBlocked = isIntakeFormStep
    && (!intakeForm || !intakeForm.readyForClientInfoCompletion);

  const trialOutcomeMutation = useMutation({
    mutationFn: async (decision: { outcome: 'CONVERTED' | 'DECLINED'; paidServiceStartDate?: string }) =>
      (await api.patch<TrialInfo>(`/workspaces/${id}/trial/outcome`, decision)).data,
    onSuccess: (savedTrial) => {
      queryClient.setQueryData(['trial', id], savedTrial);
      queryClient.invalidateQueries({ queryKey: ['trial', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: () =>
      uploadContract(id!, { checklistItemId: itemId!, contractType, file: contractFile! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract', itemId] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      setContractFile(null);
      setUploadError(null);
      setReplaceDocumentOpen(false);
    },
    onError: (error: unknown) => {
      const axiosErr = error as { response?: { data?: { error?: string }; status?: number } };
      setUploadError(axiosErr.response?.data?.error || `Upload failed (${axiosErr.response?.status ?? 'network error'})`);
    },
  });

  const signMutation = useMutation({
    mutationFn: (placements?: SignaturePlacement[]) => signContract(contract!.id, signedByName, placements),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract', itemId] });
      queryClient.invalidateQueries({ queryKey: ['checklist', id] });
      setSignedByName('');
      setSignAgreed(false);
    },
  });

  function handleUploadSubmit(e: FormEvent) {
    e.preventDefault();
    setUploadError(null);
    if (contractFile) uploadMutation.mutate();
  }

  return (
    <div
      className={isModal ? 'fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[2px]' : ''}
      onMouseDown={(event) => { if (isModal && event.target === event.currentTarget) props.onClose?.(); }}
    >
      <div className={isModal ? 'max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl shadow-2xl' : ''} role={isModal ? 'dialog' : undefined} aria-modal={isModal || undefined} aria-labelledby={isModal ? 'checklist-step-title' : undefined}>
      <Link to={`/workspaces/${id}#onboarding-checklist`} className={isModal ? 'hidden' : 'mb-4 inline-block text-sm text-gray-500 hover:text-gray-900'}>
        ← Back to checklist
      </Link>

      {checklistError && (
        <p className="text-sm text-gray-500">You don't have access to this page.</p>
      )}
      {!checklistError && !item && <p className="text-sm text-gray-500">Loading...</p>}

      {item && (
        <div className={`${isModal ? 'w-full max-w-2xl rounded-2xl p-5 sm:p-7' : 'max-w-xl rounded-lg p-6'} border border-gray-200 bg-white`}>
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h1 id={isModal ? 'checklist-step-title' : undefined} className="text-lg font-semibold text-gray-900">{item.itemName}</h1>
              <p className="mt-1 text-sm text-gray-500">{item.description}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                item.status === 'DONE' ? 'bg-green-100 text-green-800' : item.status === 'NOT_APPLICABLE' ? 'bg-slate-100 text-slate-600' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {item.status === 'NOT_APPLICABLE' ? 'NOT NEEDED' : item.status}
            </span>
            {isModal && <button type="button" onClick={props.onClose} aria-label="Close milestone" className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">×</button>}
            </div>
          </div>

          <dl className="mb-6 space-y-2 text-sm">
            <div className="flex justify-between border-b border-gray-100 py-2">
              <dt className="text-gray-500">Responsible party</dt>
              <dd className="font-medium text-gray-900">{isIntakeFormStep ? 'Client + ScaleMint team' : partyLabels[item.responsibleParty]}</dd>
            </div>
            {item.completedAt && (
              <div className="flex justify-between border-b border-gray-100 py-2">
                <dt className="text-gray-500">Completed</dt>
                <dd className="font-medium text-gray-900">
                  {new Date(item.completedAt).toLocaleString()}
                  {item.completedByName && ` · ${item.completedByName}`}
                </dd>
              </div>
            )}
          </dl>

          {isCallStep && (
            <p className="mb-4 rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">
              Calls with this client are booked and tracked from the{' '}
              <Link to={`/workspaces/${id}/meetings`} className="font-medium underline">
                Meetings page
              </Link>
              . Once the first call has happened, mark this step done below.
            </p>
          )}

          {isIntakeFormStep && (
            <div className="mb-4 border-t border-gray-100 pt-4">
              <IntakeForm workspaceId={id!} />
            </div>
          )}

          {isClientConfirmationStep && isClient && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Confirm your team knows who will contact new inquiries and will update lead follow-up status in ScaleMint.
            </p>
          )}

          {isContractStep && (!isContinuationStep || trial?.outcome === 'CONVERTED') ? (
            <div>
              {contractMissing && !contract && (
                <>
                  {isAdmin ? (
                    <form onSubmit={handleUploadSubmit} className="space-y-3 border-t border-gray-100 pt-4">
                      <p className="text-sm font-medium text-gray-700">Upload document for the client to sign</p>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                        onChange={(e) => setContractFile(e.target.files?.[0] ?? null)}
                        required
                        className="block w-full text-sm text-gray-600"
                      />
                      <button
                        type="submit"
                        disabled={uploadMutation.isPending || !contractFile}
                        className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                      >
                        {uploadMutation.isPending ? 'Uploading...' : 'Upload Document'}
                      </button>
                      {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
                    </form>
                  ) : (
                    <p className="text-sm text-gray-500">No document has been uploaded for you to sign yet.</p>
                  )}
                </>
              )}

              {contract && (
                <div className="border-t border-gray-100 pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-sm text-gray-700">{contract.originalFileName}</div>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${contractStatusColors[contract.status]}`}>
                      {contract.status}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleViewDocument(contract.id)}
                    disabled={documentViewPending}
                    className="mb-4 rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    {documentViewPending ? 'Opening document…' : 'View Document'}
                  </button>
                  {documentViewError && <p role="alert" className="mb-4 text-sm text-red-700">{documentViewError}</p>}

                  {isAdmin && (
                    <div className="mb-4">
                      {!replaceDocumentOpen ? (
                        <button type="button" onClick={() => { setReplaceDocumentOpen(true); setContractFile(null); setUploadError(null); }}
                          className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                          Replace document
                        </button>
                      ) : (
                        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                          <p className="text-sm text-amber-950">
                            Replacing this file clears the saved signature and requires the client to review and sign the replacement. Use this when the uploaded agreement was wrong. For recovery of the same signed agreement, restore the signed backup instead of replacing it here.
                          </p>
                          <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                            onChange={event => { setContractFile(event.target.files?.[0] ?? null); setUploadError(null); }}
                            className="block w-full text-sm text-gray-700" />
                          {uploadError && <p role="alert" className="text-sm text-red-700">{uploadError}</p>}
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { if (contractFile) uploadMutation.mutate(); }}
                              disabled={!contractFile || uploadMutation.isPending}
                              className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                              {uploadMutation.isPending ? 'Replacing…' : 'Replace and send for signature'}
                            </button>
                            <button type="button" onClick={() => { setReplaceDocumentOpen(false); setContractFile(null); setUploadError(null); }}
                              disabled={uploadMutation.isPending}
                              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {contract.status === 'SIGNED' || contract.status === 'COMPLETED' ? (
                    <p className="text-sm text-gray-700">
                      Signed by <span className="font-medium">{contract.signedByName}</span>
                      {contract.signedAt && ` on ${new Date(contract.signedAt).toLocaleString()}`}
                    </p>
                  ) : isClient ? (
                    <div className="space-y-3">
                      <p className="text-sm font-medium text-gray-700">Sign this document</p>
                      <input
                        type="text"
                        value={signedByName}
                        onChange={(e) => setSignedByName(e.target.value)}
                        placeholder="Type your full legal name"
                        required
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                      />
                      <label className="flex items-start gap-2 text-sm text-gray-600">
                        <input
                          type="checkbox"
                          checked={signAgreed}
                          onChange={(e) => setSignAgreed(e.target.checked)}
                          className="mt-0.5"
                        />
                        I have reviewed the document above and agree that typing my name constitutes my legal signature.
                      </label>

                      {signAgreed && signedByName && isPdfOrImage && (
                        contractBlob ? (
                          <ContractSigningPad
                            fileBlob={contractBlob}
                            fileName={contract.originalFileName ?? ''}
                            signedByName={signedByName}
                            confirming={signMutation.isPending}
                            onConfirm={(placements) => signMutation.mutate(placements)}
                          />
                        ) : (
                          <p className="text-sm text-gray-500">Loading document...</p>
                        )
                      )}

                      {signAgreed && signedByName && !isPdfOrImage && (
                        <button
                          type="button"
                          onClick={() => signMutation.mutate(undefined)}
                          disabled={signMutation.isPending}
                          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                        >
                          {signMutation.isPending ? 'Signing...' : 'Sign Document'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">Waiting on the client to review and sign.</p>
                  )}
                </div>
              )}
            </div>
          ) : isContinuationStep && trial?.outcome !== 'CONVERTED' ? (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {trial?.outcome === 'DECLINED'
                ? 'This paid-service step is not applicable because the client declined after the trial.'
                : 'This step becomes available only after the client chooses to continue after the trial.'}
            </p>
          ) : isTrialStartedStep ? (
            <div className="space-y-3 border-t border-gray-100 pt-4">
              <div className="rounded-lg bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
                <p className="font-medium">First ad delivery</p>
                {trial?.startedAt && trial.timeZone ? (
                  <p className="mt-1">{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: trial.timeZone }).format(new Date(trial.startedAt))} ({trial.timeZone})</p>
                ) : trial?.startDate ? (
                  <p className="mt-1">{formatDateOnly(trial.startDate)}</p>
                ) : trialErrorStatus === 404 ? (
                  <p className="mt-1">Record the date and time the client’s first ad began delivering.</p>
                ) : trialError ? (
                  <p role="alert" className="mt-1 text-red-700">Could not load the trial start date.</p>
                ) : (
                  <p className="mt-1">Loading the saved trial date…</p>
                )}
                {trial?.outcome === 'CONVERTED' && (
                  <p className="mt-2 font-medium text-emerald-800">Client chose to continue. The first paid-service payment is scheduled from the service start date.</p>
                )}
                {trial?.outcome === 'DECLINED' && (
                  <p className="mt-2 font-medium text-amber-800">Client declined after the trial. No paid-service invoice or sales-closer commission will be created; the media buyer’s ₹2,500 trial payout is recorded separately.</p>
                )}
              </div>
              {canRecordTrialStart && trialErrorStatus !== undefined && trialErrorStatus !== 404 && trialError && (
                <p role="alert" className="text-sm text-red-700">Could not load trial details. Refresh this page before updating the date.</p>
              )}
              {canRecordTrialStart && (trial || trialErrorStatus === 404) && (
                <div className="flex flex-wrap gap-2">
                  {!trial && (
                    <button type="button" onClick={() => { trialStartMutation.reset(); setTrialLaunchFormOpen(true); }} className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800">
                      Record date and complete step
                    </button>
                  )}
                  {trial && !trial.outcome && item.status !== 'DONE' && (
                    <button type="button" onClick={() => statusMutation.mutate('DONE')} disabled={statusMutation.isPending} className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                      {statusMutation.isPending ? 'Updating…' : 'Mark as Done'}
                    </button>
                  )}
                  {trial && !trial.outcome && (
                    <button type="button" onClick={() => { trialStartMutation.reset(); setTrialLaunchFormOpen(true); }} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                      {item.status === 'DONE' ? 'Edit trial start date' : 'Update trial start date'}
                    </button>
                  )}
                </div>
              )}
              {statusMutation.isError && <p role="alert" className="text-sm text-red-700">Could not update this checklist step.</p>}
              {trialStartMutation.isError && <p role="alert" className="text-sm text-red-700">{(trialStartMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not save the trial date and complete this step.'}</p>}
              {trial && trial.outcome == null && trial.daysRemaining > 0 && (
                <p className="text-sm text-gray-600">Continue or Decline will be available after the 15-day trial ends.</p>
              )}
              {trial && trial.outcome == null && trial.daysRemaining === 0 && isAdmin && (
                <div className="rounded-lg border border-gray-200 bg-white p-4">
                  <p className="text-sm font-semibold text-gray-900">Trial review decision</p>
                  <p className="mt-1 text-sm text-gray-600">Choose the client’s decision. If they continue, confirm the paid-service start date. The date saved in Service Tracking is prefilled, and ScaleMint uses it for the first client payment and employee payout entries.</p>
                  <label className="mt-3 block max-w-xs text-xs font-medium text-gray-600">
                    Paid service start date
                    <input
                      type="date"
                      value={paidServiceStartDate}
                      min={paidServiceStartMin}
                      onChange={(event) => {
                        setPaidServiceStartDateTouched(true);
                        setPaidServiceStartDate(event.target.value);
                      }}
                      className="mt-1 min-h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900"
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => trialOutcomeMutation.mutate({ outcome: 'CONVERTED', paidServiceStartDate })} disabled={trialOutcomeMutation.isPending || !paidServiceStartDate} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">
                      {trialOutcomeMutation.isPending ? 'Saving…' : 'Client will continue'}
                    </button>
                    <button type="button" onClick={() => trialOutcomeMutation.mutate({ outcome: 'DECLINED' })} disabled={trialOutcomeMutation.isPending} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                      Client declined
                    </button>
                  </div>
                  {trialOutcomeMutation.isError && <p role="alert" className="mt-2 text-sm text-red-700">{(trialOutcomeMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not save the trial decision.'}</p>}
                </div>
              )}
              {trialLaunchFormOpen && (
                <TrialLaunchDialog
                  key={`${trial?.startedAt ?? 'new'}-${intakeForm?.timeZone ?? ''}`}
                  initialStartedAt={trial?.startedAt ?? null}
                  initialTimeZone={trial?.timeZone ?? intakeForm?.timeZone ?? getBrowserTimezone()}
                  initialEvidence={trial?.launchEvidence ?? null}
                  isPending={trialStartMutation.isPending}
                  errorMessage={trialStartMutation.isError
                    ? (trialStartMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not save the trial date and complete this step.'
                    : null}
                  onClose={() => setTrialLaunchFormOpen(false)}
                  onSubmit={(payload) => trialStartMutation.mutate(payload)}
                />
              )}
            </div>
          ) : isDetailedCheckStep ? (
            <div className="border-t border-gray-100 pt-4">
              {canManageDetailedChecks ? (
                <>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900">{isPreLaunchCheckStep ? 'Launch readiness' : 'Client lead follow-up plan'}</h2>
                      <p className="mt-1 text-xs text-gray-500">Check each item after confirming it with the client.</p>
                    </div>
                    {stepChecks && <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">{stepChecks.filter(check => check.checked).length} / {stepChecks.length}</span>}
                  </div>
                  {stepChecksLoading && <p role="status" className="py-3 text-sm text-gray-500">Loading the detailed checklist…</p>}
                  {stepChecksError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">Couldn’t load these checks. Refresh the popup and try again.</p>}
                  {stepChecks && <div className="space-y-2">
                    {stepChecks.map(check => <label key={check.key} className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors ${check.checked ? 'border-emerald-200 bg-emerald-50/60' : 'border-gray-200 bg-white hover:bg-gray-50'} ${stepCheckMutation.isPending ? 'opacity-70' : ''}`}>
                      <input
                        type="checkbox"
                        checked={check.checked}
                        disabled={stepCheckMutation.isPending}
                        onChange={event => stepCheckMutation.mutate({ checkKey: check.key, checked: event.target.checked })}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-900">{check.label}</span>
                        <span className="mt-1 block text-xs leading-5 text-gray-600">{check.guidance}</span>
                        {check.checked && check.updatedByName && <span className="mt-1 block text-[11px] text-gray-500">Checked by {check.updatedByName}{check.updatedAt ? ` · ${new Date(check.updatedAt).toLocaleString()}` : ''}</span>}
                      </span>
                    </label>)}
                  </div>}
                  {stepCheckMutation.isError && <p role="alert" className="mt-3 text-sm text-red-700">{(stepCheckMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not save this check. Try again.'}</p>}
                  {stepChecks?.every(check => check.checked) && <p className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">All checks are complete. This milestone is marked done.</p>}
                  {stepChecks?.some(check => check.checked) && stepChecks.some(check => !check.checked) && <p className="mt-3 text-xs text-gray-500">The milestone stays pending until every check is complete.</p>}
                </>
              ) : (
                <p className="rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-600">ScaleMint admin or the assigned media buyer is confirming these details.</p>
              )}
            </div>
          ) : canCompleteStep ? (
            <div>
              {isIntakeFormStep && intakeCompletionBlocked && item.status === 'DONE' && (
                <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  This milestone is marked done, but required details are missing. Reopen it, complete the missing details, then mark it done again.
                </p>
              )}
              {isIntakeFormStep && intakeCompletionBlocked && item.status !== 'DONE' && (
                <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Complete and save the required client brief details above before marking this milestone done.
                </p>
              )}
              <button
                type="button"
                onClick={() => statusMutation.mutate(item.status === 'DONE' ? 'PENDING' : 'DONE')}
                disabled={statusMutation.isPending || (intakeCompletionBlocked && item.status !== 'DONE')}
                className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
                  item.status === 'DONE' ? 'bg-gray-600 hover:bg-gray-700' : 'bg-gray-900 hover:bg-gray-800'
                }`}
              >
                {statusMutation.isPending
                  ? 'Updating...'
                  : item.status === 'DONE'
                    ? 'Mark as Pending'
                    : 'Mark as Done'}
              </button>
              {statusMutation.isError && <p role="alert" className="mt-2 text-sm text-red-700">{(statusMutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Could not update this checklist step.'}</p>}
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              {isClientConfirmationStep ? 'The client must complete this confirmation.' : item.responsibleParty === 'EMPLOYEE' ? 'The assigned employee must complete this step.' : 'Only ScaleMint admin can update this step\'s status.'}
            </p>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
