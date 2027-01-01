'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { post } from '../../../lib/api';

type RecoveryType = 'LOST_EMAIL' | 'COMPROMISED_ACCOUNT';

export default function AccountRecoveryPage() {
  const [type, setType] = useState<RecoveryType>('LOST_EMAIL');
  const [identifier, setIdentifier] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [replacementEmail, setReplacementEmail] = useState('');
  const [ownershipStatement, setOwnershipStatement] = useState('');
  const [caseReference, setCaseReference] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await post<{ submitted: boolean; caseReference: string }>(
        '/identity/recovery-cases',
        {
          type,
          identifier,
          contactEmail,
          ...(type === 'LOST_EMAIL' ? { replacementEmail } : {}),
          ownershipStatement,
        },
      );
      setCaseReference(result.caseReference);
    } catch {
      setError('Unable to submit the recovery request. Please check the details and try again later.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">Account recovery request</h1>
        {caseReference ? (
          <div className="space-y-4">
            <p role="status">
              Your request was received. If you provided an email address, check it for a private case-access link.
              A reviewer will assess ownership before any account is restored.
            </p>
            <p className="text-sm text-ink/60">Reference: {caseReference}</p>
            <Link className="font-bold text-moss" href="/login">Return to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p>
              Requests are reviewed by authorized staff. A report alone does not restrict an account,
              and a Folk ID or public profile information alone is not sufficient to restore one.
              Do not include passwords or recovery tokens.
            </p>
            <label className="block space-y-2">
              <span>What happened?</span>
              <select
                className="field"
                value={type}
                onChange={(event) => setType(event.target.value as RecoveryType)}
              >
                <option value="LOST_EMAIL">I can no longer access my registered email</option>
                <option value="COMPROMISED_ACCOUNT">I suspect my account was compromised</option>
              </select>
            </label>
            <label className="block space-y-2">
              <span>Registered email or Folk ID</span>
              <input
                className="field"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                autoComplete="username"
                maxLength={320}
                required
              />
            </label>
            <label className="block space-y-2">
              <span>Contact email for case updates</span>
              <input
                className="field"
                type="email"
                autoComplete="email"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
                maxLength={320}
                required
              />
            </label>
            {type === 'LOST_EMAIL' && (
              <label className="block space-y-2">
                <span>Replacement email</span>
                <input
                  className="field"
                  type="email"
                  autoComplete="email"
                  value={replacementEmail}
                  onChange={(event) => setReplacementEmail(event.target.value)}
                  maxLength={320}
                  required
                />
              </label>
            )}
            <label className="block space-y-2">
              <span>Information to help reviewers verify ownership</span>
              <textarea
                className="field min-h-32"
                value={ownershipStatement}
                onChange={(event) => setOwnershipStatement(event.target.value)}
                minLength={30}
                maxLength={5000}
                required
              />
            </label>
            {error && <p role="alert" className="text-coral">{error}</p>}
            <button className="button-primary w-full" disabled={loading}>
              {loading ? 'Submitting…' : 'Submit for review'}
            </button>
          </form>
        )}
        <Link className="font-bold text-moss" href="/login">Return to sign in</Link>
      </div>
    </div>
  );
}
