'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { post } from '../../lib/api';
import { useAuth } from '../../components/auth-context';

type VerificationFlow = 'activation' | 'email-change';
type PageState = 'pending' | 'verifying' | 'success' | 'waiting' | 'failed';

export default function VerifyEmailPage() {
  const { clearAuthentication } = useAuth();
  const [delivery, setDelivery] = useState('');
  const [email, setEmail] = useState('');
  const [flow, setFlow] = useState<VerificationFlow>('activation');
  const [state, setState] = useState<PageState>('pending');
  const [message, setMessage] = useState('');
  const verificationStarted = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    setDelivery(url.searchParams.get('delivery') ?? '');
    const fragment = new URLSearchParams(url.hash.slice(1));
    const fragmentToken = fragment.get('token');
    const fragmentFlow = fragment.get('flow');
    if (url.searchParams.has('token')) url.searchParams.delete('token');
    url.hash = '';
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);

    if (!fragmentToken || verificationStarted.current) return;
    verificationStarted.current = true;
    const verificationFlow = fragmentFlow === 'email-change' ? 'email-change' : 'activation';
    setFlow(verificationFlow);
    setState('verifying');

    async function verify() {
      try {
        if (verificationFlow === 'activation') {
          await post('/identity/verify-email', { token: fragmentToken });
          setState('success');
          setMessage('Your email is verified. You can now sign in.');
          return;
        }

        const result = await post<{
          confirmed: boolean;
          completed: boolean;
          notificationsSent?: boolean;
        }>('/identity/email-change/confirm', { token: fragmentToken });
        if (!result.completed) {
          setState('waiting');
          setMessage('This address is confirmed. Your current email remains active until the other address is confirmed.');
          return;
        }
        clearAuthentication();
        window.location.replace(
          result.notificationsSent
            ? '/login?emailChanged=1'
            : '/login?emailChanged=1&notifications=failed',
        );
      } catch {
        setState('failed');
        setMessage(
          verificationFlow === 'activation'
            ? 'This link is invalid, expired, or has already been used. Request a new verification email if needed.'
            : 'This link is invalid, expired, or has already been used. If the change completed in another tab, sign in with your new email.',
        );
      }
    }

    void verify();
  }, [clearAuthentication]);

  async function resend() {
    setMessage('');
    try {
      await post('/identity/resend-verification', { email });
      setMessage('If the account exists and is eligible, a new verification email will be sent.');
    } catch {
      setMessage('Unable to request another email right now. Please try again later.');
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">
          {flow === 'email-change' ? 'Confirm email change' : 'Verify your email'}
        </h1>
        {message && (
          <p role={state === 'failed' ? 'alert' : 'status'} className={state === 'failed' ? 'text-coral' : ''}>
            {message}
          </p>
        )}
        {state === 'pending' && (
          <>
            <p>
              {delivery === 'unconfigured'
                ? 'Email delivery is not configured yet. An administrator must configure it before a verification email can be sent.'
                : 'If registration or resend is eligible, a verification link will be sent. Check your inbox before signing in.'}
            </p>
            <label className="block text-sm font-bold">
              Email address
              <input
                className="field mt-1"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <button type="button" className="button-primary w-full" onClick={resend}>
              Request another verification email
            </button>
          </>
        )}
        {state === 'verifying' && <p>Confirming your email...</p>}
        {state === 'success' && <p>Your email verification is complete.</p>}
        {state === 'waiting' && <p>Waiting for confirmation from the other email address.</p>}
        <Link className="font-bold text-moss" href="/login">Go to sign in</Link>
      </div>
    </div>
  );
}
