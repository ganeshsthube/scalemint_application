export function loginPath(returnTo: string): string {
  return `/login?${new URLSearchParams({ next: returnTo })}`;
}

export function postLoginPath(search: string): string {
  const destination = new URLSearchParams(search).get('next');
  if (!destination?.startsWith('/') || destination.startsWith('//') || destination.includes('\\')) {
    return '/workspaces';
  }

  const url = new URL(destination, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname === '/login') {
    return '/workspaces';
  }
  return url.pathname + url.search + url.hash;
}
