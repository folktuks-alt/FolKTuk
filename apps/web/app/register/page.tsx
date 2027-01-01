'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../components/auth-context';
import { PasswordInput } from '../../components/password-input';

const initialForm = {
  firstName: '',
  lastName: '',
  displayName: '',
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
  const [registered, setRegistered] = useState<{
    folkId: string;
    verificationDelivery: string;
  } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const result = await register(form);
      if (result.folkId) {
        setRegistered({
          folkId: result.folkId,
          verificationDelivery: result.verificationDelivery,
        });
        return;
      }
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
        {registered ? (
          <div className="mt-8 space-y-4" role="status">
            <h2 className="text-xl font-bold">Your account is ready for email verification</h2>
            <p>Your Folk ID is <strong className="text-moss">{registered.folkId}</strong>.</p>
            <p className="text-sm text-ink/60">
              We generated it from your first and last names. Those name details are not stored separately.
              You can edit your Folk ID in Profile Settings once every 30 days.
            </p>
            <Link
              className="button-primary block w-full text-center"
              href={`/verify-email?delivery=${registered.verificationDelivery}`}
            >
              Continue to email verification
            </Link>
          </div>
        ) : (
        <form onSubmit={submit} className="mt-8 space-y-4">
          {error && <p className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
          <label className="block text-sm font-bold">
            First name
            <input className="field mt-1" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required />
          </label>
          <label className="block text-sm font-bold">
            Last name
            <input className="field mt-1" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required />
          </label>
          <label className="block text-sm font-bold">
            Display name
            <input className="field mt-1" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required />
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
            <PasswordInput
              label="Password"
              className="field mt-1"
              minLength={8}
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              required
            />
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
        )}
      </div>
    </div>
  );
}
