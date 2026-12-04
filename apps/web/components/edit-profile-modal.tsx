'use client';

import { useState } from 'react';
import { patch } from '../lib/api';
import type { Profile, User } from '../lib/types';
import { useAuth } from './auth-context';

type ProfileUpdate = {
  username: string;
  displayName: string;
  legalName: string;
  representationType: 'INDIVIDUAL' | 'ORGANIZATION';
  organizationName: string | null;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  interests: string[];
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
};

export function EditProfileModal({ onClose, onSaved, profile: initialProfile }: {
  onClose: () => void;
  onSaved?: (user: User) => void;
  profile?: Profile | null;
}) {
  const { user, updateUser } = useAuth();
  const profile = initialProfile ?? user?.profile;
  const [form, setForm] = useState<ProfileUpdate>({
    username: profile?.username ?? '',
    displayName: profile?.displayName ?? '',
    legalName: profile?.legalName ?? '',
    representationType: profile?.representationType ?? 'INDIVIDUAL',
    organizationName: profile?.organizationName ?? null,
    bio: profile?.bio ?? '',
    avatarUrl: profile?.avatarUrl ?? '',
    bannerUrl: profile?.bannerUrl ?? '',
    interests: profile?.interests ?? [],
    visibility: profile?.visibility ?? 'PUBLIC',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field: Exclude<keyof ProfileUpdate, 'interests' | 'visibility'>, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (!user) {
        setError('Log in to edit your profile.');
        return;
      }
      const updated = await patch<User>('/users/me', form);
      updateUser(updated);
      onSaved?.(updated);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-5" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title">
      <form className="card max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto" onSubmit={submit}>
        <div className="flex items-center justify-between"><h2 id="edit-profile-title" className="text-2xl font-bold">Edit profile</h2><button type="button" className="text-2xl text-ink/50" onClick={onClose} aria-label="Close">×</button></div>
        {error && <p className="text-sm text-coral">{error}</p>}
        <label className="block text-sm font-semibold">Folk ID<input className="field mt-1" required minLength={5} maxLength={32} pattern="^f@[a-z0-9]+(?:[._][a-z0-9]+)*$" value={form.username} onChange={(event) => update('username', event.target.value.toLowerCase())} /><span className="mt-1 block text-xs font-normal text-ink/60">You can change this once every 30 days. Changing your display name will not change your Folk ID.</span></label>
        <label className="block text-sm font-semibold">Display name<input className="field mt-1" required value={form.displayName} onChange={(event) => update('displayName', event.target.value)} /></label>
        <label className="block text-sm font-semibold">Profile represents<select className="field mt-1" value={form.representationType} onChange={(event) => setForm((current) => ({
          ...current,
          representationType: event.target.value as ProfileUpdate['representationType'],
        }))}><option value="INDIVIDUAL">Me as an individual</option><option value="ORGANIZATION">An organization I manage</option></select></label>
        {form.representationType === 'ORGANIZATION' && (
          <label className="block text-sm font-semibold">Organization name<input className="field mt-1" required value={form.organizationName ?? ''} onChange={(event) => setForm((current) => ({ ...current, organizationName: event.target.value }))} /></label>
        )}
        <label className="block text-sm font-semibold">Legal name<input className="field mt-1" autoComplete="name" required value={form.legalName} onChange={(event) => update('legalName', event.target.value)} /><span className="mt-1 block text-xs font-normal text-ink/60">Private to you; it is not shown on your public profile.</span></label>
        <label className="block text-sm font-semibold">Bio<textarea className="field mt-1 min-h-24" value={form.bio} onChange={(event) => update('bio', event.target.value)} /></label>
        <label className="block text-sm font-semibold">Avatar URL<input className="field mt-1" type="url" value={form.avatarUrl} onChange={(event) => update('avatarUrl', event.target.value)} placeholder="https://..." /></label>
        <label className="block text-sm font-semibold">Banner URL<input className="field mt-1" type="url" value={form.bannerUrl} onChange={(event) => update('bannerUrl', event.target.value)} placeholder="https://..." /></label>
        <label className="block text-sm font-semibold">Interests<textarea className="field mt-1 min-h-24" value={form.interests.join('\n')} onChange={(event) => setForm((current) => ({
          ...current,
          interests: Array.from(new Set(event.target.value.split('\n').map((interest) => interest.trim()).filter(Boolean))),
        }))} placeholder={'Music\nPhotography'} /><span className="mt-1 block text-xs font-normal text-ink/60">Enter one interest per line.</span></label>
        <label className="block text-sm font-semibold">Profile visibility<select className="field mt-1" value={form.visibility} onChange={(event) => setForm((current) => ({
          ...current,
          visibility: event.target.value as ProfileUpdate['visibility'],
        }))}><option value="PUBLIC">Public</option><option value="CONNECTIONS">Connections only</option><option value="PRIVATE">Private</option></select></label>
        <div className="flex justify-end gap-2"><button type="button" className="button-quiet" onClick={onClose}>Cancel</button><button className="button-primary" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button></div>
      </form>
    </div>
  );
}
