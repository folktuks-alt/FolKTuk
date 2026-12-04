'use client';

import { FormEvent, useState } from 'react';
import { api } from '../../../lib/api';

const LEGAL_HOLD_REASONS = [
  'LEGAL_PROCESS',
  'REGULATORY_REQUIREMENT',
  'SAFETY_INVESTIGATION',
  'PRIVACY_OBLIGATION',
] as const;

type LegalHoldReason = (typeof LEGAL_HOLD_REASONS)[number];
type LegalHoldAction = 'APPLY' | 'RELEASE';
type LegalHoldRequest = {
  userId: string;
  action: LegalHoldAction;
  reason: LegalHoldReason;
};

function reasonLabel(reason: LegalHoldReason) {
  return reason.toLowerCase().replace(/_/g, ' ');
}

function findLegalHoldReason(value: string) {
  return LEGAL_HOLD_REASONS.find((reason) => reason === value);
}

export default function AdminUsers() {
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState<LegalHoldAction>('APPLY');
  const [reason, setReason] = useState<LegalHoldReason>('LEGAL_PROCESS');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retryRequest, setRetryRequest] = useState<LegalHoldRequest | null>(null);

  async function submitRequest(request: LegalHoldRequest) {
    const actionText = request.action === 'APPLY' ? 'apply' : 'release';
    const confirmed = window.confirm(
      `Confirm ${actionText} of a ${reasonLabel(request.reason)} legal hold for account ${request.userId}?`,
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    setRetryRequest(null);
    try {
      const basePath = `/identity/account-management/${encodeURIComponent(request.userId)}/legal-hold`;
      const path = request.action === 'RELEASE' ? `${basePath}/release` : basePath;
      await api<unknown>(path, {
        method: 'POST',
        body: JSON.stringify({ reason: request.reason }),
      });
      setNotice(`Account legal hold ${request.action === 'APPLY' ? 'applied' : 'released'}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The legal-hold request could not be completed.');
      setRetryRequest(request);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedUserId = userId.trim();
    if (!normalizedUserId) return;
    void submitRequest({ userId: normalizedUserId, action, reason });
  }

  return (
    <div className="space-y-6">
      <header className="card">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Account operations</p>
        <h1 className="mt-2 text-3xl font-black">User Management</h1>
        <p className="mt-3 max-w-3xl text-ink/65">
          Only the existing Legal Privacy Officer account legal-hold actions are available here.
          All other user operations remain subject to approved backend capabilities.
        </p>
      </header>

      <section className="card space-y-4" aria-labelledby="user-directory-status">
        <h2 id="user-directory-status" className="text-xl font-bold">
          Administrative user directory unavailable
        </h2>
        <p role="status" className="text-ink/65">
          The current API has no administrative user search, directory, account-status or legal-hold
          status listing. This page does not substitute public-profile or self-service APIs, and
          therefore has no user-result pagination.
        </p>
      </section>

      <section className="card space-y-5" aria-labelledby="account-legal-hold-title">
        <div>
          <h2 id="account-legal-hold-title" className="text-xl font-bold">Account legal holds</h2>
          <p className="mt-1 text-sm text-ink/60">
            Apply or release a hold only for a known user ID. The backend verifies the account and
            records the authorized action and reason.
          </p>
        </div>

        {error && <p role="alert" className="text-sm text-coral">{error}</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}

        <form className="space-y-4" onSubmit={handleSubmit} aria-busy={busy}>
          <label className="block space-y-2 text-sm font-semibold">
            Target user ID
            <input
              className="field"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              autoComplete="off"
              required
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2 text-sm font-semibold">
              Action
              <select
                className="field"
                value={action}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === 'APPLY' || value === 'RELEASE') setAction(value);
                }}
              >
                <option value="APPLY">Apply legal hold</option>
                <option value="RELEASE">Release legal hold</option>
              </select>
            </label>
            <label className="block space-y-2 text-sm font-semibold">
              Reason
              <select
                className="field"
                value={reason}
                onChange={(event) => {
                  const selectedReason = findLegalHoldReason(event.currentTarget.value);
                  if (selectedReason) setReason(selectedReason);
                }}
              >
                {LEGAL_HOLD_REASONS.map((value) => (
                  <option key={value} value={value}>{reasonLabel(value)}</option>
                ))}
              </select>
            </label>
          </div>

          <button className="button-primary" type="submit" disabled={busy || !userId.trim()}>
            {busy
              ? `${action === 'APPLY' ? 'Applying' : 'Releasing'} legal hold…`
              : action === 'APPLY' ? 'Apply legal hold' : 'Release legal hold'}
          </button>
        </form>

        {retryRequest && (
          <div className="space-y-2" role="alert">
            <p className="text-sm">
              The result was not confirmed. Retrying may be rejected if the previous request completed.
            </p>
            <button
              className="button-quiet"
              type="button"
              disabled={busy}
              onClick={() => void submitRequest(retryRequest)}
            >
              Retry legal-hold request
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
