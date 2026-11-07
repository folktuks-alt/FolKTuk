'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { get, post } from '../../../lib/api';

type PolicyStatus = {
  missingPolicies: { policyId: string; version: string }[];
  allAccepted: boolean;
};

export default function PolicyAcceptancePage() {
  const [status, setStatus] = useState<PolicyStatus | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void get<PolicyStatus>('/identity/policies')
      .then(setStatus)
      .catch(() => setMessage('Sign in to review and accept updated policies.'));
  }, []);

  async function accept() {
    setMessage('');
    try {
      const next = await post<PolicyStatus>('/identity/policies/accept', {
        termsAccepted,
        privacyAccepted,
      });
      setStatus(next);
      setMessage('Your policy acceptances were recorded.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to record policy acceptance.');
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="card space-y-5">
        <h1 className="text-3xl font-black">Review updated policies</h1>
        <p>Restricted account functionality remains unavailable until each required current policy is accepted.</p>
        <p><Link className="font-bold text-moss" href="/terms">Read the Terms of Use v1.0 draft</Link> and <Link className="font-bold text-moss" href="/privacy">Privacy Policy v1.0 draft</Link>. Effective dates remain pending approval.</p>
        {status?.allAccepted ? <p className="text-moss">{message || 'All required policies are accepted.'}</p> : <div className="space-y-3">
          <label className="flex items-start gap-2"><input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} /><span>I accept the current Terms of Use.</span></label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} /><span>I accept the current Privacy Policy.</span></label>
          <button className="button-primary" type="button" onClick={accept}>Accept required policies</button>
        </div>}
        {message && !status?.allAccepted && <p className="text-coral">{message}</p>}
      </div>
    </div>
  );
}
