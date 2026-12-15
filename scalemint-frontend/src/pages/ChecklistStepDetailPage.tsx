import { useState, type FormEvent } from 'react';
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
import type { ChecklistItem, ItemStatus } from '../types/checklist';
import type { Contract, ContractType } from '../types/contract';

async function fetchChecklist(workspaceId: string): Promise<ChecklistItem[]> {
  return getAll(`/workspaces/${workspaceId}/checklist`);
}

async function updateStatus(itemId: string, status: ItemStatus): Promise<ChecklistItem> {
  const response = await api.patch(`/checklist/${itemId}/status`, { status });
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

async function viewContractFile(contractId: string) {
  const blob = await fetchContractBlob(contractId);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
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
  const [trialLaunchFormOpen, setTrialLaunchFormOpen] = useState(false);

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
  const isContinuationStep = item?.itemName === 'Partnership contract signed' || item?.itemName === 'First month payment received';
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
  const trialErrorStatus = (trialError as { response?: { status?: number } } | null)?.response?.status;

  const { data: intakeForm } = useQuery({
    queryKey: ['intake-form', id],
    queryFn: async () => (await api.get<{ timeZone?: string | null }>(`/workspaces/${id}/intake-form`)).data,
    enabled: !!id && isTrialStartedStep && (isAdmin || user?.role === 'MEDIA_BUYER'),
    retry: false,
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

  const trialOutcomeMutation = useMutation({
    mutationFn: async (outcome: 'CONVERTED' | 'DECLINED') =>
      (await api.patch<TrialInfo>(`/workspaces/${id}/trial/outcome`, { outcome })).data,
    onSuccess: (savedTrial) => {
      queryClient.setQueryData(['trial', id], savedTrial);
      queryClient.invalidateQueries({ queryKey: ['trial', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      queryClient.invalidateQueries({ queryKey: ['workspace-lifecycle-history', id] });
      queryClient.invalidateQueries({ queryKey: ['client-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['payouts', 'workspace', id] });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: () =>
      uploadContract(id!, { checklistItemId: itemId!, contractType, file: contractFile! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract', itemId] });
      setContractFile(null);
      setUploadError(null);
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
                item.status === 'DONE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {item.status}
            </span>
            {isModal && <button type="button" onClick={props.onClose} aria-label="Close milestone" className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">×</button>}
            </div>
          </div>

          <dl className="mb-6 space-y-2 text-sm">
            <div className="flex justify-between border-b border-gray-100 py-2">
              <dt className="text-gray-500">Responsible party</dt>
              <dd className="font-medium text-gray-900">{partyLabels[item.responsibleParty]}</dd>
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
                    onClick={() => viewContractFile(contract.id)}
                    className="mb-4 rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    View Document
                  </button>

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
                  <p className="mt-1 text-sm text-gray-600">Choose what the client decided. Continuing creates the first paid-service payment; declining records the trial payout and closes the paid-service path.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => trialOutcomeMutation.mutate('CONVERTED')} disabled={trialOutcomeMutation.isPending} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">
                      {trialOutcomeMutation.isPending ? 'Saving…' : 'Client will continue'}
                    </button>
                    <button type="button" onClick={() => trialOutcomeMutation.mutate('DECLINED')} disabled={trialOutcomeMutation.isPending} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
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
          ) : canCompleteStep ? (
            <div>
              <button
                type="button"
                onClick={() => statusMutation.mutate(item.status === 'DONE' ? 'PENDING' : 'DONE')}
                disabled={statusMutation.isPending}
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
