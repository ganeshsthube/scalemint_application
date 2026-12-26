import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

type Member = { id: string; name: string; email: string; role: string; active: boolean; primary: boolean; createdAt: string | null };
type Invitation = { id: string; name: string; email: string; expiresAt: string; createdAt: string; inviteUrl?: string | null };
type Team = { members: Member[]; pendingInvitations: Invitation[] };
type CreatedMember = { member: Member; initialPassword: string };
type ApiError = { message?: string; response?: { status?: number; data?: { error?: string; message?: string } } };

export function ClientTeamManager({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [passwordMode, setPasswordMode] = useState<'generated' | 'custom'>('generated');
  const [initialPassword, setInitialPassword] = useState('');
  const [error, setError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<CreatedMember | null>(null);
  const [credentialsCopied, setCredentialsCopied] = useState(false);
  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: ['client-team', workspaceId],
    queryFn: async () => (await api.get<Team>(`/workspaces/${workspaceId}/client-team`)).data,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['client-team', workspaceId] });
  const createMember = useMutation({
    mutationFn: async () => (await api.post<CreatedMember>(`/workspaces/${workspaceId}/client-team/members`, {
      name, email, initialPassword: passwordMode === 'custom' ? initialPassword : null,
    })).data,
    onSuccess: (created) => {
      setCreatedCredentials(created); setCredentialsCopied(false); setName(''); setEmail(''); setInitialPassword(''); setError('');
      return refresh();
    },
    onError: (e: unknown) => setError((e as { response?: { data?: { error?: string } } }).response?.data?.error || 'Could not create this lead team account.'),
  });
  const setEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.patch(`/workspaces/${workspaceId}/client-team/${id}`, { enabled }),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/workspaces/${workspaceId}/client-team/invitations/${id}`),
    onSuccess: refresh,
  });
  const loadErrorDetails = loadError as ApiError | null;
  const loadErrorMessage = loadErrorDetails?.response?.data?.error
    || loadErrorDetails?.response?.data?.message
    || loadErrorDetails?.message;
  function submit(e: FormEvent) { e.preventDefault(); setError(''); createMember.mutate(); }
  async function copyCredentials() {
    const text = `ScaleMint lead access\nEmail: ${createdCredentials?.member.email}\nTemporary password: ${createdCredentials?.initialPassword}`;
    try { await navigator.clipboard.writeText(text); setCredentialsCopied(true); }
    catch { setError('Could not copy automatically. Select and copy the credentials below.'); }
  }

  return <section className="mb-8 rounded-xl border border-gray-200 bg-white p-5">
    <div className="mb-4">
      <h2 className="text-base font-semibold text-gray-900">Client lead team</h2>
      <p className="mt-1 text-sm text-gray-500">Create a login for someone who handles leads for this client. Their access is limited to this workspace's leads.</p>
    </div>
    <form onSubmit={submit} autoComplete="on" className="mb-5 grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-medium text-gray-600">Name<input required name="name" autoComplete="name" maxLength={120} value={name} onChange={e => setName(e.target.value)} onInput={e => setName(e.currentTarget.value)} onBlur={e => setName(e.currentTarget.value)} className="mt-1 min-h-10 w-full rounded-md border border-gray-300 px-3 text-sm" /></label>
      <label className="text-xs font-medium text-gray-600">Email<input required name="email" type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} onInput={e => setEmail(e.currentTarget.value)} onBlur={e => setEmail(e.currentTarget.value)} className="mt-1 min-h-10 w-full rounded-md border border-gray-300 px-3 text-sm" /></label>
      <fieldset className="rounded-lg border border-gray-200 p-3 sm:col-span-2">
        <legend className="px-1 text-xs font-medium text-gray-600">First login password</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-700">
          <label className="inline-flex items-center gap-2"><input type="radio" checked={passwordMode === 'generated'} onChange={() => setPasswordMode('generated')} />Generate a unique temporary password</label>
          <label className="inline-flex items-center gap-2"><input type="radio" checked={passwordMode === 'custom'} onChange={() => setPasswordMode('custom')} />Set password now</label>
        </div>
        {passwordMode === 'custom' && <label className="mt-3 block max-w-md text-xs font-medium text-gray-600">Initial password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={initialPassword} onChange={e => setInitialPassword(e.target.value)} className="mt-1 min-h-10 w-full rounded-md border border-gray-300 px-3 text-sm" /></label>}
      </fieldset>
      <div className="sm:col-span-2"><button disabled={createMember.isPending} className="rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50">{createMember.isPending ? 'Creating account...' : 'Create lead account'}</button></div>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
    </form>
    {createdCredentials && <div className="mb-5 rounded-lg border border-teal-200 bg-teal-50 p-3">
      <p className="text-sm font-medium text-teal-900">Account created for {createdCredentials.member.name}</p>
      <p className="mt-1 text-xs text-teal-800">Share these credentials directly with the teammate. The password is shown only now; save it before leaving this page. They can sign in at the ScaleMint login page.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-xs text-teal-900">Email<input readOnly value={createdCredentials.member.email} onFocus={e => e.currentTarget.select()} className="mt-1 w-full rounded-md border border-teal-200 bg-white px-2 py-2 text-xs text-gray-700" /></label>
        <label className="text-xs text-teal-900">Temporary password<input readOnly value={createdCredentials.initialPassword} onFocus={e => e.currentTarget.select()} className="mt-1 w-full rounded-md border border-teal-200 bg-white px-2 py-2 font-mono text-xs text-gray-700" /></label>
        <button type="button" onClick={copyCredentials} className="self-end rounded-md border border-teal-300 bg-white px-3 py-2 text-xs font-medium text-teal-900">{credentialsCopied ? 'Copied' : 'Copy credentials'}</button>
      </div>
    </div>}
    {isLoading && <p className="text-sm text-gray-500">Loading client team...</p>}
    {isError && <p role="alert" className="text-sm text-red-600">Could not load client team{loadErrorDetails?.response?.status ? ` (HTTP ${loadErrorDetails.response.status})` : ''}{loadErrorMessage ? `: ${loadErrorMessage}` : '. Refresh this workspace and try again.'}</p>}
    {data && <div className="divide-y divide-gray-100">
      {data.members.map(member => <div key={member.id} className="flex items-center justify-between gap-4 py-3">
        <div><p className="text-sm font-medium text-gray-900">{member.name} {member.primary && <span className="ml-1 text-xs text-gray-500">(client admin)</span>}</p><p className="text-xs text-gray-500">{member.email} · {member.role}</p></div>
        {!member.primary && <div className="flex items-center gap-3"><span className={`text-xs ${member.active ? 'text-emerald-700' : 'text-gray-500'}`}>{member.active ? 'Active' : 'Inactive'}</span><button type="button" disabled={setEnabled.isPending} onClick={() => setEnabled.mutate({ id: member.id, enabled: !member.active })} className="text-sm font-medium text-gray-700 hover:text-gray-950">{member.active ? 'Deactivate' : 'Reactivate'}</button></div>}
      </div>)}
      {data.pendingInvitations.map(invite => <div key={invite.id} className="flex items-center justify-between gap-4 py-3">
        <div><p className="text-sm font-medium text-gray-800">{invite.name} <span className="text-xs text-amber-700">· Legacy invitation pending</span></p><p className="text-xs text-gray-500">{invite.email} · Expires {new Date(invite.expiresAt).toLocaleDateString()}</p></div>
        <button type="button" disabled={revoke.isPending} onClick={() => revoke.mutate(invite.id)} className="text-sm text-gray-500 hover:text-red-700">Revoke</button>
      </div>)}
      {data.members.length === 1 && data.pendingInvitations.length === 0 && <p className="py-3 text-sm text-gray-500">No client teammates yet.</p>}
    </div>}
  </section>;
}
