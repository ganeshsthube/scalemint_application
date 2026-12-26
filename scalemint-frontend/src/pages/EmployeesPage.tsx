import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, getAll } from '../lib/api';
import type { CreateEmployeeInput, CreateEmployeeRoleInput, Employee, EmployeeRoleDefinition, EmployeeRole } from '../types/employee';
import type { Payout } from '../types/payout';
import { CURRENCIES, formatMoney, type Currency } from '../lib/currency';
import { getBrowserTimezone, TIMEZONE_GROUPS, timezoneLabel } from '../lib/timezone';

async function fetchEmployees(): Promise<Employee[]> {
  return getAll('/employees');
}

async function fetchPayouts(): Promise<Payout[]> {
  return getAll('/payouts');
}

async function createEmployee(input: CreateEmployeeInput): Promise<Employee> {
  return (await api.post<Employee>('/employees', input)).data;
}

async function fetchEmployeeRoles(): Promise<EmployeeRoleDefinition[]> {
  return getAll('/employee-roles');
}

async function createEmployeeRole(input: CreateEmployeeRoleInput): Promise<EmployeeRoleDefinition> {
  return (await api.post<EmployeeRoleDefinition>('/employee-roles', input)).data;
}

function roleLabel(role: EmployeeRole): string {
  return role.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function defaultEmployeeTimezone(): string {
  const browserZone = getBrowserTimezone();
  return TIMEZONE_GROUPS.some((group) => group.zones.some((zone) => zone.value === browserZone))
    ? browserZone
    : 'Asia/Kolkata';
}

function formatSalary(salary: number | null, currency: Currency): string {
  if (salary == null) return '—';
  return `${formatMoney(salary, currency)} / mo`;
}

export function EmployeesPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [employeeRoleId, setEmployeeRoleId] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSuccess, setRoleSuccess] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [salary, setSalary] = useState('');
  const [timeZone, setTimeZone] = useState(defaultEmployeeTimezone);
  const [currency, setCurrency] = useState<Currency>('INR');
  const [createError, setCreateError] = useState<string | null>(null);

  const { data: employees, isLoading, error } = useQuery({ queryKey: ['employees'], queryFn: fetchEmployees });
  const { data: payouts } = useQuery({ queryKey: ['payouts'], queryFn: fetchPayouts });
  const {
    data: employeeRoles,
    isLoading: rolesLoading,
    isError: rolesError,
    refetch: refetchEmployeeRoles,
  } = useQuery({ queryKey: ['employee-roles'], queryFn: fetchEmployeeRoles });

  const createRoleMutation = useMutation({
    mutationFn: createEmployeeRole,
    onSuccess: (createdRole) => {
      queryClient.setQueryData<EmployeeRoleDefinition[]>(['employee-roles'], (current) =>
        [...(current ?? []).filter((role) => role.id !== createdRole.id), createdRole]
          .sort((left, right) => left.name.localeCompare(right.name)),
      );
      setEmployeeRoleId(createdRole.id);
      setRoleName('');
      setRoleError(null);
      setRoleSuccess(`${createdRole.name} was added and selected for the next employee.`);
    },
    onError: (error: unknown) => {
      const axiosError = error as { response?: { data?: { error?: string } } };
      setRoleError(axiosError.response?.data?.error ?? 'Could not create employee role');
      setRoleSuccess(null);
    },
  });

  const defaultEmployeeRoleId = employeeRoles?.find((item) => item.code === 'SALES_CLOSER')?.id ?? employeeRoles?.[0]?.id ?? '';

  const createEmployeeMutation = useMutation({
    mutationFn: createEmployee,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      setCreateOpen(false);
      setName(''); setEmail(''); setPassword(''); setEmployeeRoleId(''); setSalary('');
      setTimeZone(defaultEmployeeTimezone()); setCurrency('INR'); setCreateError(null);
    },
    onError: (error: unknown) => {
      const axiosError = error as { response?: { data?: { error?: string } } };
      setCreateError(axiosError.response?.data?.error ?? 'Could not create employee');
    },
  });

  function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    const selectedRole = employeeRoles?.find((item) => item.id === (employeeRoleId || defaultEmployeeRoleId));
    if (!selectedRole) {
      setCreateError('Select an employee role before continuing.');
      return;
    }
    createEmployeeMutation.mutate({
      name, email, password, employeeRoleId: selectedRole.id,
      salary: salary === '' ? null : Number(salary),
      timeZone, currency,
    });
  }

  function handleRoleSubmit(event: FormEvent) {
    event.preventDefault();
    setRoleError(null);
    setRoleSuccess(null);
    createRoleMutation.mutate({ name: roleName });
  }

  function closeCreateDialog() {
    if (createEmployeeMutation.isPending) return;
    setCreateOpen(false); setName(''); setEmail(''); setPassword(''); setEmployeeRoleId(''); setSalary('');
    setTimeZone(defaultEmployeeTimezone()); setCurrency('INR'); setCreateError(null);
    createEmployeeMutation.reset();
  }

  // Keep payout totals separate by currency; client-linked commissions can use client currency.
  const pendingByEmployee = new Map<string, Partial<Record<Currency, number>>>();
  payouts?.filter((payout) => payout.status === 'PENDING').forEach((payout) => {
    const byCurrency = pendingByEmployee.get(payout.employeeId) ?? {};
    byCurrency[payout.currency] = (byCurrency[payout.currency] ?? 0) + payout.amount;
    pendingByEmployee.set(payout.employeeId, byCurrency);
  });

  return (
    <div>
      <div className="mb-6 flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Employees</h1>
          <p className="mt-1 text-sm text-gray-500">Manage employee profiles, salaries, time zones, and payouts.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button type="button" onClick={() => { setRoleError(null); setRoleSuccess(null); setRolesOpen(true); }} className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2">
            Manage roles
          </button>
          <button type="button" onClick={() => { setCreateError(null); createEmployeeMutation.reset(); setCreateOpen(true); }} className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="h-4 w-4"><path d="M10 4v12M4 10h12" /></svg>
            Add employee
          </button>
        </div>
      </div>

      {isLoading && <p className="text-sm text-gray-500">Loading...</p>}
      {error && <p className="text-sm text-red-600">Failed to load employees.</p>}
      {employees && employees.length === 0 && <p className="text-sm text-gray-500">No employees yet.</p>}

      {employees && employees.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500"><tr>
              <th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Salary</th><th className="px-4 py-3 font-medium">Pending Payouts</th><th className="px-4 py-3 font-medium">Added</th>
            </tr></thead>
            <tbody>
              {employees.map((employee) => {
                const pending = pendingByEmployee.get(employee.id);
                return <tr key={employee.id} className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900"><Link to={`/employees/${employee.id}`} className="block hover:underline">{employee.name || '—'}</Link></td>
                  <td className="px-4 py-3 text-gray-600">{employee.email}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">{employee.roleName || roleLabel(employee.role)}</span></td>
                  <td className="px-4 py-3 text-gray-600">{formatSalary(employee.salary, employee.currency ?? 'INR')}</td>
                  <td className="px-4 py-3">
                    {pending && Object.keys(pending).length > 0 ? <Link to={`/employees/${employee.id}`} className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 hover:underline">{Object.entries(pending).map(([cur, amount]) => `${formatMoney(amount, cur as Currency)} due`).join(', ')}</Link> : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{new Date(employee.createdAt).toLocaleDateString()}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <form onSubmit={handleCreateSubmit} autoComplete="on" role="dialog" aria-modal="true" aria-labelledby="create-employee-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 id="create-employee-title" className="text-lg font-semibold text-slate-900">Add employee</h2><p className="mt-1 text-sm text-slate-500">Create their ScaleMint login and set their profile details.</p></div>
              <button type="button" onClick={closeCreateDialog} disabled={createEmployeeMutation.isPending} className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 disabled:opacity-50">Close</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">Full name<input name="name" value={name} onChange={(event) => setName(event.target.value)} onInput={(event) => setName(event.currentTarget.value)} onBlur={(event) => setName(event.currentTarget.value)} required autoComplete="name" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-normal focus:border-slate-500 focus:outline-none" /></label>
              <label className="text-sm font-medium text-slate-700">Work email<input name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} onInput={(event) => setEmail(event.currentTarget.value)} onBlur={(event) => setEmail(event.currentTarget.value)} required autoComplete="email" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-normal focus:border-slate-500 focus:outline-none" /></label>
              <label className="text-sm font-medium text-slate-700">Role<select value={employeeRoleId || defaultEmployeeRoleId} onChange={(event) => setEmployeeRoleId(event.target.value)} required disabled={rolesLoading || rolesError || !employeeRoles?.length} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-normal focus:border-slate-500 focus:outline-none"><option value="" disabled>{rolesLoading ? 'Loading roles…' : rolesError ? 'Could not load roles' : employeeRoles?.length ? 'Select a role' : 'Add a role first'}</option>{employeeRoles?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{rolesError && <span role="alert" className="mt-1 block text-xs text-red-600">Couldn’t load roles. Check that the backend is running, then <button type="button" onClick={() => void refetchEmployeeRoles()} className="font-medium underline">try again</button>.</span>}{!rolesError && !rolesLoading && !employeeRoles?.length && <span className="mt-1 block text-xs text-slate-500">Use Manage roles to add an employee role first.</span>}</label>
              <label className="text-sm font-medium text-slate-700">Temporary password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} autoComplete="new-password" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-normal focus:border-slate-500 focus:outline-none" /></label>
              <label className="text-sm font-medium text-slate-700">Monthly salary <span className="font-normal text-slate-400">(optional)</span>
                <span className="mt-1 flex gap-2"><select aria-label="Salary currency" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)} className="rounded-md border border-slate-300 bg-white px-2 text-sm font-normal">{CURRENCIES.map((item) => <option key={item} value={item}>{item}</option>)}</select><input type="number" min="0" step="0.01" value={salary} onChange={(event) => setSalary(event.target.value)} placeholder="Leave blank if not set" className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 font-normal focus:border-slate-500 focus:outline-none" /></span>
              </label>
              <label className="text-sm font-medium text-slate-700">Employee time zone<select value={timeZone} onChange={(event) => setTimeZone(event.target.value)} required className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal focus:border-slate-500 focus:outline-none">{TIMEZONE_GROUPS.map((group) => <optgroup key={group.region} label={group.region}>{group.zones.map((zone) => <option key={zone.value} value={zone.value}>{timezoneLabel(zone.value)}</option>)}</optgroup>)}</select></label>
            </div>
            <p className="mt-3 text-xs text-slate-500">Salary currency applies to the employee’s base salary. Client-linked commissions and fixed compensation schedules keep their existing currency rules.</p>
            {createError && <p role="alert" className="mt-3 text-sm text-red-600">{createError}</p>}
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={closeCreateDialog} disabled={createEmployeeMutation.isPending} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
              <button type="submit" disabled={createEmployeeMutation.isPending} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">{createEmployeeMutation.isPending ? 'Creating…' : 'Create employee'}</button>
            </div>
          </form>
        </div>
      )}

      {rolesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="employee-roles-title" className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 id="employee-roles-title" className="text-lg font-semibold text-slate-900">Employee roles</h2><p className="mt-1 text-sm text-slate-500">Add the roles your ScaleMint team uses.</p></div>
              <button type="button" onClick={() => setRolesOpen(false)} className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">Close</button>
            </div>
            <form onSubmit={handleRoleSubmit} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">New role<input value={roleName} onChange={(event) => setRoleName(event.target.value)} required maxLength={80} placeholder="e.g. Graphic Designer" className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal focus:border-slate-500 focus:outline-none" /></label>
              <button type="submit" disabled={createRoleMutation.isPending} className="h-10 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">{createRoleMutation.isPending ? 'Adding…' : 'Add role'}</button>
            </form>
            {rolesError && <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Couldn’t load the role list. Check that the backend is running, then <button type="button" onClick={() => void refetchEmployeeRoles()} className="font-medium underline">try again</button>.</div>}
            <p className="mt-2 text-xs text-slate-500">New roles receive standard employee access to assigned workspaces. Built-in Sales Closer and Media Buyer workflows keep their existing automation.</p>
            {roleError && <p role="alert" className="mt-3 text-sm text-red-600">{roleError}</p>}
            {roleSuccess && <p role="status" className="mt-3 text-sm text-emerald-700">{roleSuccess}</p>}
            <div className="mt-5 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {employeeRoles?.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-3"><span className="text-sm font-medium text-slate-800">{item.name}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{item.systemRole ? 'Built-in' : 'Custom role'}</span></div>)}
              {employeeRoles?.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No roles are available yet.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
