'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../components/auth-context';

const initialForm = {
  displayName: '',
  folkId: 'f@',
  email: '',
  dateOfBirth: '',
  password: '',
  termsAccepted: false,
  privacyAccepted: false,
  marketingConsent: false,
};

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const result = await register(form);
      window.location.assign(`/verify-email?delivery=${result.verificationDelivery}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register');
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="text-3xl font-black">Join the gathering</h1>
        <p className="mt-2 text-ink/60">
          Create your FolkTuk identity. You must verify your email before your account can be activated.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-4">
          {error && <p className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
          <label className="block text-sm font-bold">
            Display name
            <input className="field mt-1" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required />
          </label>
          <label className="block text-sm font-bold">
            Folk ID
            <input className="field mt-1" value={form.folkId} onChange={(event) => setForm({ ...form, folkId: event.target.value.toLowerCase() })} pattern="^f@[a-z0-9_]{3,30}$" required />
            <span className="mt-1 block text-xs font-normal text-ink/60">Must begin with f@ and be unique.</span>
          </label>
          <label className="block text-sm font-bold">
            Email address
            <input className="field mt-1" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </label>
          <label className="block text-sm font-bold">
            Date of birth
            <input className="field mt-1" type="date" value={form.dateOfBirth} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} required />
            <span className="mt-1 block text-xs font-normal text-ink/60">You must be at least 15 years old to register.</span>
          </label>
          <label className="block text-sm font-bold">
            Password
            <input className="field mt-1" type="password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={form.termsAccepted} onChange={(event) => setForm({ ...form, termsAccepted: event.target.checked })} required />
            <span>I accept the <Link className="font-bold text-moss" href="/terms">Terms of Service</Link>.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={form.privacyAccepted} onChange={(event) => setForm({ ...form, privacyAccepted: event.target.checked })} required />
            <span>I accept the <Link className="font-bold text-moss" href="/privacy">Privacy Policy</Link>.</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-ink/70">
            <input type="checkbox" checked={form.marketingConsent} onChange={(event) => setForm({ ...form, marketingConsent: event.target.checked })} />
            <span>Send me optional FolkTuk news and marketing.</span>
          </label>
          <button className="button-primary w-full">Create account</button>
          <p className="text-center text-sm text-ink/60">Already a member? <Link className="font-bold text-moss" href="/login">Log in</Link></p>
        </form>
      </div>
    </div>
  );
}
