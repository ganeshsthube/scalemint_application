import { createContext, useContext, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY, clearStoredAuth } from '../lib/authStorage';

export interface AuthUser {
  userId: string;
  email: string;
  role: string;
  roleName?: string;
  workspaceId: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(() => {
    const stored = localStorage.getItem(AUTH_USER_KEY);
    if (stored && localStorage.getItem(AUTH_TOKEN_KEY)) {
      try {
        const session = JSON.parse(stored);
        if (typeof session?.userId === 'string' && typeof session.email === 'string'
            && typeof session.role === 'string'
            && (session.workspaceId === null || typeof session.workspaceId === 'string')) {
          return session;
        }
      } catch {
        // Incomplete or corrupted browser state needs a fresh sign-in.
      }
    }
    clearStoredAuth();
    return null;
  });

  async function login(email: string, password: string): Promise<AuthUser> {
    const response = await api.post('/auth/login', { email, password });
    const { token, userId, email: userEmail, role, roleName, workspaceId } = response.data;
    queryClient.clear();
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    const authUser = { userId, email: userEmail, role, roleName, workspaceId };
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(authUser));
    setUser(authUser);
    return authUser;
  }

  function logout() {
    clearStoredAuth();
    queryClient.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
