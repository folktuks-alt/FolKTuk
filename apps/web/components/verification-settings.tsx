'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, get, post, remove } from '../lib/api';
import { PasswordInput } from './password-input';

type VerificationStatus = {
  email: { verified: boolean; verifiedAt: string | null };
  emailChange: {
    pending: boolean;
    requestedAt: string | null;
    expiresAt: string | null;
    currentAddressConfirmed: boolean;
    proposedAddressConfirmed: boolean;
  };
};

type MfaStatus = { enabled: boolean };

export function VerificationSettings() {
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaStatusLoaded, setMfaStatusLoaded] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadStatus() {
    setStatus(await get<VerificationStatus>('/identity/verification-status'));
  }

  useEffect(() => {
    void loadStatus().catch(() => setMessage('Unable to load verification status.'));
    void get<MfaStatus>('/identity/mfa/status')
      .then(({ enabled }) => {
        setMfaEnabled(enabled);
        setMfaStatusLoaded(true);
      })
      .catch(() => setMessage('Unable to load MFA status.'));
  }, []);

  async function requestChange(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const { assertion } = await api<{ assertion: string }>('/identity/mfa/step-up', {
        method: 'POST',
        body: JSON.stringify({
          action: 'email.change.request',
          password,
          ...(mfaEnabled ? { code: mfaCode } : {}),
        }),
      });
      await api('/identity/email-change', {
        method: 'POST',
        headers: { 'X-Step-Up-Assertion': assertion },
        body: JSON.stringify({ email }),
      });
      setEmail('');
      setPassword('');
      setMfaCode('');
      await loadStatus();
      setMessage('If eligible, confirmation links were sent to both the current and proposed email addresses.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request an email change.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelChange() {
    setMessage('');
    setBusy(true);
    try {
      await remove('/identity/email-change');
      await loadStatus();
      setMessage('The pending email change was cancelled.');
    } catch {
      setMessage('Unable to cancel the pending email change.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-6 space-y-5" aria-labelledby="verification-heading">
      <div>
        <h2 id="verification-heading" className="text-xl font-bold">Account verification</h2>
        <p className="mt-1 text-sm text-ink/60">
          Email verification is shown independently. Phone verification is managed in your profile settings; identity, business, and age verification are not available.
        </p>
      </div>
      {!status ? <p>Loading verification status...</p> : (
        <>
          <p>
            Email: <strong>{status.email.verified ? 'Verified' : 'Not verified'}</strong>
          </p>
          {status.emailChange.pending ? (
            <div className="space-y-3 rounded-xl bg-sand p-4">
              <p>Pending email change. Both your current and proposed email addresses must be confirmed before it takes effect.</p>
              <p className="text-sm">
                Current address: {status.emailChange.currentAddressConfirmed ? 'confirmed' : 'waiting'}.
                {' '}Proposed address: {status.emailChange.proposedAddressConfirmed ? 'confirmed' : 'waiting'}.
              </p>
              <button type="button" className="button-quiet" onClick={cancelChange} disabled={busy}>
                Cancel email change
              </button>
            </div>
          ) : (
            <form onSubmit={requestChange} className="space-y-3">
              <p className="text-sm text-ink/60">
                We will send separate confirmation links to your current email and the proposed address. Your current email stays active until both are confirmed.
              </p>
              <p className="text-sm text-ink/60">
                Confirm your password{mfaEnabled ? ' and an authenticator or recovery code' : ''} to authorize this change.
              </p>
              <label className="block text-sm font-bold">
                New email address
                <input
                  className="field mt-1"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="block text-sm font-bold">
                Current password
                <PasswordInput
                  label="Current password"
                  className="field mt-1"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              {mfaEnabled && (
                <label className="block text-sm font-bold">
                  Authenticator or backup code
                  <input
                    className="field mt-1"
                    autoComplete="one-time-code"
                    value={mfaCode}
                    onChange={(event) => setMfaCode(event.target.value)}
                    required
                  />
                </label>
              )}
              <button className="button-primary" disabled={busy || !mfaStatusLoaded}>
                {busy ? 'Sending...' : 'Request email change'}
              </button>
            </form>
          )}
        </>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
