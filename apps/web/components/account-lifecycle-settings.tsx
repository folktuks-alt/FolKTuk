'use client';

import { FormEvent, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from './auth-context';
import { PasswordInput } from './password-input';
import { post } from '../lib/api';

type LifecycleResult = {
  notificationSent: boolean;
};

export function AccountLifecycleSettings() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { clearAuthentication } = useAuth();
  const [dialog, setDialog] = useState<'deactivate' | 'delete' | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function closeDialog() {
    setDialog(null);
    setPassword('');
    setConfirmation('');
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dialog) return;
    setBusy(true);
    setError('');
    try {
      const endpoint = dialog === 'deactivate'
        ? '/identity/account/deactivation'
        : '/identity/account/deletion';
      const body = dialog === 'deactivate'
        ? { currentPassword: password, confirmation }
        : { currentPassword: password, confirmation };
      const result = await post<LifecycleResult>(endpoint, body);
      clearAuthentication();
      router.replace(
        `/login?accountLifecycle=${dialog === 'deactivate' ? 'deactivated' : 'deletion-scheduled'}${result.notificationSent ? '' : '&notifications=failed'}`,
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update account status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-6 space-y-5" aria-labelledby="account-lifecycle-heading">
      {searchParams.get('accountLifecycleAction') === 'deletion_cancelled' && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Your deletion request was cancelled and your account is active again.
        </p>
      )}
      {searchParams.get('accountLifecycleAction') === 'reactivated' && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Your account is reactivated and visible again.
        </p>
      )}
      <div>
        <h2 id="account-lifecycle-heading" className="text-xl font-bold">Account status</h2>
        <p className="mt-1 text-sm text-ink/60">
          Deactivation is reversible and keeps your content. Deletion removes your account and personal content after a cancellation period.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-sand p-4">
          <h3 className="font-bold">Temporarily deactivate</h3>
          <p className="mt-2 text-sm text-ink/65">
            Your account and posts are hidden from discovery. Your content and relationships are preserved. Sign in with your password to reactivate.
          </p>
          <button
            type="button"
            className="button-quiet mt-4"
            onClick={() => setDialog('deactivate')}
          >
            Deactivate account
          </button>
        </div>
        <div className="rounded-xl border border-coral/30 p-4">
          <h3 className="font-bold">Permanently delete</h3>
          <p className="mt-2 text-sm text-ink/65">
            Your account is hidden and sessions end immediately. Sign in within 30 days to cancel. Deletion completes within 7 days after that period, unless a legal hold applies.
          </p>
          <button
            type="button"
            className="button-quiet mt-4 text-coral"
            onClick={() => setDialog('delete')}
          >
            Delete account
          </button>
        </div>
      </div>

      {dialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifecycle-dialog-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
        >
          <form onSubmit={submit} className="card w-full max-w-lg space-y-4">
            <h3 id="lifecycle-dialog-heading" className="text-xl font-bold">
              {dialog === 'deactivate' ? 'Confirm account deactivation' : 'Confirm permanent deletion'}
            </h3>
            {dialog === 'deactivate' ? (
              <p className="text-sm text-ink/70">
                You will be signed out. Your account and content will be hidden until you sign in again.
              </p>
            ) : (
              <p className="text-sm text-ink/70">
                You will be signed out and hidden immediately. After the 30-day cancellation period, your profile, posts, comments, and personal account data are permanently removed. Community pages and other members’ content are preserved. Backups expire within 30 days after deletion; an authorized legal hold may delay deletion.
              </p>
            )}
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
            <label className="block text-sm font-bold">
              Type {dialog === 'deactivate' ? 'DEACTIVATE' : 'DELETE MY ACCOUNT'} to confirm
              <input
                className="field mt-1"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </label>
            {error && <p role="alert" className="text-sm text-coral">{error}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" className="button-quiet" onClick={closeDialog} disabled={busy}>
                Cancel
              </button>
              <button className="button-primary" disabled={busy}>
                {busy
                  ? 'Processing...'
                  : dialog === 'deactivate'
                    ? 'Confirm deactivation'
                    : 'Schedule deletion'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
