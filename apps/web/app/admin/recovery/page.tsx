'use client';

import { useEffect, useState } from 'react';
import { api } from '../../../lib/api';

const PAGE_SIZE = 50;
const CASE_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'RESTRICTED',
  'APPROVED',
  'DENIED',
  'RESTORED',
  'APPEALED',
  'CLOSED',
] as const;

type RecoveryStatus = (typeof CASE_STATUSES)[number];
type RecoveryEvidence = {
  id: string;
  evidenceType: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewOutcome: string | null;
};

type RecoveryQueueCase = {
  id: string;
  type: 'LOST_EMAIL' | 'COMPROMISED_ACCOUNT';
  status: RecoveryStatus;
  targetUserId: string;
  assignedReviewerId: string | null;
  createdAt: string;
  proposedEmailVerifiedAt: string | null;
  legalHold: boolean;
  evidence: RecoveryEvidence[];
};

type RecoveryCaseDetail = Omit<RecoveryQueueCase, 'evidence'> & {
  evidence: {
    id: string;
    type: string;
    createdAt: string;
    reviewedAt: string | null;
    reviewOutcome: string | null;
  }[];
};

type RecoveryQueueResponse = {
  items: RecoveryQueueCase[];
  limit: number;
  nextCursor: string | null;
};

function formatValue(value: string) {
  return value.replaceAll('_', ' ').toLowerCase();
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Not recorded';
}

export default function AdminRecovery() {
  const [status, setStatus] = useState<RecoveryStatus | ''>('');
  const [cursorHistory, setCursorHistory] = useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [queue, setQueue] = useState<RecoveryQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedCase, setSelectedCase] = useState<RecoveryQueueCase | null>(null);
  const [caseDetails, setCaseDetails] = useState<RecoveryCaseDetail | null>(null);
  const [caseLoading, setCaseLoading] = useState(false);
  const [caseError, setCaseError] = useState(false);

  const cursor = cursorHistory[pageIndex] ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (cursor) params.set('cursor', cursor);
    if (status) params.set('status', status);

    setLoading(true);
    setLoadError(false);
    setQueue(null);
    api<RecoveryQueueResponse>(
      `/identity/recovery-review/case-queue?${params.toString()}`,
      { signal: controller.signal },
    )
      .then(setQueue)
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cursor, retryCount, status]);

  function changeStatus(value: RecoveryStatus | '') {
    setStatus(value);
    setCursorHistory([null]);
    setPageIndex(0);
    setSelectedCase(null);
    setCaseDetails(null);
  }

  function goToNextPage() {
    if (!queue?.nextCursor) return;
    setCursorHistory((current) => [
      ...current.slice(0, pageIndex + 1),
      queue.nextCursor,
    ]);
    setPageIndex((current) => current + 1);
  }

  async function openCase(recoveryCase: RecoveryQueueCase) {
    setSelectedCase(recoveryCase);
    setCaseDetails(null);
    setCaseError(false);
    setCaseLoading(true);
    try {
      const details = await api<RecoveryCaseDetail>(
        `/identity/recovery-review/cases/${encodeURIComponent(recoveryCase.id)}`,
      );
      setCaseDetails(details);
    } catch {
      setCaseError(true);
    } finally {
      setCaseLoading(false);
    }
  }

  function closeCase() {
    setSelectedCase(null);
    setCaseDetails(null);
    setCaseError(false);
  }

  const detailEvidence = caseDetails?.evidence ?? [];

  return (
    <section className="card">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Recovery</p>
      <h1 className="mt-2 text-3xl font-black">Recovery Review</h1>
      <p className="mt-3 text-ink/65">
        Review eligible recovery cases assigned to the Investigator workflow.
      </p>

      <div className="mt-6">
        <label className="block max-w-sm text-sm font-semibold" htmlFor="recovery-status">
          Filter by status
        </label>
        <select
          className="field mt-2"
          id="recovery-status"
          value={status}
          onChange={(event) => {
            const value = event.currentTarget.value;
            changeStatus(CASE_STATUSES.find((caseStatus) => caseStatus === value) ?? '');
          }}
        >
          <option value="">All eligible statuses</option>
          {CASE_STATUSES.map((caseStatus) => (
            <option key={caseStatus} value={caseStatus}>{formatValue(caseStatus)}</option>
          ))}
        </select>
      </div>

      {loading && (
        <p className="mt-6" aria-busy="true" role="status">Loading recovery cases…</p>
      )}
      {loadError && (
        <div className="mt-6 rounded-xl bg-sand p-4" role="alert">
          <p>Recovery cases could not be loaded. Your access and session may have changed.</p>
          <button
            className="button-primary mt-3"
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      )}
      {!loading && !loadError && queue?.items.length === 0 && (
        <p className="mt-6" role="status">No recovery cases match this queue filter.</p>
      )}
      {!loading && !loadError && queue && queue.items.length > 0 && (
        <>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ink/15 text-ink/60">
                  <th className="p-3" scope="col">Case</th>
                  <th className="p-3" scope="col">Type</th>
                  <th className="p-3" scope="col">Status</th>
                  <th className="p-3" scope="col">Submitted</th>
                  <th className="p-3" scope="col">Assignment</th>
                  <th className="p-3" scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {queue.items.map((recoveryCase) => (
                  <tr className="border-b border-ink/10" key={recoveryCase.id}>
                    <td className="p-3 font-mono text-xs">{recoveryCase.id}</td>
                    <td className="p-3">{formatValue(recoveryCase.type)}</td>
                    <td className="p-3">{formatValue(recoveryCase.status)}</td>
                    <td className="p-3">{formatDate(recoveryCase.createdAt)}</td>
                    <td className="p-3">{recoveryCase.assignedReviewerId ? 'Assigned' : 'Unassigned'}</td>
                    <td className="p-3">
                      <button
                        className="font-bold text-moss underline"
                        type="button"
                        onClick={() => void openCase(recoveryCase)}
                      >
                        Open case
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav className="mt-5 flex items-center justify-between" aria-label="Recovery queue pages">
            <button
              className="button-quiet"
              type="button"
              onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
              disabled={pageIndex === 0 || loading}
            >
              Previous page
            </button>
            <span aria-live="polite">Page {pageIndex + 1}</span>
            <button
              className="button-quiet"
              type="button"
              onClick={goToNextPage}
              disabled={!queue.nextCursor || loading}
            >
              Next page
            </button>
          </nav>
        </>
      )}

      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            aria-labelledby="recovery-case-heading"
            aria-modal="true"
            className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Recovery case</p>
                <h2 className="mt-2 break-all text-2xl font-black" id="recovery-case-heading">
                  {selectedCase.id}
                </h2>
              </div>
              <button className="button-quiet" type="button" onClick={closeCase}>Close</button>
            </div>

            {caseLoading && <p className="mt-5" aria-busy="true" role="status">Loading case…</p>}
            {caseError && (
              <p className="mt-5" role="alert">
                This case could not be opened. Your access may have changed.
              </p>
            )}
            {caseDetails && (
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                <div><dt className="font-semibold">Type</dt><dd>{formatValue(caseDetails.type)}</dd></div>
                <div><dt className="font-semibold">Status</dt><dd>{formatValue(caseDetails.status)}</dd></div>
                <div><dt className="font-semibold">Submitted</dt><dd>{formatDate(caseDetails.createdAt)}</dd></div>
                <div><dt className="font-semibold">Assignment</dt><dd>{caseDetails.assignedReviewerId ? 'Assigned' : 'Unassigned'}</dd></div>
                <div><dt className="font-semibold">Replacement email verified</dt><dd>{formatDate(caseDetails.proposedEmailVerifiedAt)}</dd></div>
                <div><dt className="font-semibold">Legal hold</dt><dd>{caseDetails.legalHold ? 'Active' : 'None'}</dd></div>
                <div className="sm:col-span-2">
                  <dt className="font-semibold">Evidence</dt>
                  <dd>
                    {detailEvidence.length === 0 ? (
                      <span>No evidence records.</span>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {detailEvidence.map((item) => (
                          <li className="rounded-lg bg-sand p-3" key={item.id}>
                            <span>{formatValue(item.type)}</span>
                            <span> · {formatDate(item.createdAt)}</span>
                            <span> · {item.reviewOutcome ? formatValue(item.reviewOutcome) : 'Not reviewed'}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
