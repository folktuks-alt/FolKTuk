 'use client';

import { useAuth } from '../../components/auth-context';

export default function AdminOverview() {
  const { reviewerRoles } = useAuth();
  const isPlatformOwner = reviewerRoles.includes('PLATFORM_OWNER');

  return (
    <section className="card">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-coral">Administration</p>
      <h1 className="mt-2 text-3xl font-black">Admin overview</h1>
      <p className="mt-3 max-w-2xl text-ink/65">
        Use the role-aware navigation to open workflows authorized for this account.
      </p>
      {isPlatformOwner && (
        <p className="mt-4 rounded-md border border-coral/30 px-3 py-2 text-sm">
          Platform Owner authorization is active. Role-specific workflows still require their own reviewer or administrative authorization.
        </p>
      )}
    </section>
  );
}
