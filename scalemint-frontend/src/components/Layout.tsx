import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { NotificationBell } from './NotificationBell';
import { INQUIRIES_PATH } from '../lib/inquiries';

const EMPLOYEE_ROLES = ['SALES_CLOSER', 'ACCOUNT_MANAGER', 'MEDIA_BUYER', 'DEVELOPER', 'DESIGNER', 'CUSTOM_EMPLOYEE'];

export function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const isEmployee = !!user?.role && EMPLOYEE_ROLES.includes(user.role);
  const isChatPage = location.pathname === '/chat' || location.pathname.startsWith('/chat/') || /^\/workspaces\/[^/]+\/chat$/.test(location.pathname);
  const isLeadPage = /^\/workspaces\/[^/]+\/leads$/.test(location.pathname);
  const isClientTeamMember = user?.role === 'CLIENT_TEAM_MEMBER';
  const allowedTeamPath = !!user?.workspaceId && location.pathname === `/workspaces/${user.workspaceId}/leads`;

  if (isClientTeamMember && user?.workspaceId && !allowedTeamPath) {
    return <Navigate to={`/workspaces/${user.workspaceId}/leads`} replace />;
  }

  return (
    <div className="min-h-svh bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:px-6 sm:py-4">
          <div className="order-1 flex min-w-0 shrink-0 items-center gap-4">
            <Link to="/" className="shrink-0 text-lg font-semibold" aria-label="ScaleMint home">
              ScaleMint
            </Link>
          </div>
          <div className="order-2 ml-auto flex min-w-0 shrink-0 items-center gap-2 text-sm sm:order-3 sm:ml-4 sm:gap-4">
            <NotificationBell />
            <Link to="/profile" title={`${user?.email} · ${user?.roleName || user?.role}`} className="hidden min-w-0 max-w-[180px] truncate text-xs text-gray-500 hover:text-gray-900 hover:underline sm:block sm:text-sm">
              {user?.email} · {user?.roleName || user?.role}
            </Link>
            <button
              type="button"
              onClick={logout}
              className="min-h-10 shrink-0 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:px-3 sm:text-sm"
            >
              Log out
            </button>
          </div>
          <nav aria-label="Main navigation" className="order-3 -mx-3 flex w-[calc(100%+1.5rem)] min-w-0 gap-5 overflow-x-auto border-t border-gray-100 px-3 pt-2 text-sm text-gray-600 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>a]:shrink-0 [&>a]:whitespace-nowrap sm:order-2 sm:mx-auto sm:w-auto sm:flex-1 sm:justify-center sm:gap-3 sm:overflow-visible sm:border-0 sm:px-0 sm:pt-0 lg:gap-5">
              {isClientTeamMember ? (
                <Link to={`/workspaces/${user?.workspaceId}/leads`} className="hover:text-gray-900">Leads</Link>
              ) : user?.role === 'CLIENT' ? (
                <Link to="/dashboard" className="hover:text-gray-900">My dashboard</Link>
              ) : isEmployee ? (
                <Link to="/dashboard" className="hover:text-gray-900">
                  My Dashboard
                </Link>
              ) : (
                <Link to="/workspaces" className="hover:text-gray-900">
                  Workspaces
                </Link>
              )}
              {user?.role === 'ADMIN' && (
                <>
                  <Link to="/employees" className="hover:text-gray-900">
                    Employees
                  </Link>
                  <Link to="/accounts" className="hover:text-gray-900">
                    Accounts
                  </Link>
                </>
              )}
              {!isClientTeamMember && <Link to="/chat" className="hover:text-gray-900">Messages</Link>}
              {user?.role === 'ADMIN' && (
                <Link to={INQUIRIES_PATH} className="hover:text-gray-900">
                  Inquiries
                </Link>
              )}
            </nav>
        </div>
      </header>
      <main className={isChatPage
        ? 'mx-auto w-full max-w-none px-2 py-2 sm:px-4 sm:py-4'
        : isLeadPage
          ? 'mx-auto w-full max-w-screen-2xl px-3 py-6 sm:px-5 lg:px-8'
        : 'mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-8'}>
        <Outlet />
      </main>
    </div>
  );
}
