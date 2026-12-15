import { useState, type FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Employee, Assignment, EmployeeRole } from '../types/employee';
import type { Workspace } from '../types/workspace';
import type { Payout } from '../types/payout';
import { formatDateOnly } from '../lib/dates';
import { formatMoney } from '../lib/currency';

async function fetchEmployee(id: string): Promise<Employee> {
  const response = await api.get(`/employees/${id}`);
  return response.data;
}

async function fetchAssignmentsForEmployee(id: string): Promise<Assignment[]> {
  return getAll(`/employees/${id}/assignments`);
}

async function fetchWorkspaces(): Promise<Workspace[]> {
  return getAll('/workspaces');
}

async function createAssignment(workspaceId: string, employeeId: string, role: EmployeeRole): Promise<Assignment> {
  const response = await api.post(`/workspaces/${workspaceId}/assignments`, { employeeId, role });
  return response.data;
}

async function deleteAssignment(assignmentId: string): Promise<void> {
  await api.delete(`/assignments/${assignmentId}`);
}

async function updateSalary(id: string, salary: number | null): Promise<Employee> {
  const response = await api.patch(`/employees/${id}/salary`, { salary });
  return response.data;
}

async function resetEmployeePassword(id: string, newPassword: string): Promise<void> {
  await api.patch(`/employees/${id}/password`, { newPassword });
}

function formatSalary(salary: number | null, currency: Employee['currency']): string {
  if (salary == null) return 'Not set';
  return `${formatMoney(salary, currency ?? 'INR')} / month`;
}

async function fetchPayoutsForEmployee(id: string): Promise<Payout[]> {
  return getAll(`/employees/${id}/payouts`);
}

async function updatePayoutStatus(payoutId: string, status: 'PENDING' | 'PAID'): Promise<Payout> {
  const response = await api.patch(`/payouts/${payoutId}/status`, { status });
  return response.data;
}

async function cancelPayout(payoutId: string): Promise<void> {
  await api.delete(`/payouts/${payoutId}`);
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

export function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [formOpen, setFormOpen] = useState(false);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [salaryFormOpen, setSalaryFormOpen] = useState(false);
  const [salaryInput, setSalaryInput] = useState('');
  const [resetFormOpen, setResetFormOpen] = useState(false);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSaved, setResetSaved] = useState(false);

  const { data: employee } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => fetchEmployee(id!),
    enabled: !!id,
  });

  const { data: assignments } = useQuery({
    queryKey: ['employee-assignments', id],
    queryFn: () => fetchAssignmentsForEmployee(id!),
    enabled: !!id,
  });

  const { data: workspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: fetchWorkspaces,
  });

  const { data: payouts } = useQuery({
    queryKey: ['payouts', 'employee', id],
    queryFn: () => fetchPayoutsForEmployee(id!),
    enabled: !!id,
  });

  const assignMutation = useMutation({
    mutationFn: () => createAssignment(selectedWorkspaceId, id!, employee!.role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee-assignments', id] });
      setFormOpen(false);
      setSelectedWorkspaceId('');
    },
  });

  const unassignMutation = useMutation({
    mutationFn: (assignmentId: string) => deleteAssignment(assignmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee-assignments', id] });
    },
  });

  const salaryMutation = useMutation({
    mutationFn: (salary: number | null) => updateSalary(id!, salary),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', id] });
      setSalaryFormOpen(false);
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => resetEmployeePassword(id!, resetPasswordInput),
    onSuccess: () => {
      setResetPasswordInput('');
      setResetError(null);
      setResetFormOpen(false);
      setResetSaved(true);
      setTimeout(() => setResetSaved(false), 2500);
    },
    onError: () => {
      setResetError('Password must be at least 8 characters.');
    },
  });

  const payoutStatusMutation = useMutation({
    mutationFn: (payout: Payout) => updatePayoutStatus(payout.id, payout.status === 'PAID' ? 'PENDING' : 'PAID'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payouts', 'employee', id] });
    },
  });

  const payoutCancelMutation = useMutation({
    mutationFn: (payoutId: string) => cancelPayout(payoutId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payouts', 'employee', id] });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedWorkspaceId) return;
    assignMutation.mutate();
  }

  function handleSalarySubmit(e: FormEvent) {
    e.preventDefault();
    salaryMutation.mutate(salaryInput === '' ? null : Number(salaryInput));
  }

  function openSalaryForm() {
    setSalaryInput(employee?.salary != null ? String(employee.salary) : '');
    setSalaryFormOpen(true);
  }

  function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    if (resetPasswordInput.length < 8) {
      setResetError('Password must be at least 8 characters.');
      return;
    }
    resetPasswordMutation.mutate();
  }

  const assignedWorkspaceIds = new Set(assignments?.map((a) => a.workspaceId));
  const availableWorkspaces = workspaces?.filter((w) => !assignedWorkspaceIds.has(w.id)) ?? [];

  return (
    <div>
      <Link to="/employees" className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← All employees
      </Link>

      {employee && (
        <div className="mb-8">
          <h1 className="text-xl font-semibold text-gray-900">{employee.name || employee.email}</h1>
          <p className="mb-4 text-sm text-gray-500">
            {employee.email} ·{' '}
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
              {employee.roleName || employee.role.replace(/_/g, ' ')}
            </span>
          </p>
          <p className="-mt-3 mb-4 text-xs text-gray-500">{employee.timeZone ?? 'Asia/Kolkata'} · {employee.currency ?? 'INR'} salary currency</p>

          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Salary</p>
                <p className="mt-1 text-lg font-semibold text-gray-900">{formatSalary(employee.salary, employee.currency)}</p>
              </div>
              <button
                type="button"
                onClick={() => (salaryFormOpen ? setSalaryFormOpen(false) : openSalaryForm())}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                {salaryFormOpen ? 'Cancel' : 'Edit Salary'}
              </button>
            </div>

            {salaryFormOpen && (
              <form onSubmit={handleSalarySubmit} className="mt-4 flex items-end gap-3 border-t border-gray-100 pt-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Monthly salary ({employee.currency ?? 'INR'})</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(e.target.value)}
                    placeholder="e.g. 45000"
                    className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={salaryMutation.isPending}
                  className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {salaryMutation.isPending ? 'Saving...' : 'Save'}
                </button>
              </form>
            )}
          </div>

          {isAdmin && (
            <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Password</p>
                  <p className="mt-1 text-sm text-gray-500">Reset this employee's login if they're locked out.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetError(null);
                    setResetFormOpen((open) => !open);
                  }}
                  className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  {resetFormOpen ? 'Cancel' : 'Reset Password'}
                </button>
              </div>

              {resetFormOpen && (
                <form onSubmit={handleResetSubmit} className="mt-4 flex items-end gap-3 border-t border-gray-100 pt-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">New password</label>
                    <input
                      type="password"
                      value={resetPasswordInput}
                      onChange={(e) => setResetPasswordInput(e.target.value)}
                      autoFocus
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resetPasswordMutation.isPending}
                    className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                  >
                    {resetPasswordMutation.isPending ? 'Saving...' : 'Save'}
                  </button>
                </form>
              )}
              {resetError && <p className="mt-2 text-sm text-red-600">{resetError}</p>}
              {resetSaved && <p className="mt-2 text-xs text-green-700">Password updated.</p>}
            </div>
          )}
        </div>
      )}

      {payouts && payouts.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Payouts</h2>
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3"></th>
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
                    <td className="px-4 py-3 text-right">
                      {payout.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={payoutStatusMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Confirm that ${formatMoney(payout.amount, payout.currency)} was paid to ${payout.employeeName}?`)) {
                              payoutStatusMutation.mutate(payout);
                            }
                          }}
                          className="text-xs font-medium text-gray-500 hover:text-gray-900 disabled:opacity-50"
                        >
                          Mark Paid
                        </button>
                      )}
                      {payout.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={payoutCancelMutation.isPending}
                          onClick={() => {
                            if (confirm('Cancel this payout? This removes it permanently.')) {
                              payoutCancelMutation.mutate(payout.id);
                            }
                          }}
                          className="ml-3 text-xs font-medium text-gray-400 hover:text-red-600 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Assigned Clients</h2>
        <button
          type="button"
          onClick={() => setFormOpen((open) => !open)}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          {formOpen ? 'Cancel' : 'Assign to Client'}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Client</label>
            <select
              value={selectedWorkspaceId}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              <option value="">Select a client</option>
              {availableWorkspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.businessName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Role on this client</label>
            <div className="flex h-[38px] items-center rounded-md border border-gray-200 bg-gray-50 px-3 text-sm text-gray-600">
              {employee?.roleName || employee?.role.replace(/_/g, ' ')}
            </div>
          </div>
          <button
            type="submit"
            disabled={assignMutation.isPending}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {assignMutation.isPending ? 'Assigning...' : 'Assign'}
          </button>
        </form>
      )}

      {assignments && assignments.length === 0 && (
        <p className="text-sm text-gray-500">Not assigned to any clients yet.</p>
      )}

      {assignments && assignments.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Since</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a) => (
                <tr key={a.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <Link to={`/workspaces/${a.workspaceId}`} className="hover:underline">
                      {a.workspaceName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{a.roleName || a.role.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-gray-500">{new Date(a.assignedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => unassignMutation.mutate(a.id)}
                      className="text-xs text-gray-400 hover:text-red-600"
                    >
                      Remove
                    </button>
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
