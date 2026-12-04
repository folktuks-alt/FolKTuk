'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../components/auth-context';
import { api } from '../../../lib/api';

const PAGE_SIZE = 50;
const ORDINARY_ROLES = [
  'INVESTIGATOR',
  'DECISION_MAKER',
  'EVIDENCE_REVIEWER',
  'APPEAL_REVIEWER',
  'LEGAL_PRIVACY_OFFICER',
] as const;
const GRANT_STATUSES = ['ACTIVE', 'REVOKED', 'ALL'] as const;
const CHANGE_STATUSES = ['PENDING', 'APPROVED', 'EXPIRED', 'CANCELLED'] as const;
const CHANGE_ACTIONS = ['GRANT', 'REVOKE'] as const;

type OrdinaryRole = (typeof ORDINARY_ROLES)[number];
type GrantStatus = (typeof GRANT_STATUSES)[number];
type ChangeStatus = (typeof CHANGE_STATUSES)[number];
type ChangeAction = (typeof CHANGE_ACTIONS)[number];
type MutationAction = 'GRANT' | 'REVOKE';

type ReviewerGrant = {
  id: string;
  recipientUserId: string;
  role: OrdinaryRole;
  status: 'ACTIVE' | 'REVOKED';
  grantedById: string;
  grantedAt: string;
  revokedById: string | null;
  revokedAt: string | null;
};

type AdministratorChangeRequest = {
  id: string;
  recipientUserId: string;
  requesterUserId: string;
  approverUserId: string | null;
  action: ChangeAction;
  status: ChangeStatus;
  reason: string;
  createdAt: string;
  expiresAt: string;
  resolvedAt: string | null;
};

type CursorPage<T> = {
  items: T[];
  nextCursor: string | null;
};

function useCursorList<T>(path: string, filterQuery: string, refreshKey: number) {
  const [cursorHistory, setCursorHistory] = useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [page, setPage] = useState<CursorPage<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const cursor = cursorHistory[pageIndex] ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(filterQuery);
    params.set('limit', String(PAGE_SIZE));
    if (cursor) params.set('cursor', cursor);

    setLoading(true);
    setError(false);
    setPage(null);
    api<CursorPage<T>>(`${path}?${params.toString()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(setPage)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cursor, filterQuery, path, refreshKey, retryCount]);

  const reset = useCallback(() => {
    setCursorHistory([null]);
    setPageIndex(0);
  }, []);

  const next = useCallback(() => {
    if (!page?.nextCursor) return;
    setCursorHistory((current) => [
      ...current.slice(0, pageIndex + 1),
      page.nextCursor,
    ]);
    setPageIndex((current) => current + 1);
  }, [page?.nextCursor, pageIndex]);

  const previous = useCallback(() => {
    setPageIndex((current) => Math.max(0, current - 1));
  }, []);

  const retry = useCallback(() => {
    setRetryCount((current) => current + 1);
  }, []);

  return {
    page,
    loading,
    error,
    pageNumber: pageIndex + 1,
    canGoPrevious: pageIndex > 0,
    canGoNext: Boolean(page?.nextCursor),
    next,
    previous,
    reset,
    retry,
  };
}

function formatValue(value: string) {
  return value.replaceAll('_', ' ').toLowerCase();
}

function formatDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function isValidReason(reason: string) {
  const trimmed = reason.trim();
  return trimmed.length >= 12 && trimmed.length <= 96;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminReviewers() {
  const { user } = useAuth();
  const [grantStatus, setGrantStatus] = useState<GrantStatus>('ACTIVE');
  const [grantRoleFilter, setGrantRoleFilter] = useState<OrdinaryRole | ''>('');
  const [changeStatus, setChangeStatus] = useState<ChangeStatus>('PENDING');
  const [changeActionFilter, setChangeActionFilter] = useState<ChangeAction | ''>('');
  const [grantRefresh, setGrantRefresh] = useState(0);
  const [changeRefresh, setChangeRefresh] = useState(0);

  const [grantAction, setGrantAction] = useState<MutationAction>('GRANT');
  const [grantRecipientId, setGrantRecipientId] = useState('');
  const [grantRole, setGrantRole] = useState<OrdinaryRole>('INVESTIGATOR');
  const [grantReason, setGrantReason] = useState('');
  const [grantMutationLoading, setGrantMutationLoading] = useState(false);
  const [grantMutationError, setGrantMutationError] = useState('');
  const [grantMutationNotice, setGrantMutationNotice] = useState('');

  const [changeRecipientId, setChangeRecipientId] = useState('');
  const [changeAction, setChangeAction] = useState<ChangeAction>('GRANT');
  const [changeReason, setChangeReason] = useState('');
  const [changeMutationLoading, setChangeMutationLoading] = useState(false);
  const [changeMutationError, setChangeMutationError] = useState('');
  const [changeMutationNotice, setChangeMutationNotice] = useState('');

  const grantFilterQuery = useMemo(() => {
    const params = new URLSearchParams({ status: grantStatus });
    if (grantRoleFilter) params.set('role', grantRoleFilter);
    return params.toString();
  }, [grantRoleFilter, grantStatus]);
  const changeFilterQuery = useMemo(() => {
    const params = new URLSearchParams({ status: changeStatus });
    if (changeActionFilter) params.set('action', changeActionFilter);
    return params.toString();
  }, [changeActionFilter, changeStatus]);

  const grantList = useCursorList<ReviewerGrant>(
    '/identity/reviewer-administration/ordinary-grants',
    grantFilterQuery,
    grantRefresh,
  );
  const changeList = useCursorList<AdministratorChangeRequest>(
    '/identity/reviewer-administration/administrator-change-requests',
    changeFilterQuery,
    changeRefresh,
  );

  function updateGrantFilters(status: GrantStatus, role: OrdinaryRole | '') {
    setGrantStatus(status);
    setGrantRoleFilter(role);
    grantList.reset();
  }

  function updateChangeFilters(status: ChangeStatus, action: ChangeAction | '') {
    setChangeStatus(status);
    setChangeActionFilter(action);
    changeList.reset();
  }

  async function submitOrdinaryGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recipientUserId = grantRecipientId.trim();
    const reason = grantReason.trim();
    if (!recipientUserId || recipientUserId.length > 128 || !isValidReason(reason)) return;
    if (recipientUserId === user?.id) {
      setGrantMutationError('A Reviewer Administrator cannot grant or revoke a role for their own account.');
      return;
    }

    setGrantMutationLoading(true);
    setGrantMutationError('');
    setGrantMutationNotice('');
    try {
      if (grantAction === 'GRANT') {
        await api('/identity/reviewer-administration/ordinary-grants', {
          method: 'POST',
          body: JSON.stringify({ recipientUserId, role: grantRole, reason }),
        });
      } else {
        await api(
          `/identity/reviewer-administration/ordinary-grants/${encodeURIComponent(recipientUserId)}/${encodeURIComponent(grantRole)}`,
          { method: 'DELETE', body: JSON.stringify({ reason }) },
        );
      }
      setGrantMutationNotice(
        grantAction === 'GRANT'
          ? `Grant request completed for ${grantRole}.`
          : `Revocation completed for ${grantRole}.`,
      );
      setGrantReason('');
      grantList.reset();
      setGrantRefresh((current) => current + 1);
    } catch (error) {
      setGrantMutationError(errorMessage(error, 'The ordinary reviewer role could not be changed.'));
    } finally {
      setGrantMutationLoading(false);
    }
  }

  async function submitAdministratorChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recipientUserId = changeRecipientId.trim();
    const reason = changeReason.trim();
    if (!recipientUserId || recipientUserId.length > 128 || !isValidReason(reason)) return;
    if (recipientUserId === user?.id) {
      setChangeMutationError('Self-grant and self-revocation are prohibited.');
      return;
    }

    setChangeMutationLoading(true);
    setChangeMutationError('');
    setChangeMutationNotice('');
    try {
      await api('/identity/reviewer-administration/administrator-change-requests', {
        method: 'POST',
        body: JSON.stringify({ recipientUserId, action: changeAction, reason }),
      });
      setChangeMutationNotice('Administrator change request submitted for separate approval.');
      setChangeReason('');
      changeList.reset();
      setChangeRefresh((current) => current + 1);
    } catch (error) {
      setChangeMutationError(errorMessage(error, 'The administrator change request could not be submitted.'));
    } finally {
      setChangeMutationLoading(false);
    }
  }

  async function approveAdministratorChange(request: AdministratorChangeRequest) {
    setChangeMutationLoading(true);
    setChangeMutationError('');
    setChangeMutationNotice('');
    try {
      await api(
        `/identity/reviewer-administration/administrator-change-requests/${encodeURIComponent(request.id)}/approve`,
        { method: 'POST' },
      );
      setChangeMutationNotice('Administrator change request approved.');
      changeList.reset();
      setChangeRefresh((current) => current + 1);
    } catch (error) {
      setChangeMutationError(errorMessage(error, 'The administrator change request could not be approved.'));
    } finally {
      setChangeMutationLoading(false);
    }
  }

  const normalizedGrantRecipient = grantRecipientId.trim();
  const normalizedChangeRecipient = changeRecipientId.trim();
  const grantFormValid =
    normalizedGrantRecipient.length > 0 &&
    normalizedGrantRecipient.length <= 128 &&
    normalizedGrantRecipient !== user?.id &&
    isValidReason(grantReason);
  const changeFormValid =
    normalizedChangeRecipient.length > 0 &&
    normalizedChangeRecipient.length <= 128 &&
    normalizedChangeRecipient !== user?.id &&
    isValidReason(changeReason);

  return (
    <section className="space-y-6">
      <header className="card">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Staff Management</p>
        <h1 className="mt-2 text-3xl font-black">Reviewer Administration</h1>
        <p className="mt-3 max-w-3xl text-ink/65">
          Manage ordinary reviewer grants and submit reviewer-administrator changes for independent approval.
          All changes remain subject to the backend Reviewer Administrator safeguards.
        </p>
        <nav className="mt-5 flex flex-wrap gap-3" aria-label="Reviewer administration sections">
          <a className="button-quiet" href="#ordinary-grants">Ordinary reviewer grants</a>
          <a className="button-quiet" href="#administrator-change-requests">Administrator change requests</a>
          <a className="button-quiet" href="#manage-ordinary-role">Grant or revoke an ordinary role</a>
          <a className="button-quiet" href="#request-administrator-change">Request administrator change</a>
        </nav>
      </header>

      <section className="card" id="ordinary-grants" aria-labelledby="ordinary-grants-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Reviewer directory</p>
            <h2 className="mt-2 text-2xl font-black" id="ordinary-grants-heading">Ordinary reviewer grants</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Status
              <select
                className="field mt-1"
                value={grantStatus}
                onChange={(event) => updateGrantFilters(
                  event.currentTarget.value as GrantStatus,
                  grantRoleFilter,
                )}
              >
                {GRANT_STATUSES.map((status) => (
                  <option key={status} value={status}>{formatValue(status)}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Role
              <select
                className="field mt-1"
                value={grantRoleFilter}
                onChange={(event) => updateGrantFilters(
                  grantStatus,
                  event.currentTarget.value as OrdinaryRole | '',
                )}
              >
                <option value="">All ordinary roles</option>
                {ORDINARY_ROLES.map((role) => (
                  <option key={role} value={role}>{formatValue(role)}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {grantList.loading && <p className="mt-5" aria-busy="true" role="status">Loading reviewer grants…</p>}
        {grantList.error && (
          <div className="mt-5 rounded-xl bg-sand p-4" role="alert">
            <p>Reviewer grants could not be loaded. Your access or session may have changed.</p>
            <button className="button-primary mt-3" type="button" onClick={grantList.retry}>Retry grants</button>
          </div>
        )}
        {!grantList.loading && !grantList.error && grantList.page?.items.length === 0 && (
          <p className="mt-5" role="status">No reviewer grants match these filters.</p>
        )}
        {!grantList.loading && !grantList.error && grantList.page && grantList.page.items.length > 0 && (
          <>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-ink/15 text-ink/60">
                    <th className="p-3" scope="col">Recipient user ID</th>
                    <th className="p-3" scope="col">Role</th>
                    <th className="p-3" scope="col">Status</th>
                    <th className="p-3" scope="col">Granted</th>
                    <th className="p-3" scope="col">Grantor ID</th>
                    <th className="p-3" scope="col">Revoked / by</th>
                    <th className="p-3" scope="col"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {grantList.page.items.map((grant) => (
                    <tr className="border-b border-ink/10" key={grant.id}>
                      <td className="p-3 font-mono text-xs">{grant.recipientUserId}</td>
                      <td className="p-3">{formatValue(grant.role)}</td>
                      <td className="p-3">{formatValue(grant.status)}</td>
                      <td className="p-3">{formatDate(grant.grantedAt)}</td>
                      <td className="p-3 font-mono text-xs">{grant.grantedById}</td>
                      <td className="p-3">
                        <span className="block">{formatDate(grant.revokedAt)}</span>
                        {grant.revokedById && <span className="block font-mono text-xs">By {grant.revokedById}</span>}
                      </td>
                      <td className="p-3">
                        {grant.status === 'ACTIVE' && (
                          <button
                            className="font-bold text-moss underline"
                            type="button"
                            onClick={() => {
                              setGrantAction('REVOKE');
                              setGrantRecipientId(grant.recipientUserId);
                              setGrantRole(grant.role);
                              document.getElementById('manage-ordinary-role')?.scrollIntoView({ block: 'center' });
                            }}
                          >
                            Prepare revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="mt-4 flex items-center justify-between" aria-label="Reviewer grant pages">
              <button
                className="button-quiet"
                type="button"
                disabled={!grantList.canGoPrevious || grantList.loading}
                onClick={grantList.previous}
              >
                Previous page
              </button>
              <span aria-live="polite">Page {grantList.pageNumber}</span>
              <button
                className="button-quiet"
                type="button"
                disabled={!grantList.canGoNext || grantList.loading}
                onClick={grantList.next}
              >
                Next page
              </button>
            </nav>
          </>
        )}
      </section>

      <section className="card" id="administrator-change-requests" aria-labelledby="administrator-change-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Two-person governance</p>
            <h2 className="mt-2 text-2xl font-black" id="administrator-change-heading">
              Administrator change requests
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Status
              <select
                className="field mt-1"
                value={changeStatus}
                onChange={(event) => updateChangeFilters(
                  event.currentTarget.value as ChangeStatus,
                  changeActionFilter,
                )}
              >
                {CHANGE_STATUSES.map((status) => (
                  <option key={status} value={status}>{formatValue(status)}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Action
              <select
                className="field mt-1"
                value={changeActionFilter}
                onChange={(event) => updateChangeFilters(
                  changeStatus,
                  event.currentTarget.value as ChangeAction | '',
                )}
              >
                <option value="">All actions</option>
                {CHANGE_ACTIONS.map((action) => (
                  <option key={action} value={action}>{formatValue(action)}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <p className="mt-3 text-sm text-ink/65">
          Pending requests past their expiry remain pending until backend workflow logic transitions them.
          Approval is always checked by the server, including distinct-approver and last-administrator rules.
        </p>

        {changeList.loading && <p className="mt-5" aria-busy="true" role="status">Loading administrator change requests…</p>}
        {changeList.error && (
          <div className="mt-5 rounded-xl bg-sand p-4" role="alert">
            <p>Administrator change requests could not be loaded. Your access or session may have changed.</p>
            <button className="button-primary mt-3" type="button" onClick={changeList.retry}>Retry requests</button>
          </div>
        )}
        {!changeList.loading && !changeList.error && changeList.page?.items.length === 0 && (
          <p className="mt-5" role="status">No administrator change requests match these filters.</p>
        )}
        {!changeList.loading && !changeList.error && changeList.page && changeList.page.items.length > 0 && (
          <>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-ink/15 text-ink/60">
                    <th className="p-3" scope="col">Request ID</th>
                    <th className="p-3" scope="col">Action</th>
                    <th className="p-3" scope="col">Status</th>
                    <th className="p-3" scope="col">Recipient ID</th>
                    <th className="p-3" scope="col">Requester ID</th>
                    <th className="p-3" scope="col">Approver ID</th>
                    <th className="p-3" scope="col">Reason</th>
                    <th className="p-3" scope="col">Created / expires</th>
                    <th className="p-3" scope="col"><span className="sr-only">Approval</span></th>
                  </tr>
                </thead>
                <tbody>
                  {changeList.page.items.map((request) => {
                    const isPastExpiry = new Date(request.expiresAt).getTime() <= Date.now();
                    const canApprove =
                      request.status === 'PENDING' &&
                      !isPastExpiry &&
                      request.requesterUserId !== user?.id &&
                      request.recipientUserId !== user?.id;
                    return (
                      <tr className="border-b border-ink/10 align-top" key={request.id}>
                        <td className="p-3 font-mono text-xs">{request.id}</td>
                        <td className="p-3">{formatValue(request.action)}</td>
                        <td className="p-3">
                          {formatValue(request.status)}
                          {request.status === 'PENDING' && isPastExpiry && (
                            <span className="block text-xs text-ink/60">Past expiry; approval unavailable</span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-xs">{request.recipientUserId}</td>
                        <td className="p-3 font-mono text-xs">{request.requesterUserId}</td>
                        <td className="p-3 font-mono text-xs">{request.approverUserId ?? '—'}</td>
                        <td className="max-w-xs whitespace-pre-wrap p-3">{request.reason}</td>
                        <td className="p-3">
                          <span className="block">{formatDate(request.createdAt)}</span>
                          <span className="block text-xs text-ink/60">Expires {formatDate(request.expiresAt)}</span>
                          <span className="block text-xs text-ink/60">Resolved {formatDate(request.resolvedAt)}</span>
                        </td>
                        <td className="p-3">
                          {request.status === 'PENDING' && (
                            <button
                              className="button-primary whitespace-nowrap"
                              type="button"
                              disabled={!canApprove || changeMutationLoading}
                              onClick={() => void approveAdministratorChange(request)}
                            >
                              {isPastExpiry ? 'Expired' : 'Approve request'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <nav className="mt-4 flex items-center justify-between" aria-label="Administrator change request pages">
              <button
                className="button-quiet"
                type="button"
                disabled={!changeList.canGoPrevious || changeList.loading}
                onClick={changeList.previous}
              >
                Previous page
              </button>
              <span aria-live="polite">Page {changeList.pageNumber}</span>
              <button
                className="button-quiet"
                type="button"
                disabled={!changeList.canGoNext || changeList.loading}
                onClick={changeList.next}
              >
                Next page
              </button>
            </nav>
          </>
        )}
      </section>

      <section className="card" id="manage-ordinary-role" aria-labelledby="manage-ordinary-role-heading">
        <h2 className="text-2xl font-black" id="manage-ordinary-role-heading">Grant or revoke an ordinary role</h2>
        <p className="mt-2 text-sm text-ink/65">
          Enter a known user ID; no user directory or search API is available. Reviewer Administrator grants
          cannot be changed here and must use the separate approval workflow below.
        </p>
        <form className="mt-5 grid gap-4 md:grid-cols-2" onSubmit={submitOrdinaryGrant}>
          <label className="text-sm font-semibold">
            Operation
            <select
              className="field mt-1"
              value={grantAction}
              onChange={(event) => setGrantAction(event.currentTarget.value as MutationAction)}
            >
              <option value="GRANT">Grant</option>
              <option value="REVOKE">Revoke</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Ordinary reviewer role
            <select
              className="field mt-1"
              value={grantRole}
              onChange={(event) => setGrantRole(event.currentTarget.value as OrdinaryRole)}
            >
              {ORDINARY_ROLES.map((role) => (
                <option key={role} value={role}>{formatValue(role)}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Recipient user ID
            <input
              className="field mt-1"
              maxLength={128}
              required
              value={grantRecipientId}
              onChange={(event) => setGrantRecipientId(event.currentTarget.value)}
            />
          </label>
          <label className="text-sm font-semibold">
            Reason (12–96 characters)
            <input
              className="field mt-1"
              maxLength={96}
              minLength={12}
              required
              value={grantReason}
              onChange={(event) => setGrantReason(event.currentTarget.value)}
            />
          </label>
          {normalizedGrantRecipient === user?.id && (
            <p className="text-sm text-coral md:col-span-2">Self-grant and self-revocation are prohibited.</p>
          )}
          {grantMutationError && <p className="text-sm text-coral md:col-span-2" role="alert">{grantMutationError}</p>}
          {grantMutationNotice && <p className="text-sm text-moss md:col-span-2" role="status">{grantMutationNotice}</p>}
          <button
            className="button-primary md:col-span-2 md:justify-self-start"
            type="submit"
            disabled={!grantFormValid || grantMutationLoading}
          >
            {grantMutationLoading ? 'Saving…' : `${grantAction === 'GRANT' ? 'Grant' : 'Revoke'} ordinary role`}
          </button>
        </form>
      </section>

      <section className="card" id="request-administrator-change" aria-labelledby="request-admin-heading">
        <h2 className="text-2xl font-black" id="request-admin-heading">Request a Reviewer Administrator change</h2>
        <p className="mt-2 text-sm text-ink/65">
          Grant and revocation requests require approval by a different eligible Reviewer Administrator.
          The backend enforces expiry, eligibility, no-self-change and last-administrator protections.
        </p>
        <form className="mt-5 grid gap-4 md:grid-cols-2" onSubmit={submitAdministratorChange}>
          <label className="text-sm font-semibold">
            Action
            <select
              className="field mt-1"
              value={changeAction}
              onChange={(event) => setChangeAction(event.currentTarget.value as ChangeAction)}
            >
              {CHANGE_ACTIONS.map((action) => (
                <option key={action} value={action}>{formatValue(action)}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Recipient user ID
            <input
              className="field mt-1"
              maxLength={128}
              required
              value={changeRecipientId}
              onChange={(event) => setChangeRecipientId(event.currentTarget.value)}
            />
          </label>
          <label className="text-sm font-semibold md:col-span-2">
            Reason (12–96 characters)
            <input
              className="field mt-1"
              maxLength={96}
              minLength={12}
              required
              value={changeReason}
              onChange={(event) => setChangeReason(event.currentTarget.value)}
            />
          </label>
          {normalizedChangeRecipient === user?.id && (
            <p className="text-sm text-coral md:col-span-2">You cannot request a change for your own account.</p>
          )}
          {changeMutationError && <p className="text-sm text-coral md:col-span-2" role="alert">{changeMutationError}</p>}
          {changeMutationNotice && <p className="text-sm text-moss md:col-span-2" role="status">{changeMutationNotice}</p>}
          <button
            className="button-primary md:col-span-2 md:justify-self-start"
            type="submit"
            disabled={!changeFormValid || changeMutationLoading}
          >
            {changeMutationLoading ? 'Submitting…' : 'Submit change request'}
          </button>
        </form>
      </section>
    </section>
  );
}
