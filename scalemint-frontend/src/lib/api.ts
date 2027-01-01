import axios from 'axios';
import { loginPath } from './loginNavigation';
import { AUTH_TOKEN_KEY, clearStoredAuth } from './authStorage';

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = configuredApiBaseUrl
  ? configuredApiBaseUrl.replace(/\/+$/, '')
  : '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
});

export interface CollectionPage<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

export async function getAll<T>(url: string): Promise<T[]> {
  const size = 100;
  const first = (await api.get<CollectionPage<T> | T[]>(url, { params: { page: 0, size } })).data;
  if (Array.isArray(first)) return first;
  if (!first || !Array.isArray(first.items) || !Number.isInteger(first.totalPages) || first.totalPages < 0) {
    throw new Error(`Expected a list or paginated list response from ${url}.`);
  }

  const items = [...first.items];
  for (let page = 1; page < first.totalPages; page++) {
    const result = await api.get<CollectionPage<T>>(url, { params: { page, size } });
    if (!Array.isArray(result.data?.items)) {
      throw new Error(`Expected a paginated list response from ${url} (page ${page}).`);
    }
    items.push(...result.data.items);
  }
  return items;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    // Sliding expiration: the backend renews the token on every authenticated request, so an
    // active user never hits the expiry - pick up the refreshed one each time.
    const refreshedToken = response.headers['x-refreshed-token'];
    const currentToken = localStorage.getItem(AUTH_TOKEN_KEY);
    if (refreshedToken && currentToken && response.config.headers.get('Authorization') === `Bearer ${currentToken}`) {
      localStorage.setItem(AUTH_TOKEN_KEY, refreshedToken);
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && error.config?.url !== '/auth/login') {
      const currentToken = localStorage.getItem(AUTH_TOKEN_KEY);
      const requestAuth = error.config?.headers?.get('Authorization') ?? null;
      if (requestAuth !== (currentToken ? `Bearer ${currentToken}` : null)) {
        return Promise.reject(error);
      }
      clearStoredAuth();
      const { pathname, search, hash } = window.location;
      if (pathname !== '/login') {
        window.location.replace(loginPath(pathname + search + hash));
      }
    }
    return Promise.reject(error);
  }
);
