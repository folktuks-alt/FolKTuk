'use client';

import { FormEvent, useEffect, useState } from 'react';
import { get, post, remove } from '../lib/api';

type PhoneStatus = {
  phoneNumber: string | null;
  verified: boolean;
  verifiedAt: string | null;
};

export function PhoneVerificationSettings() {
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [code, setCode] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function loadStatus() {
    setStatus(await get<PhoneStatus>('/identity/profile/phone'));
  }

  useEffect(() => {
    void loadStatus()
      .catch(() => setMessage('Unable to load phone verification status.'))
      .finally(() => setLoading(false));
  }, []);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      await post('/identity/profile/phone/request', { phoneNumber });
      setCodeRequested(true);
      setMessage('Verification code sent. Enter it to verify your phone number.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to send a verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      await post('/identity/profile/phone/confirm', { code });
      await loadStatus();
      setCode('');
      setCodeRequested(false);
      setPhoneNumber('');
      setMessage('Phone number verified.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to verify your phone number.');
    } finally {
      setBusy(false);
    }
  }

  async function removePhone() {
    setMessage('');
    setBusy(true);
    try {
      await remove('/identity/profile/phone');
      await loadStatus();
      setMessage('Phone number removed.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to remove your phone number.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-6 space-y-4" aria-labelledby="phone-verification-heading">
      <div>
        <h2 id="phone-verification-heading" className="text-xl font-bold">Phone number (optional)</h2>
        <p className="mt-1 text-sm text-ink/60">
          Add and verify a phone number only if you choose. It stays private and is not required to register.
        </p>
      </div>
      {loading ? <p>Loading phone status...</p> : status?.verified ? (
        <div className="space-y-3">
          <p>Phone: <strong>{status.phoneNumber}</strong> — verified</p>
          <button type="button" className="button-quiet" onClick={removePhone} disabled={busy}>
            Remove phone number
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={requestCode} className="space-y-3">
            <label className="block text-sm font-bold">
              Phone number
              <input
                className="field mt-1"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                pattern="\+[1-9]\d{7,14}"
                placeholder="+971501234567"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                required
              />
            </label>
            <button className="button-primary" disabled={busy}>
              {busy ? 'Sending...' : 'Send verification code'}
            </button>
          </form>
          {codeRequested && (
            <form onSubmit={confirmCode} className="space-y-3">
              <label className="block text-sm font-bold">
                Verification code
                <input
                  className="field mt-1"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                />
              </label>
              <button className="button-primary" disabled={busy}>
                {busy ? 'Verifying...' : 'Verify phone number'}
              </button>
            </form>
          )}
        </>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
