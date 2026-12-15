import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { UpcomingMeetingsButton } from '../components/UpcomingMeetingsButton';
import type { Employee, Assignment } from '../types/employee';
import type { Payout } from '../types/payout';
import { formatDateOnly } from '../lib/dates';
import { formatMoney, type Currency } from '../lib/currency';

async function fetchMyProfile(employeeId: string): Promise<Employee> {
  const response = await api.get(`/employees/${employeeId}`);
  return response.data;
}

async function fetchMyAssignments(employeeId: string): Promise<Assignment[]> {
  return getAll(`/employees/${employeeId}/assignments`);
}

async function fetchMyPayouts(employeeId: string): Promise<Payout[]> {
  return getAll(`/employees/${employeeId}/payouts`);
}

function formatSalary(salary: number | null, currency: Employee['currency']): string {
  if (salary == null) return 'Not set';
  return `${formatMoney(salary, currency ?? 'INR')} / month`;
}

function payoutRoleLabel(payout: Payout): string {
  const role = payout.roleName || payout.role.replace(/_/g, ' ');
  const component = {
    CONFIGURED: 'Configured payout',
    TRIAL_DECLINE: 'Trial decline compensation',
    MEDIA_BUYER_BASE: 'Media buyer base compensation',
    MEDIA_BUYER_FIRST_MONTH_COMPENSATION: 'Media buyer first-month compensation',
    MEDIA_BUYER_THIRD_MONTH_COMPENSATION: 'Media buyer third-month compensation',
    MEDIA_BUYER_LATER_MONTH_SALARY: 'Media buyer salary',
    SALES_CLOSER_COMMISSION: 'Sales closer commission',
  }[payout.component];
  if (component) return `${component}${payout.serviceMonthNumber != null ? ` · Month ${payout.serviceMonthNumber}` : ''}`;
  return payout.serviceMonthNumber != null ? `${role} – Month ${payout.serviceMonthNumber}` : role;
}

export function EmployeeDashboardPage() {
  const { user } = useAuth();
  const employeeId = user?.userId;

  const { data: profile } = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: () => fetchMyProfile(employeeId!),
    enabled: !!employeeId,
  });

  const { data: assignments, isLoading: assignmentsLoading } = useQuery({
    queryKey: ['employee-assignments', employeeId],
    queryFn: () => fetchMyAssignments(employeeId!),
    enabled: !!employeeId,
  });

  const { data: payouts } = useQuery({
    queryKey: ['payouts', 'employee', employeeId],
    queryFn: () => fetchMyPayouts(employeeId!),
    enabled: !!employeeId,
  });

  if (!employeeId) {
    return (
      <p className="text-sm text-gray-500">
        Your session is missing some details — please log out and log back in.
      </p>
    );
  }

  const pending = payouts?.filter((p) => p.status === 'PENDING') ?? [];
  // Grouped by currency, not summed across - a USD payout and an INR payout can't be added
  // into one meaningful number, since each payout's currency comes from its own client.
  const pendingTotals = new Map<Currency, number>();
  pending.forEach((p) => {
    pendingTotals.set(p.currency, (pendingTotals.get(p.currency) ?? 0) + p.amount);
  });

  return (
    <div>
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            Welcome back{profile?.name ? `, ${profile.name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-gray-500">Here's what's on your plate at ScaleMint.</p>
        </div>
        <UpcomingMeetingsButton />
      </div>

      <div className="mb-8 rounded-lg border border-gray-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Profile</p>
        <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-gray-500">Role</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">
              {profile?.role.replace('_', ' ') ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Email</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Salary</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">{formatSalary(profile?.salary ?? null, profile?.currency ?? 'INR')}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Time zone</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.timeZone ?? 'Asia/Kolkata'}</dd>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">My Clients</h2>
        {assignmentsLoading && <p className="text-sm text-gray-500">Loading...</p>}
        {assignments && assignments.length === 0 && (
          <p className="text-sm text-gray-500">You're not assigned to any clients yet.</p>
        )}
        {assignments && assignments.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Your Role</th>
                  <th className="px-4 py-3 font-medium">Since</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <Link to={`/workspaces/${a.workspaceId}`} className="hover:underline">
                        {a.workspaceName}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
                        {a.roleName || a.role.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{new Date(a.assignedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">My Payouts</h2>
          {pendingTotals.size > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
              {Array.from(pendingTotals.entries())
                .map(([cur, amt]) => `${formatMoney(amt, cur)} pending`)
                .join(', ')}
            </span>
          )}
        </div>
        {payouts && payouts.length === 0 && <p className="text-sm text-gray-500">No payouts yet.</p>}
        {payouts && payouts.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <Link to={`/workspaces/${payout.workspaceId}`} className="hover:underline">
                        {payout.workspaceName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{payoutRoleLabel(payout)}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{formatMoney(payout.amount, payout.currency)}</td>
                    <td className="px-4 py-3 text-gray-500">{formatDateOnly(payout.dueDate)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${
                          payout.status === 'PAID' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {payout.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
