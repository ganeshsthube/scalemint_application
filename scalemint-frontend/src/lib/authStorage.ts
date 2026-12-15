export const AUTH_TOKEN_KEY = 'scalemint_token';
export const AUTH_USER_KEY = 'scalemint_user';

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}
