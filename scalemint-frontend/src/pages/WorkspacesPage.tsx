import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { CreateWorkspaceInput, Workspace } from '../types/workspace';
import { CURRENCIES, CURRENCY_LABELS, type Currency } from '../lib/currency';
import { TIMEZONE_GROUPS, timezoneLabel } from '../lib/timezone';

const DEFAULT_CURRENCY_BY_COUNTRY: Record<string, Currency> = {
  US: 'USD',
  UK: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  IN: 'INR',
};
const COUNTRY_REGION: Record<string, string> = {
  US: 'United States', UK: 'United Kingdom', CA: 'Canada', AU: 'Australia', IN: 'India',
};
const COUNTRY_TIMEZONES: Record<string, string[]> = Object.fromEntries(
  Object.entries(COUNTRY_REGION).map(([country, region]) => [
    country,
    TIMEZONE_GROUPS.find((group) => group.region === region)?.zones.map((zone) => zone.value) ?? [],
  ])
);

async function fetchWorkspaces(): Promise<Workspace[]> {
  return getAll('/workspaces');
}

async function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  const response = await api.post('/workspaces', input);
  return response.data;
}

const CAN_CREATE_WORKSPACE_ROLES = ['ADMIN'];
const EMPLOYEE_ROLES = ['SALES_CLOSER', 'ACCOUNT_MANAGER', 'MEDIA_BUYER', 'DEVELOPER', 'DESIGNER', 'CUSTOM_EMPLOYEE'];

function formatCreatedDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

export function WorkspacesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = !!user?.role && CAN_CREATE_WORKSPACE_ROLES.includes(user.role);

  const { data: workspaces, isLoading, error } = useQuery({
    queryKey: ['workspaces'],
    queryFn: fetchWorkspaces,
    enabled: canCreate,
  });

  const [businessName, setBusinessName] = useState('');
  const [country, setCountry] = useState('US');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [timeZone, setTimeZone] = useState('America/New_York');
  const [clientSettingsConfirmed, setClientSettingsConfirmed] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [clientPassword, setClientPassword] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const createWorkspaceMutation = useMutation({ mutationFn: createWorkspace });

  // Keep hooks unconditional across role changes; the workspace query is enabled only
  // for admins, while other roles are routed to their relevant landing page below.
  // A client only ever has one workspace - take them straight there,
  // never show them an admin-style list of "Prospects & Clients".
  if (user?.role === 'CLIENT') {
    if (user.workspaceId) {
      return <Navigate to={`/workspaces/${user.workspaceId}`} replace />;
    }
    return (
      <p className="text-sm text-gray-500">
        Your account isn't linked to a workspace yet. Contact ScaleMint support.
      </p>
    );
  }

  if (user?.role === 'CLIENT_TEAM_MEMBER') {
    return user.workspaceId
      ? <Navigate to={`/workspaces/${user.workspaceId}/leads`} replace />
      : <p className="text-sm text-gray-500">Your account isn’t linked to a client workspace. Contact your client administrator.</p>;
  }

  // Employees get their own dashboard (clients, salary, payouts) instead of the
  // admin-style CRM list, and never see workspace-creation controls.
  if (user?.role && EMPLOYEE_ROLES.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  function resetForm() {
    setBusinessName('');
    setCountry('US');
    setCurrency('USD');
    setTimeZone('America/New_York');
    setClientSettingsConfirmed(false);
    setContactName('');
    setContactEmail('');
    setClientPassword('');
    setFormOpen(false);
    setFormError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (clientPassword && !contactEmail) {
      setFormError('A contact email is required to set a client login password');
      return;
    }
    if (!clientSettingsConfirmed) {
      setFormError('Confirm the client’s billing currency and time zone before creating the workspace');
      return;
    }

    setIsSubmitting(true);
    try {
      await createWorkspaceMutation.mutateAsync({
        businessName,
        country,
        currency,
        timeZone,
        contactName: contactName || undefined,
        contactEmail: contactEmail || undefined,
        clientLoginPassword: clientPassword || undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      if (clientPassword) {
        queryClient.invalidateQueries({ queryKey: ['clients'] });
      }

      resetForm();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      setFormError(axiosErr.response?.data?.error || 'Could not create workspace');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Prospects & Clients</h1>
        {canCreate && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="min-h-11 shrink-0 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
          >
            {formOpen ? 'Cancel' : 'New Workspace'}
          </button>
        )}
      </div>

      {formOpen && canCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-4" role="presentation">
        <form
          onSubmit={handleSubmit}
          autoComplete="on"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-workspace-title"
          className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 shadow-2xl"
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id="new-workspace-title" className="text-lg font-semibold text-gray-900">New workspace</h2>
              <p className="mt-1 text-sm text-gray-500">Add the client workspace and confirm their billing and local time settings.</p>
            </div>
            <button type="button" onClick={resetForm} className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900">
              Close
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Business name
              </label>
              <input
                type="text"
                name="organization"
                autoComplete="organization"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Country
              </label>
              <select
                value={country}
                onChange={(e) => {
                  const newCountry = e.target.value;
                  setCountry(newCountry);
                  setCurrency(DEFAULT_CURRENCY_BY_COUNTRY[newCountry] ?? 'USD');
                  setTimeZone(COUNTRY_TIMEZONES[newCountry]?.[0] ?? 'Asia/Kolkata');
                  setClientSettingsConfirmed(false);
                }}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              >
                <option value="US">United States</option>
                <option value="UK">United Kingdom</option>
                <option value="CA">Canada</option>
                <option value="AU">Australia</option>
                <option value="IN">India</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Billing currency
              </label>
              <select
                value={currency}
                onChange={(e) => { setCurrency(e.target.value as Currency); setClientSettingsConfirmed(false); }}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Client time zone</label>
              <select
                value={timeZone}
                onChange={(e) => { setTimeZone(e.target.value); setClientSettingsConfirmed(false); }}
                required
                className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
              >
                {(COUNTRY_TIMEZONES[country] ?? []).map((zone) => (
                  <option key={zone} value={zone}>{timezoneLabel(zone)}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="mt-2 text-xs text-gray-500">Confirm the client’s billing currency and local time zone. Trial and service dates use this time zone.</p>
          <label className="mt-2 flex items-start gap-2 text-xs text-gray-700">
            <input
              type="checkbox"
              checked={clientSettingsConfirmed}
              onChange={(e) => setClientSettingsConfirmed(e.target.checked)}
              required
              className="mt-0.5"
            />
            I confirmed {currency} and {timezoneLabel(timeZone)} with the client.
          </label>

          <div className="mt-3 border-t border-gray-100 pt-3">
            <p className="mb-2 text-xs font-medium text-gray-500">
              Client login (optional — set a password now instead of creating it separately later)
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[160px]">
                <label className="mb-1 block text-sm font-medium text-gray-700">Contact name</label>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="mb-1 block text-sm font-medium text-gray-700">Contact email</label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  onInput={(e) => setContactEmail(e.currentTarget.value)}
                  onBlur={(e) => setContactEmail(e.currentTarget.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="mb-1 block text-sm font-medium text-gray-700">Login password</label>
                <input
                  type="password"
                  name="new-password"
                  autoComplete="new-password"
                  value={clientPassword}
                  onChange={(e) => setClientPassword(e.target.value)}
                  placeholder="Leave blank to skip"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {isSubmitting ? 'Creating...' : 'Create'}
            </button>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </div>
        </form>
        </div>
      )}

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}
      {error && <p className="text-sm text-red-600">Failed to load workspaces.</p>}

      {workspaces && workspaces.length === 0 && (
        <p className="text-sm text-gray-500">No workspaces yet.</p>
      )}

      {workspaces && workspaces.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Business</th>
                <th className="px-4 py-3 font-medium">Country</th>
                <th className="px-4 py-3 font-medium">Industry</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {workspaces.map((workspace) => (
                <tr
                  key={workspace.id}
                  className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50"
                >
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <Link to={`/workspaces/${workspace.id}`} className="block hover:underline">
                      {workspace.businessName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{workspace.country}</td>
                  <td className="px-4 py-3 text-gray-600">{workspace.industry}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
                      {workspace.lifecycleStage}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {formatCreatedDate(workspace.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
