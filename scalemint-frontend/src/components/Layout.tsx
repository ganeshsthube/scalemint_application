import { Link, Outlet, useLocation } from 'react-router-dom';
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

  return (
    <div className="min-h-svh bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/" className="text-lg font-semibold" aria-label="ScaleMint home">
              ScaleMint
            </Link>
            <nav className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
              {isEmployee ? (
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
              <Link to="/chat" className="hover:text-gray-900">Messages</Link>
              {user?.role === 'ADMIN' && (
                <Link to={INQUIRIES_PATH} className="hover:text-gray-900">
                  Inquiries
                </Link>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <NotificationBell />
            <Link to="/profile" className="text-gray-500 hover:text-gray-900 hover:underline">
              {user?.email} · {user?.roleName || user?.role}
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-md border border-gray-300 px-3 py-1.5 hover:bg-gray-100"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className={isChatPage
        ? 'mx-auto w-full max-w-none px-2 py-2 sm:px-4 sm:py-4'
        : isLeadPage
          ? 'mx-auto w-full max-w-screen-2xl px-3 py-6 sm:px-5 lg:px-8'
          : 'mx-auto max-w-5xl px-6 py-8'}>
        <Outlet />
      </main>
    </div>
  );
}
