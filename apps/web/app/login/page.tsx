'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/auth-context';
import { PasswordInput } from '../../components/password-input';

export default function Login() {
  const { login, completeMfaLogin } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailChanged, setEmailChanged] = useState(false);
  const [notificationIssue, setNotificationIssue] = useState(false);
  const [passwordReset, setPasswordReset] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [accountLifecycle, setAccountLifecycle] = useState('');
  const [mfaChallenge, setMfaChallenge] = useState('');
  const [mfaExpiresAt, setMfaExpiresAt] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmailChanged(params.get('emailChanged') === '1');
    setNotificationIssue(params.get('notifications') === 'failed');
    setPasswordReset(params.get('passwordReset') === '1');
    setPasswordChanged(params.get('passwordChanged') === '1');
    setAccountLifecycle(params.get('accountLifecycle') ?? '');
  }, []);

  useEffect(() => {
    if (!mfaChallenge || !mfaExpiresAt) return;
    const remaining = Date.parse(mfaExpiresAt) - Date.now();
    if (remaining <= 0) {
      setMfaChallenge('');
      setMfaExpiresAt('');
      setMfaCode('');
      setError('Your sign-in challenge expired. Sign in again.');
      return;
    }
    const timeout = window.setTimeout(() => {
      setMfaChallenge('');
      setMfaExpiresAt('');
      setMfaCode('');
      setError('Your sign-in challenge expired. Sign in again.');
    }, remaining);
    return () => window.clearTimeout(timeout);
  }, [mfaChallenge, mfaExpiresAt]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    const completingMfa = Boolean(mfaChallenge);
    try {
      let accountLifecycleAction: 'reactivated' | 'deletion_cancelled' | null;
      if (mfaChallenge) {
        accountLifecycleAction = await completeMfaLogin(mfaChallenge, mfaCode);
      } else {
        const result = await login(identifier, password);
        if (result.mfaRequired) {
          setMfaChallenge(result.challenge);
          setMfaExpiresAt(result.expiresAt);
          setPassword('');
          return;
        }
        accountLifecycleAction = result.accountLifecycleAction ?? null;
      }
      router.push(accountLifecycleAction
        ? `/profile?accountLifecycleAction=${accountLifecycleAction}`
        : '/');
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to log in');
      if (completingMfa) {
        setMfaChallenge('');
        setMfaExpiresAt('');
        setMfaCode('');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthForm
      title="Welcome back"
      subtitle="Pick up where you left off."
      onSubmit={submit}
      error={error}
    >
      {emailChanged && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Your email address was changed. Sign in again with the new address.
          {notificationIssue && ' A security notification could not be delivered.'}
        </p>
      )}
      {passwordReset && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Your password was reset. Sign in with your new password.
        </p>
      )}
      {passwordChanged && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Your password was changed and active sessions were revoked. Sign in again.
        </p>
      )}
      {accountLifecycle && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          {accountLifecycle === 'deactivated'
            ? 'Your account is deactivated. Sign in to reactivate it.'
            : 'Your account deletion is scheduled. Sign in within 30 days to cancel it.'}
          {notificationIssue && ' A lifecycle notification could not be delivered.'}
        </p>
      )}
      {mfaChallenge ? (
        <>
          <p role="status">Enter an authenticator or backup code to finish signing in.</p>
          <label className="block space-y-2">
            <span>Authenticator or backup code</span>
            <input
              className="field"
              autoComplete="one-time-code"
              inputMode="text"
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value)}
              required
            />
          </label>
          <button className="button-primary" disabled={loading}>
            {loading ? 'Verifying…' : 'Verify and log in'}
          </button>
          <button
            type="button"
            className="button-quiet"
            onClick={() => {
              setMfaChallenge('');
              setMfaExpiresAt('');
              setMfaCode('');
              setIdentifier('');
              setPassword('');
            }}
          >
            Use a different account
          </button>
        </>
      ) : (
        <>
          <label className="block space-y-2">
            <span>Email or Folk ID</span>
            <input
              className="field"
              autoComplete="username"
              placeholder="Email or Folk ID (f@...)"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              required
            />
          </label>
          <label className="block space-y-2">
            <span>Password</span>
            <PasswordInput
              label="Password"
              className="field"
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="button-primary" disabled={loading}>
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </>
      )}
      <p className="text-center text-sm">
        <Link className="font-bold text-moss" href="/recover/password">Forgot password?</Link>
        {' · '}
        <Link className="font-bold text-moss" href="/recover/account">Can’t access your email?</Link>
      </p>
      <p className="text-center text-sm text-ink/60">
        New here? <Link className="font-bold text-moss" href="/register">Create an account</Link>
      </p>
    </AuthForm>
  );
}

function AuthForm({
  title,
  subtitle,
  error,
  onSubmit,
  children,
}: {
  title: string;
  subtitle: string;
  error: string;
  onSubmit: (event: FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="text-3xl font-black">{title}</h1>
        <p className="mt-2 text-ink/60">{subtitle}</p>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {error && (
            <p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">
              {error}
            </p>
          )}
          {children}
        </form>
      </div>
    </div>
  );
}
