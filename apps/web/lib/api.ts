export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

let accessToken: string | null = null;
let refreshInProgress: Promise<string | null> | null = null;
let onRefreshFailure: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setOnRefreshFailure(callback: (() => void) | null) {
  onRefreshFailure = callback;
}

function clearSessionAfterRefreshFailure() {
  setAccessToken(null);
  onRefreshFailure?.();
}

export async function refreshSession() {
  if (!refreshInProgress) {
    refreshInProgress = Promise.resolve()
      .then(() =>
        fetch(`${API_URL}/identity/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
          },
        }),
      )
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Session refresh failed');
        }
        const result = (await response.json()) as { accessToken: string };
        if (typeof result.accessToken !== 'string' || result.accessToken.length === 0) {
          throw new Error('Session refresh returned an invalid response');
        }
        setAccessToken(result.accessToken);
        return result.accessToken;
      })
      .catch(() => {
        clearSessionAfterRefreshFailure();
        return null;
      })
      .finally(() => {
        refreshInProgress = null;
      });
  }
  return refreshInProgress;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = () => {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers,
    });
  };

  let response = await send();
  if (
    response.status === 401 &&
    accessToken &&
    !path.startsWith('/identity/login') &&
    !path.startsWith('/identity/refresh')
  ) {
    if (await refreshSession()) response = await send();
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'Something went wrong');
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const get = <T>(path: string) => api<T>(path);
export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const remove = <T>(path: string) => api<T>(path, { method: 'DELETE' });

export async function downloadBlob(path: string, filename: string): Promise<void> {
  const send = () => {
    const headers = new Headers();
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`${API_URL}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
  };

  let response = await send();
  if (response.status === 401 && accessToken) {
    if (await refreshSession()) response = await send();
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'Unable to download personal data export.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}