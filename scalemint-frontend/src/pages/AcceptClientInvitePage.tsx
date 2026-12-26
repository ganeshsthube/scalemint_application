import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

type InviteDetails = { name: string; email: string; workspaceName: string; expiresAt: string };

export function AcceptClientInvitePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (token) api.post('/public/client-team-invitations/inspect', { token }).then(r => { if (active) setDetails(r.data); })
      .catch(() => { if (active) setError('This invitation is invalid, expired, or already used. Ask the client admin to send a new one.'); });
    else setError('Invitation link is missing its token.');
    return () => { active = false; };
  }, [token]);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    if (password !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.post('/public/client-team-invitations/accept', { token, password });
      navigate('/login?invite=accepted', { replace: true });
    } catch (e: unknown) {
      setError((e as { response?: { data?: { error?: string } } }).response?.data?.error || 'Could not accept the invitation. Request a new invite and try again.');
    } finally { setBusy(false); }
  }
  return <main className="flex min-h-svh items-center justify-center bg-gray-50 px-4 py-10">
    <section className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-7 shadow-sm">
      <p className="text-sm font-semibold text-gray-900">ScaleMint</p>
      <h1 className="mt-5 text-xl font-semibold text-gray-900">Join your client’s lead team</h1>
      {details ? <>
        <p className="mt-2 text-sm text-gray-600">{details.name}, you’re invited to manage leads for <strong>{details.workspaceName}</strong>.</p>
        <p className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700">{details.email}</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm font-medium text-gray-700">Create password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} className="mt-1 min-h-10 w-full rounded-md border border-gray-300 px-3" /></label>
          <label className="block text-sm font-medium text-gray-700">Confirm password<input type="password" minLength={8} maxLength={128} autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-1 min-h-10 w-full rounded-md border border-gray-300 px-3" /></label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="w-full rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Creating access…' : 'Create account'}</button>
        </form>
      </> : <p role={error ? 'alert' : 'status'} className={`mt-4 text-sm ${error ? 'text-red-600' : 'text-gray-500'}`}>{error || 'Checking invitation…'}</p>}
      <p className="mt-5 text-sm text-gray-500">Already have access? <Link to="/login" className="font-medium text-gray-900 underline">Log in</Link></p>
    </section>
  </main>;
}
