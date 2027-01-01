'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../components/auth-context';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    isLoading,
    reviewerRoles,
    reviewerRolesLoading,
    reviewerRolesError,
    refreshReviewerRoles,
  } = useAuth();

  if (isLoading || reviewerRolesLoading) {
    return (
      <section className="card" aria-busy="true">
        <h1 className="text-2xl font-bold">Loading administration</h1>
        <p className="mt-2 text-ink/60">Checking your authorized Admin navigation.</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="card">
        <h1 className="text-2xl font-bold">Sign in required</h1>
        <p className="mt-2 text-ink/60">Your session is unavailable or has expired.</p>
        <Link className="button-primary mt-5 inline-block" href="/login">Sign in</Link>
      </section>
    );
  }

  if (reviewerRolesError) {
    return (
      <section className="card" role="alert">
        <h1 className="text-2xl font-bold">Administration unavailable</h1>
        <p className="mt-2 text-ink/60">Reviewer access could not be verified. No Admin actions are displayed.</p>
        <button className="button-primary mt-5" type="button" onClick={() => void refreshReviewerRoles()}>
          Retry
        </button>
      </section>
    );
  }

  const isInvestigator = reviewerRoles.includes('INVESTIGATOR');
  const isLegalPrivacyOfficer = reviewerRoles.includes('LEGAL_PRIVACY_OFFICER');
  const isReviewerAdministrator = reviewerRoles.includes('REVIEWER_ADMINISTRATOR');
  const isPlatformOwner = reviewerRoles.includes('PLATFORM_OWNER');
  const requiresInvestigator = pathname === '/admin/recovery';
  const requiresLegalPrivacyOfficer = pathname === '/admin/users';
  const requiresReviewerAdministrator = pathname === '/admin/reviewers';
  const isDenied = (requiresInvestigator && !isInvestigator) ||
    (requiresLegalPrivacyOfficer && !isLegalPrivacyOfficer) ||
    (requiresReviewerAdministrator && !isReviewerAdministrator);

  if (pathname === '/admin' && reviewerRoles.length === 0) {
    return (
      <section className="card">
        <h1 className="text-2xl font-bold">Administration not available</h1>
        <p className="mt-2 text-ink/60">This account has no active reviewer role.</p>
        <Link className="button-quiet mt-5 inline-block" href="/profile">Go to My Account</Link>
      </section>
    );
  }

  if (isDenied) {
    return (
      <section className="card" role="alert">
        <h1 className="text-2xl font-bold">Access denied</h1>
        <p className="mt-2 text-ink/60">Your active reviewer roles do not authorize this page.</p>
        <Link className="button-quiet mt-5 inline-block" href="/admin">Return to Admin</Link>
      </section>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="card h-fit">
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-ink/50">
          {isPlatformOwner ? 'Platform Owner' : 'Administration'}
        </p>
        <nav className="space-y-1" aria-label="Admin navigation">
          {reviewerRoles.length > 0 && (
            <Link className="dashboard-link" href="/admin">Overview</Link>
          )}
          {isInvestigator && (
            <Link className="dashboard-link" href="/admin/recovery">Recovery Review</Link>
          )}
          {isLegalPrivacyOfficer && (
            <Link className="dashboard-link" href="/admin/users">User Management</Link>
          )}
          {isReviewerAdministrator && (
            <Link className="dashboard-link" href="/admin/reviewers">Reviewer Administration</Link>
          )}
          <Link className="dashboard-link" href="/admin/security">My Account &amp; Security</Link>
        </nav>
      </aside>
      <section className="min-w-0">{children}</section>
    </div>
  );
}
