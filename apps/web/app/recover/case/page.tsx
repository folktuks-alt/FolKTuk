'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { post } from '../../../lib/api';

type CaseStatus = {
  caseReference: string;
  type: 'LOST_EMAIL' | 'COMPROMISED_ACCOUNT';
  status: string;
  denialReason: string | null;
  appealAvailable: boolean;
};

export default function RecoveryCasePage() {
  const [caseId, setCaseId] = useState('');
  const [token, setToken] = useState('');
  const [caseStatus, setCaseStatus] = useState<CaseStatus | null>(null);
  const [message, setMessage] = useState('');
  const [appealStatement, setAppealStatement] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const linkCaseId = fragment.get('caseId') ?? '';
    const linkToken = fragment.get('token') ?? '';
    const flow = fragment.get('flow');
    url.hash = '';
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    if (!linkCaseId || !linkToken) {
      setMessage('Open the latest private case link sent to your contact email to view status or appeal a decision.');
      return;
    }
    setCaseId(linkCaseId);
    setToken(linkToken);
    if (flow === 'lost-email-confirmation') {
      void confirmReplacementEmail(linkCaseId, linkToken);
    } else {
      void loadStatus(linkCaseId, linkToken);
    }
  }, []);

  async function loadStatus(id: string, accessToken: string) {
    try {
      const result = await post<CaseStatus>(`/identity/recovery-cases/${encodeURIComponent(id)}/access`, {
        token: accessToken,
      });
      setCaseStatus(result);
    } catch {
      setMessage('This case link is invalid, expired, or unavailable. Use the latest link sent to your contact email.');
    }
  }

  async function confirmReplacementEmail(id: string, confirmationToken: string) {
    try {
      await post(`/identity/recovery-cases/${encodeURIComponent(id)}/confirm-email`, {
        token: confirmationToken,
      });
      setMessage('Replacement email confirmed. Account recovery still requires an authorized staff review.');
    } catch {
      setMessage('This confirmation link is invalid, expired, or has already been used.');
    }
  }

  async function submitAppeal(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      await post(`/identity/recovery-cases/${encodeURIComponent(caseId)}/appeals`, {
        token,
        statement: appealStatement,
      });
      setMessage('Your appeal was submitted for an independent review.');
      await loadStatus(caseId, token);
    } catch {
      setMessage('Unable to submit the appeal. It may already be pending or the case link may have expired.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">Recovery case</h1>
        {message && <p role="status">{message}</p>}
        {caseStatus && (
          <section aria-label="Recovery case status" className="space-y-3">
            <p>Reference: {caseStatus.caseReference}</p>
            <p>Type: {caseStatus.type === 'LOST_EMAIL' ? 'Lost email access' : 'Suspected compromise'}</p>
            <p>Status: {caseStatus.status.replaceAll('_', ' ').toLowerCase()}</p>
            {caseStatus.denialReason && <p>Decision: {caseStatus.denialReason}</p>}
            {caseStatus.appealAvailable && (
              <form onSubmit={submitAppeal} className="space-y-3">
                <label className="block space-y-2">
                  <span>Appeal statement</span>
                  <textarea
                    className="field min-h-32"
                    minLength={30}
                    maxLength={5000}
                    value={appealStatement}
                    onChange={(event) => setAppealStatement(event.target.value)}
                    required
                  />
                </label>
                <button className="button-primary" disabled={loading}>
                  {loading ? 'Submitting…' : 'Submit an appeal'}
                </button>
              </form>
            )}
          </section>
        )}
        {!caseStatus && !message && <p>Loading your recovery case…</p>}
        <Link className="font-bold text-moss" href="/login">Return to sign in</Link>
      </div>
    </div>
  );
}
