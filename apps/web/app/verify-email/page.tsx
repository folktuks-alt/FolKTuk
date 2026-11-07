'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { post } from '../../lib/api';

export default function VerifyEmailPage() {
  return <Suspense fallback={<div className="mx-auto max-w-md"><div className="card">Loading verification...</div></div>}><VerifyEmailContent /></Suspense>;
}

function VerifyEmailContent() {
  const params = useSearchParams();
  const queryToken = params.get('token');
  const delivery = params.get('delivery');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(queryToken);
  const [state, setState] = useState(queryToken ? 'verifying' : 'pending');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (queryToken) return;
    const fragmentToken = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (!fragmentToken) return;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setToken(fragmentToken);
    setState('verifying');
  }, [queryToken]);

  useEffect(() => {
    if (!token || state !== 'verifying') return;
    void post('/identity/verify-email', { token })
      .then(() => { setState('success'); setMessage('Your email is verified. You can now sign in.'); })
      .catch((error: unknown) => { setState('failed'); setMessage(error instanceof Error ? error.message : 'This verification link is invalid or expired.'); });
  }, [state, token]);

  async function resend() {
    setMessage('');
    try {
      await post('/identity/resend-verification', { email });
      setMessage('If the account exists and is eligible, a new verification email will be sent.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request another email.');
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">Verify your email</h1>
        {state === 'success' ? <p>{message}</p> : state === 'failed' ? <p className="text-coral">{message}</p> : (
          <>
            <p>{delivery === 'unconfigured' ? 'Email delivery is not configured yet. An administrator must configure it before a verification email can be sent.' : 'If registration or resend is eligible, a verification link will be sent. Check your inbox before signing in.'}</p>
            <label className="block text-sm font-bold">Email address<input className="field mt-1" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <button type="button" className="button-primary w-full" onClick={resend}>Request another verification email</button>
          </>
        )}
        <Link className="font-bold text-moss" href="/login">Go to sign in</Link>
      </div>
    </div>
  );
}
