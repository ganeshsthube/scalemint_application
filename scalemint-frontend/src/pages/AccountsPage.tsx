import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getAll } from '../lib/api';
import type { Employee } from '../types/employee';
import type { ClientAccount } from '../types/client';

async function fetchEmployees(): Promise<Employee[]> {
  return getAll('/employees');
}

async function fetchClients(): Promise<ClientAccount[]> {
  return getAll('/clients');
}

export function AccountsPage() {
  const { data: employees, isLoading: employeesLoading } = useQuery({ queryKey: ['employees'], queryFn: fetchEmployees });
  const { data: clients, isLoading: clientsLoading } = useQuery({ queryKey: ['clients'], queryFn: fetchClients });

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Accounts</h1>
        <p className="mt-1 text-sm text-gray-500">View ScaleMint logins. Create client logins from a workspace and employee logins from Employees.</p>
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Employees</h2>
        {employeesLoading && <p className="text-sm text-gray-500">Loading...</p>}
        {employees && employees.length === 0 && <p className="text-sm text-gray-500">No employee accounts yet. <Link to="/employees" className="font-medium text-emerald-700 hover:underline">Add an employee</Link>.</p>}
        {employees && employees.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500"><tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Added</th></tr></thead>
              <tbody>{employees.map((employee) => <tr key={employee.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900"><Link to={`/employees/${employee.id}`} className="hover:underline">{employee.name || '—'}</Link></td>
                <td className="px-4 py-3 text-gray-600">{employee.email}</td>
                <td className="px-4 py-3"><span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">{employee.roleName || employee.role.replace(/_/g, ' ')}</span></td>
                <td className="px-4 py-3 text-gray-500">{new Date(employee.createdAt).toLocaleDateString()}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Clients</h2>
        {clientsLoading && <p className="text-sm text-gray-500">Loading...</p>}
        {clients && clients.length === 0 && <p className="text-sm text-gray-500">No client logins yet. Create one while creating its workspace.</p>}
        {clients && clients.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500"><tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Workspace</th><th className="px-4 py-3 font-medium">Added</th></tr></thead>
              <tbody>{clients.map((client) => <tr key={client.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{client.name || '—'}</td>
                <td className="px-4 py-3 text-gray-600">{client.email}</td>
                <td className="px-4 py-3 text-gray-600"><Link to={`/workspaces/${client.workspaceId}`} className="hover:underline">{client.workspaceName || '—'}</Link></td>
                <td className="px-4 py-3 text-gray-500">{new Date(client.createdAt).toLocaleDateString()}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
