'use client';

import { MfaSettings } from '../../../components/mfa-settings';
import { SecuritySettings } from '../../../components/security-settings';
import { useAuth } from '../../../components/auth-context';

function formatCreatedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleDateString();
}

export default function AdminSecurity() {
  const { user } = useAuth();

  if (!user) {
    return (
      <section className="card" role="status">
        <h1 className="text-2xl font-bold">Loading your account</h1>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="card" aria-labelledby="admin-security-title">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">My account</p>
        <h1 id="admin-security-title" className="mt-2 text-3xl font-black">
          Account &amp; Security
        </h1>
        <p className="mt-3 text-ink/65">
          Review your own account details and secure your signed-in sessions.
        </p>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-ink/60">Display name</dt>
            <dd className="font-semibold">{user.profile?.displayName || 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink/60">Folk ID</dt>
            <dd className="font-semibold">{user.profile?.username || 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink/60">Email address</dt>
            <dd className="font-semibold">{user.email || 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink/60">Member since</dt>
            <dd className="font-semibold">{formatCreatedAt(user.createdAt)}</dd>
          </div>
        </dl>
      </section>

      <MfaSettings allowSensitiveProvisioning={false} requireConfirmation />
      <SecuritySettings requireConfirmation />
    </div>
  );
}
