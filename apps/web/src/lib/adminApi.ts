'use client';

const adminApiProxy = '/api/admin/backend';

export class AdminSessionError extends Error {
  constructor(message = 'Sua sessão editorial expirou.') {
    super(message);
    this.name = 'AdminSessionError';
  }
}

export function goToAdminLogin(nextPath?: string) {
  const next = nextPath ?? `${window.location.pathname}${window.location.search}`;
  window.location.href = `/admin/login?next=${encodeURIComponent(next)}`;
}

/** Calls the editorial API through the same-origin proxy; the session cookie travels automatically. */
export async function adminApiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${adminApiProxy}${path}`, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: init.cache ?? 'no-store'
  });
  if (response.status === 401 || response.status === 403) {
    throw new AdminSessionError(
      response.status === 403
        ? 'Seu usuário não possui permissão editorial.'
        : 'Sua sessão editorial expirou.'
    );
  }
  return response;
}
