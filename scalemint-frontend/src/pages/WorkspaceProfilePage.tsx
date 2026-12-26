import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { UpdateWorkspaceProfileInput, Workspace } from '../types/workspace';
import type { ClientAccount } from '../types/client';
import { CURRENCIES, CURRENCY_LABELS, type Currency } from '../lib/currency';
import { ALL_TIMEZONES, timezoneLabel } from '../lib/timezone';

async function fetchWorkspace(id: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${id}`);
  return response.data;
}

async function updateWorkspaceProfile(id: string, input: UpdateWorkspaceProfileInput): Promise<Workspace> {
  const response = await api.patch(`/workspaces/${id}`, input);
  return response.data;
}

async function deleteWorkspace(id: string): Promise<void> {
  await api.delete(`/workspaces/${id}`);
}

async function fetchClientLogin(id: string): Promise<ClientAccount> {
  const response = await api.get(`/workspaces/${id}/client-user`);
  return response.data;
}

async function resetClientPassword(id: string, newPassword: string): Promise<void> {
  await api.patch(`/workspaces/${id}/client-user/password`, { newPassword });
}

async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.patch('/profile/me/password', { currentPassword, newPassword });
}

export function WorkspaceProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isClient = user?.role === 'CLIENT';
  const queryClient = useQueryClient();

  const [businessName, setBusinessName] = useState('');
  const [country, setCountry] = useState('');
  const [industry, setIndustry] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [timeZone, setTimeZone] = useState('America/New_York');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [source, setSource] = useState('');
  const [infoSaved, setInfoSaved] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const { data: workspace, isLoading, isError, refetch } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });

  const { data: clientLogin, isError: clientLoginMissing } = useQuery({
    queryKey: ['client-login', id],
    queryFn: () => fetchClientLogin(id!),
    enabled: !!id && isAdmin,
    retry: false,
  });

  useEffect(() => {
    if (workspace) {
      setBusinessName(workspace.businessName);
      setCountry(workspace.country);
      setIndustry(workspace.industry);
      setCurrency(workspace.currency);
      setTimeZone(workspace.timeZone ?? 'America/New_York');
      setContactName(workspace.contactName ?? '');
      setContactEmail(workspace.contactEmail ?? '');
      setContactPhone(workspace.contactPhone ?? '');
      setSource(workspace.source ?? '');
    }
  }, [workspace]);

  const infoMutation = useMutation({
    mutationFn: () =>
      updateWorkspaceProfile(id!, { businessName, country, timeZone, industry, currency, contactName, contactEmail, contactPhone, source }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', id] });
      setInfoSaved(true);
      setTimeout(() => setInfoSaved(false), 2500);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorkspace(id!),
    onSuccess: () => {
      navigate('/workspaces');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => resetClientPassword(id!, newPassword),
    onSuccess: () => {
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2500);
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setPasswordError(message || 'Could not reset password.');
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () => changeMyPassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2500);
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setPasswordError(message || 'Could not change password.');
    },
  });

  function handleInfoSubmit(e: FormEvent) {
    e.preventDefault();
    if (businessName.trim()) infoMutation.mutate();
  }

  function handleDelete() {
    const confirmed = window.confirm(
      `Delete "${workspace?.businessName}"? This permanently removes all of its leads, meetings, contracts, payouts, and the client's login. This cannot be undone.`
    );
    if (confirmed) deleteMutation.mutate();
  }

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (isAdmin) {
      resetPasswordMutation.mutate();
    } else {
      changePasswordMutation.mutate();
    }
  }

  const passwordMutation = isAdmin ? resetPasswordMutation : changePasswordMutation;

  return (
    <div className="max-w-xl">
      <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back
      </Link>

      <h1 className="mb-6 text-xl font-semibold text-gray-900">Workspace Profile</h1>

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}

      {isError && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="mb-2">Couldn't load this workspace. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {workspace && (
        <>
          {isAdmin ? (
            <form onSubmit={handleInfoSubmit} autoComplete="on" className="mb-8 space-y-3 rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Business Info</p>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Business name</label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    required
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Industry</label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Billing currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {CURRENCY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Client time zone</label>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  required
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                >
                  {ALL_TIMEZONES.map((zone) => (
                    <option key={zone.value} value={zone.value}>{timezoneLabel(zone.value)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Contact name</label>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Contact email</label>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    onInput={(e) => setContactEmail(e.currentTarget.value)}
                    onBlur={(e) => setContactEmail(e.currentTarget.value)}
                    placeholder="Used for lead notifications"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Contact phone</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Source</label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g. Referral, Cold outreach"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={infoMutation.isPending || !businessName.trim()}
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {infoMutation.isPending ? 'Saving...' : 'Save'}
                </button>
                {infoSaved && <span className="text-xs text-green-700">Saved.</span>}
              </div>
            </form>
          ) : (
            <div className="mb-8 rounded-lg border border-gray-200 bg-white p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Business Info</p>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-gray-500">Business name</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{workspace.businessName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Contact email</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">{workspace.contactEmail ?? '—'}</dd>
                </div>
              </dl>
            </div>
          )}

          {isAdmin && (
            <div className="mb-8 rounded-lg border border-gray-200 bg-white p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Client Login</p>
              {clientLoginMissing && !clientLogin ? (
                <p className="text-sm text-gray-500">
                  No client login yet.{' '}
                  <Link to="/accounts" className="underline">
                    Create one from Accounts
                  </Link>
                  .
                </p>
              ) : (
                <p className="text-sm text-gray-700">
                  <span className="font-medium text-gray-900">{clientLogin?.name || '—'}</span> · {clientLogin?.email}
                </p>
              )}
            </div>
          )}

          {(isAdmin ? clientLogin : isClient) && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {isAdmin ? 'Reset Client Password' : 'Change Password'}
              </p>
              {!isAdmin && (
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Current password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs text-gray-500">New password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Confirm new password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              {passwordError && <p className="text-xs text-red-600">{passwordError}</p>}
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={
                    passwordMutation.isPending ||
                    !newPassword ||
                    !confirmPassword ||
                    (!isAdmin && !currentPassword)
                  }
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {passwordMutation.isPending ? 'Saving...' : isAdmin ? 'Reset Password' : 'Change Password'}
                </button>
                {passwordSaved && <span className="text-xs text-green-700">Password updated.</span>}
              </div>
            </form>
          )}

          {isAdmin && (
            <div className="mt-8 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-red-700">Danger Zone</p>
              <p className="mb-3 text-sm text-red-700">
                Permanently deletes this workspace and everything tied to it - leads, meetings, contracts,
                payouts, and the client's login. This cannot be undone.
              </p>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Workspace'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
