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

async function sendWithSessionRefresh(
  send: (token: string | null) => Promise<Response>,
  refreshAllowed = true,
) {
  const sentToken = accessToken;
  const response = await send(sentToken);
  if (
    response.status !== 401 ||
    !refreshAllowed ||
    !accessToken
  ) {
    return response;
  }

  if (sentToken !== accessToken) {
    return send(accessToken);
  }
  if (await refreshSession()) return send(accessToken);
  return response;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers,
    });
  };

  const response = await sendWithSessionRefresh(
    send,
    !path.startsWith('/identity/login') &&
      !path.startsWith('/identity/refresh'),
  );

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

export async function uploadMediaFile(input: {
  file: File;
  category:
    | 'PROFILE_PICTURE'
    | 'PROFILE_BANNER'
    | 'POST_IMAGE'
    | 'COMMUNITY_IMAGE';
  resourceId: string;
  stepUpAssertion?: string;
}) {
  const session = await api<{
    assetId: string;
    state: 'UPLOAD_PENDING';
    uploadUrl?: string;
    uploadFields?: Record<string, string>;
    uploadHeaders?: Record<string, string>;
    expiresAt: string;
  }>('/media/upload-sessions', {
    method: 'POST',
    headers: input.stepUpAssertion
      ? { 'X-Step-Up-Assertion': input.stepUpAssertion }
      : undefined,
    body: JSON.stringify({
      category: input.category,
      resourceId: input.resourceId,
      declaredMimeType: input.file.type,
      declaredSizeBytes: input.file.size,
    }),
  });
  if (!session.uploadUrl) {
    throw new Error('Managed media upload authorization was not returned.');
  }

  const headers = new Headers(session.uploadHeaders);
  if (!headers.has('Content-Type')) headers.set('Content-Type', input.file.type);
  let response: Response;
  if (session.uploadFields) {
    const form = new FormData();
    for (const [key, value] of Object.entries(session.uploadFields)) {
      form.append(key, value);
    }
    form.append('file', input.file);
    response = await fetch(session.uploadUrl, {
      method: 'POST',
      body: form,
    });
  } else {
    response = await fetch(session.uploadUrl, {
      method: 'PUT',
      headers,
      body: input.file,
    });
  }
  if (!response.ok) {
    throw new Error('Managed media upload failed.');
  }
  return session;
}

export async function completeMediaUpload(assetId: string) {
  return api<{
    id: string;
    state: 'APPROVED' | 'REJECTED' | 'FAILED';
  }>(`/media/${assetId}/complete`, { method: 'POST' });
}

export async function downloadBlob(path: string, filename: string): Promise<void> {
  const send = (token: string | null) => {
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_URL}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
  };

  const response = await sendWithSessionRefresh(send);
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