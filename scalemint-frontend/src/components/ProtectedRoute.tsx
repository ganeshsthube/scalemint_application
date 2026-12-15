import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loginPath } from '../lib/loginNavigation';

export function ProtectedRoute() {
  const { user } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (!user) {
    return <Navigate to={loginPath(pathname + search + hash)} replace />;
  }

  return <Outlet />;
}
