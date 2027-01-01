'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, get } from '../lib/api';
import { useAuth } from './auth-context';
import { PasswordInput } from './password-input';

type ManagedSession = {
  id: string;
  createdAt: string;
  lastRefreshedAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  deviceLabel: string | null;
  browserDescription: string | null;
  operatingSystemDescription: string | null;
  ipHint: string | null;
  current: boolean;
};

type MfaStatus = { enabled: boolean };

export function SecuritySettings({ requireConfirmation = false }: { requireConfirmation?: boolean }) {
  const router = useRouter();
  const { clearAuthentication } = useAuth();
  const [sessions, setSessions] = useState<ManagedSession[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [mfaStatusLoaded, setMfaStatusLoaded] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSecurityData = useCallback(async () => {
    setDataLoading(true);
    setLoadError('');
    try {
      const [activeSessions, status] = await Promise.all([
        get<ManagedSession[]>('/identity/sessions'),
        get<MfaStatus>('/identity/mfa/status'),
      ]);
      setSessions(activeSessions);
      setMfaEnabled(status.enabled);
      setMfaStatusLoaded(true);
      setLabels(Object.fromEntries(activeSessions.map((session) => [
        session.id,
        session.deviceLabel ?? '',
      ])));
      setSessionsLoaded(true);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Unable to load account security.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    if (
      requireConfirmation &&
      !window.confirm('Change your password and sign out all active sessions?')
    ) return;

    setBusy(true);
    try {
      const { assertion } = await api<{ assertion: string }>('/identity/mfa/step-up', {
        method: 'POST',
        body: JSON.stringify({
          action: 'password.change',
          password,
          ...(mfaEnabled ? { code: mfaCode } : {}),
        }),
      });
      await api('/identity/password', {
        method: 'PATCH',
        headers: { 'X-Step-Up-Assertion': assertion },
        body: JSON.stringify({ currentPassword: password, newPassword }),
      });
      clearAuthentication();
      router.push('/login?passwordChanged=1');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to change your password.');
    } finally {
      setBusy(false);
    }
  }

  async function saveLabel(sessionId: string) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api(`/identity/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ label: labels[sessionId] ?? '' }),
      });
      await loadSecurityData();
      setNotice('Session label saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the session label.');
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(session: ManagedSession) {
    const message = session.current
      ? 'Sign out this session? You will need to sign in again.'
      : 'Revoke this session? The device will need to sign in again.';
    if (requireConfirmation && !window.confirm(message)) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api(`/identity/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' });
      if (session.current) {
        clearAuthentication();
        router.push('/login');
        return;
      }
      await loadSecurityData();
      setNotice('Session revoked.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to revoke the session.');
    } finally {
      setBusy(false);
    }
  }

  async function revokeOtherSessions() {
    const otherSessionCount = sessions.filter(({ current }) => !current).length;
    if (
      requireConfirmation &&
      otherSessionCount > 0 &&
      !window.confirm(`Revoke ${otherSessionCount} other active session${otherSessionCount === 1 ? '' : 's'}?`)
    ) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await api<{ revokedCount: number }>('/identity/sessions/others', {
        method: 'DELETE',
      });
      await loadSecurityData();
      setNotice(`${result.revokedCount} other session${result.revokedCount === 1 ? '' : 's'} revoked.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to revoke other sessions.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-6 space-y-6" aria-labelledby="security-settings-title">
      <div>
        <h2 id="security-settings-title" className="text-xl font-bold">Account security</h2>
        <p className="mt-1 text-sm text-ink/60">
          Change your password and review devices signed in to your account.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-coral">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {loadError && (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-coral">{loadError}</p>
          <button
            type="button"
            className="button-quiet"
            disabled={dataLoading}
            onClick={() => void loadSecurityData()}
          >
            Retry security data
          </button>
        </div>
      )}

      <form onSubmit={changePassword} className="space-y-3 border-t border-ink/10 pt-5">
        <h3 className="font-bold">Change password</h3>
        <label className="block space-y-2 text-sm">
          <span>Current password</span>
          <PasswordInput
            label="Current password"
            className="field"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        {mfaEnabled && (
          <label className="block space-y-2 text-sm">
            <span>Authenticator or backup code</span>
            <input
              className="field"
              type={requireConfirmation ? 'password' : 'text'}
              autoComplete="one-time-code"
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value)}
              required
            />
          </label>
        )}
        <label className="block space-y-2 text-sm">
          <span>New password</span>
          <PasswordInput
            label="New password"
            className="field"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Confirm new password</span>
          <PasswordInput
            label="Confirm new password"
            className="field"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </label>
        <p className="text-sm text-ink/60">Changing your password revokes all active sessions.</p>
        <button
          className="button-primary"
          disabled={busy || !mfaStatusLoaded || (mfaEnabled && !mfaCode)}
        >
          Change password
        </button>
      </form>

      <div className="space-y-4 border-t border-ink/10 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold">Active sessions</h3>
          <button
            type="button"
            className="button-quiet"
            onClick={revokeOtherSessions}
            disabled={busy || !sessionsLoaded || sessions.filter(({ current }) => !current).length === 0}
          >
            Revoke other sessions
          </button>
        </div>
        {dataLoading && <p role="status">Loading active sessions...</p>}
        {!dataLoading && !sessionsLoaded && !loadError && (
          <p role="status">Active sessions are not available.</p>
        )}
        {!dataLoading && sessionsLoaded && sessions.length === 0 ? (
          <p className="text-sm text-ink/60">No active sessions found.</p>
        ) : !dataLoading && sessionsLoaded ? (
          <ul className="space-y-3">
            {sessions.map((session) => (
              <li key={session.id} className="rounded-xl bg-sand p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold">
                      {session.deviceLabel || [session.browserDescription, session.operatingSystemDescription]
                        .filter(Boolean)
                        .join(' · ') || 'Unknown device'}
                      {session.current && <span className="ml-2 text-sm font-normal">(This session)</span>}
                    </p>
                    <p className="text-sm text-ink/60">
                      Last active {new Date(session.lastRefreshedAt).toLocaleString()}
                      {session.ipHint ? ` · IP hint ${session.ipHint}` : ''}
                    </p>
                    <label className="block max-w-sm space-y-1 pt-2 text-sm">
                      <span className="sr-only">Device label</span>
                      <input
                        className="field"
                        aria-label={`Label for ${session.browserDescription || 'session'}`}
                        maxLength={80}
                        value={labels[session.id] ?? ''}
                        onChange={(event) => setLabels((current) => ({
                          ...current,
                          [session.id]: event.target.value,
                        }))}
                        placeholder="Add a device label"
                      />
                    </label>
                    <button
                      type="button"
                      className="button-quiet mt-2"
                      disabled={busy || (labels[session.id] ?? '') === (session.deviceLabel ?? '')}
                      onClick={() => void saveLabel(session.id)}
                    >
                      Save label
                    </button>
                  </div>
                  <button
                    type="button"
                    className="button-quiet"
                    disabled={busy}
                    onClick={() => void revokeSession(session)}
                  >
                    {session.current ? 'Sign out this session' : 'Revoke'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
