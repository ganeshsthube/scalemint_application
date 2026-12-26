import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { INQUIRIES_PATH } from './lib/inquiries';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AcceptClientInvitePage } from './pages/AcceptClientInvitePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { useAuth } from './context/AuthContext';
const WorkspacesPage = lazy(() => import('./pages/WorkspacesPage').then((module) => ({ default: module.WorkspacesPage })));
const WorkspaceDetailPage = lazy(() => import('./pages/WorkspaceDetailPage').then((module) => ({ default: module.WorkspaceDetailPage })));
const WorkspaceLeadsPage = lazy(() => import('./pages/WorkspaceLeadsPage').then((module) => ({ default: module.WorkspaceLeadsPage })));
const WorkspaceMeetingsPage = lazy(() => import('./pages/WorkspaceMeetingsPage').then((module) => ({ default: module.WorkspaceMeetingsPage })));
const ChecklistStepDetailPage = lazy(() => import('./pages/ChecklistStepDetailPage').then((module) => ({ default: module.ChecklistStepDetailPage })));
const AccountsPage = lazy(() => import('./pages/AccountsPage').then((module) => ({ default: module.AccountsPage })));
const InquiriesPage = lazy(() => import('./pages/InquiriesPage').then((module) => ({ default: module.InquiriesPage })));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage').then((module) => ({ default: module.EmployeesPage })));
const EmployeeDetailPage = lazy(() => import('./pages/EmployeeDetailPage').then((module) => ({ default: module.EmployeeDetailPage })));
const EmployeeDashboardPage = lazy(() => import('./pages/EmployeeDashboardPage').then((module) => ({ default: module.EmployeeDashboardPage })));
const MyProfilePage = lazy(() => import('./pages/MyProfilePage').then((module) => ({ default: module.MyProfilePage })));
const WorkspaceProfilePage = lazy(() => import('./pages/WorkspaceProfilePage').then((module) => ({ default: module.WorkspaceProfilePage })));
const WorkspaceCampaignsPage = lazy(() => import('./pages/WorkspaceCampaignsPage').then((module) => ({ default: module.WorkspaceCampaignsPage })));
const WorkspaceLeadAnalyticsPage = lazy(() => import('./pages/WorkspaceLeadAnalyticsPage').then((module) => ({ default: module.WorkspaceLeadAnalyticsPage })));
const ChatInboxPage = lazy(() => import('./pages/ChatInboxPage').then((module) => ({ default: module.ChatInboxPage })));
const ClientDashboardPage = lazy(() => import('./pages/ClientDashboardPage').then((module) => ({ default: module.ClientDashboardPage })));

function DashboardRoute() {
  const { user } = useAuth();
  if (user?.role === 'CLIENT') return <ClientDashboardPage />;
  if (user?.role === 'ADMIN') return <Navigate to="/workspaces" replace />;
  if (user?.role === 'CLIENT_TEAM_MEMBER') {
    return user.workspaceId
      ? <Navigate to={`/workspaces/${user.workspaceId}/leads`} replace />
      : <Navigate to="/workspaces" replace />;
  }
  return <EmployeeDashboardPage />;
}

function App() {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<main role="status" className="grid min-h-[60vh] place-items-center bg-gray-50 px-6 py-12"><div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-600 shadow-sm"><span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-800" />Loading your ScaleMint workspace…</div></main>}>
        <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-client-invite" element={<AcceptClientInvitePage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/workspaces" element={<WorkspacesPage />} />
            <Route path="/dashboard" element={<DashboardRoute />} />
            <Route path="/profile" element={<MyProfilePage />} />
            <Route path="/chat" element={<ChatInboxPage />} />
            <Route path="/chat/direct/:participantId" element={<ChatInboxPage />} />
            <Route path="/chat/group/:workspaceId" element={<ChatInboxPage />} />
            <Route path="/workspaces/:id" element={<WorkspaceDetailPage />} />
            <Route path="/workspaces/:id/chat" element={<ChatInboxPage />} />
            <Route path="/workspaces/:id/profile" element={<WorkspaceProfilePage />} />
            <Route path="/workspaces/:id/leads" element={<WorkspaceLeadsPage />} />
            <Route path="/workspaces/:id/meetings" element={<WorkspaceMeetingsPage />} />
            <Route path="/workspaces/:id/checklist/:itemId" element={<ChecklistStepDetailPage />} />
            {/* Access-checked server-side: ADMIN sees every workspace, CLIENT only their own,
                MEDIA_BUYER only a workspace they're assigned to - see LeadAnalyticsService. */}
            <Route path="/workspaces/:id/lead-analytics" element={<WorkspaceLeadAnalyticsPage />} />
            <Route element={<AdminRoute />}>
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path={INQUIRIES_PATH} element={<InquiriesPage />} />
              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/employees/:id" element={<EmployeeDetailPage />} />
              <Route path="/workspaces/:id/campaigns" element={<WorkspaceCampaignsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}

export default App;
