export function loginPath(returnTo: string): string {
  return `/login?${new URLSearchParams({ next: returnTo })}`;
}

export function postLoginPath(search: string, defaultPath = '/workspaces'): string {
  const destination = new URLSearchParams(search).get('next');
  if (!destination?.startsWith('/') || destination.startsWith('//') || destination.includes('\\')) {
    return defaultPath;
  }

  const url = new URL(destination, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname === '/login') {
    return defaultPath;
  }
  return url.pathname + url.search + url.hash;
}
