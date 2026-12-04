'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../components/auth-context';
import { PasswordInput } from '../../../components/password-input';
import { post } from '../../../lib/api';

type RecoveryState = 'request' | 'complete' | 'done';

export default function PasswordRecoveryPage() {
  const { clearAuthentication } = useAuth();
  const [state, setState] = useState<RecoveryState>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const linkToken = fragment.get('token') ?? '';
    const flow = fragment.get('flow');
    url.hash = '';
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    if (linkToken && (flow === 'password-reset' || flow === null)) {
      setToken(linkToken);
      setState('complete');
    }
  }, []);

  async function requestReset(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const result = await post<{ message: string }>('/identity/password-recovery', { email });
      setMessage(result.message);
    } catch {
      setMessage('Unable to request recovery right now. Please try again later.');
    } finally {
      setLoading(false);
    }
  }

  async function completeReset(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      await post('/identity/password-recovery/complete', { token, newPassword });
      setState('done');
      clearAuthentication();
      window.location.replace('/login?passwordReset=1');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'This recovery link is invalid, expired, or has already been used.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">Recover your password</h1>
        {state === 'request' && (
          <form onSubmit={requestReset} className="space-y-4">
            <p>Enter your registered email. If an eligible account matches, recovery instructions will be sent.</p>
            <label className="block space-y-2">
              <span>Email address</span>
              <input
                className="field"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <button className="button-primary w-full" disabled={loading}>
              {loading ? 'Requesting…' : 'Send recovery instructions'}
            </button>
          </form>
        )}
        {state === 'complete' && (
          <form onSubmit={completeReset} className="space-y-4">
            <p>Choose a new password. You will need to sign in again on your devices.</p>
            <label className="block space-y-2">
              <span>New password</span>
              <PasswordInput
                label="New password"
                className="field"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </label>
            <button className="button-primary w-full" disabled={loading || !token}>
              {loading ? 'Updating…' : 'Reset password'}
            </button>
          </form>
        )}
        {state === 'done' && <p>Password reset complete. Sign in with your new password.</p>}
        {message && <p role="status">{message}</p>}
        <Link className="font-bold text-moss" href="/login">Return to sign in</Link>
      </div>
    </div>
  );
}
