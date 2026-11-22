'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, get } from '../lib/api';
import { useAuth } from './auth-context';

type MfaStatus = {
  enabled: boolean;
  enrollmentPending: boolean;
  activatedAt: string | null;
};

type Enrollment = {
  provisioningUri: string;
  qrCodeDataUrl: string;
  expiresAt: string;
};

type StepUpAction =
  | 'mfa.enrollment.start'
  | 'mfa.enrollment.confirm'
  | 'mfa.disable'
  | 'mfa.backup-codes.regenerate';

export function MfaSettings() {
  const router = useRouter();
  const { clearAuthentication } = useAuth();
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [needsReauthentication, setNeedsReauthentication] = useState(false);

  useEffect(() => {
    get<MfaStatus>('/identity/mfa/status')
      .then(setStatus)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Unable to load MFA settings.');
      });
  }, []);

  async function issueAssertion(action: StepUpAction) {
    const result = await api<{ assertion: string }>('/identity/mfa/step-up', {
      method: 'POST',
      body: JSON.stringify({
        action,
        password,
        ...(status?.enabled ? { code } : {}),
      }),
    });
    return result.assertion;
  }

  async function startEnrollment(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const assertion = await issueAssertion('mfa.enrollment.start');
      const result = await api<Enrollment>('/identity/mfa/enrollment', {
        method: 'POST',
        headers: { 'X-Step-Up-Assertion': assertion },
      });
      setEnrollment(result);
      setNotice('Scan the QR code with your authenticator app, then enter its current code.');
      setPassword('');
    });
  }

  async function confirmEnrollment(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const assertion = await issueAssertion('mfa.enrollment.confirm');
      const result = await api<{ enabled: true; backupCodes: string[] }>(
        '/identity/mfa/enrollment/confirm',
        {
          method: 'POST',
          headers: { 'X-Step-Up-Assertion': assertion },
          body: JSON.stringify({ code }),
        },
      );
      setBackupCodes(result.backupCodes);
      setStatus({ enabled: true, enrollmentPending: false, activatedAt: new Date().toISOString() });
      setEnrollment(null);
      setCode('');
      setPassword('');
      setNotice('MFA is enabled. Save these recovery codes now; they will not be shown again.');
    });
  }

  async function regenerateBackupCodes() {
    await run(async () => {
      const assertion = await issueAssertion('mfa.backup-codes.regenerate');
      const result = await api<{ backupCodes: string[] }>(
        '/identity/mfa/backup-codes/regenerate',
        { method: 'POST', headers: { 'X-Step-Up-Assertion': assertion } },
      );
      setBackupCodes(result.backupCodes);
      setCode('');
      setPassword('');
      setNotice('Previous recovery codes were invalidated. Save this new set now.');
    });
  }

  async function disableMfa() {
    await run(async () => {
      const assertion = await issueAssertion('mfa.disable');
      await api('/identity/mfa/disable', {
        method: 'POST',
        headers: { 'X-Step-Up-Assertion': assertion },
      });
      setStatus({ enabled: false, enrollmentPending: false, activatedAt: null });
      setBackupCodes([]);
      setCode('');
      setPassword('');
      setNeedsReauthentication(true);
      setNotice('MFA was disabled and your sessions were revoked. Sign in again.');
    });
  }

  async function run(operation: () => Promise<void>) {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await operation();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update MFA settings.');
    } finally {
      setLoading(false);
    }
  }

  function finishSecurityChange() {
    setBackupCodes([]);
    clearAuthentication();
    router.push('/login');
  }

  return (
    <section className="card mt-6 space-y-4" aria-labelledby="mfa-title">
      <div>
        <h2 id="mfa-title" className="text-xl font-bold">Two-factor authentication</h2>
        <p className="mt-1 text-sm text-ink/60">
          Use an authenticator app and one-time recovery codes to protect your account.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-coral">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {status?.enabled && !backupCodes.length && (
        <p role="status">Authenticator-based two-factor authentication is enabled.</p>
      )}
      {!status?.enabled && !enrollment && (
        <form onSubmit={startEnrollment} className="space-y-3">
          <label className="block space-y-2">
            <span>Current password</span>
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="button-primary" disabled={loading || !status}>
            Set up authenticator
          </button>
        </form>
      )}
      {enrollment && (
        <form onSubmit={confirmEnrollment} className="space-y-3">
          <img
            src={enrollment.qrCodeDataUrl}
            alt="QR code for authenticator enrollment"
            className="h-52 w-52"
          />
          <details>
            <summary className="cursor-pointer">Can’t scan the QR code?</summary>
            <code className="mt-2 block break-all text-sm">{enrollment.provisioningUri}</code>
          </details>
          <label className="block space-y-2">
            <span>Current authenticator code</span>
            <input
              className="field"
              autoComplete="one-time-code"
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
            />
          </label>
          <label className="block space-y-2">
            <span>Confirm current password</span>
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="button-primary" disabled={loading}>Verify and enable</button>
        </form>
      )}
      {status?.enabled && !backupCodes.length && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="button-quiet"
            disabled={loading || !password || !code}
            onClick={regenerateBackupCodes}
          >
            Regenerate recovery codes
          </button>
          <button
            type="button"
            className="button-quiet"
            disabled={loading || !password || !code}
            onClick={disableMfa}
          >
            Disable two-factor authentication
          </button>
          <div className="basis-full grid gap-3 sm:grid-cols-2">
            <label className="block space-y-2">
              <span>Current password</span>
              <input
                className="field"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="block space-y-2">
              <span>Authenticator or recovery code</span>
              <input
                className="field"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
          </div>
        </div>
      )}
      {backupCodes.length > 0 && (
        <div className="space-y-3" aria-live="polite">
          <ul className="grid gap-2 rounded-xl bg-sand p-4 font-mono sm:grid-cols-2">
            {backupCodes.map((backupCode) => <li key={backupCode}>{backupCode}</li>)}
          </ul>
          <p className="text-sm">Store these codes somewhere private and secure.</p>
          <button type="button" className="button-primary" onClick={finishSecurityChange}>
            I’ve saved my codes — sign in again
          </button>
        </div>
      )}
      {needsReauthentication && !backupCodes.length && (
        <button type="button" className="button-primary" onClick={finishSecurityChange}>
          Sign in again
        </button>
      )}
      {status?.enrollmentPending && !enrollment && (
        <p role="status">A pending enrollment exists. Restart setup to create a fresh QR code.</p>
      )}
    </section>
  );
}
