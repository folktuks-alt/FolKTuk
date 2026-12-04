'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../components/auth-context';
import type { Page, Post, User } from '../../lib/types';
import { PostCard } from '../../components/post-card';
import { VerificationSettings } from '../../components/verification-settings';
import { AccountLifecycleSettings } from '../../components/account-lifecycle-settings';
import { MfaSettings } from '../../components/mfa-settings';
import { SecuritySettings } from '../../components/security-settings';
import { PersonalDataExportSettings } from '../../components/personal-data-export-settings';
import { PhoneVerificationSettings } from '../../components/phone-verification-settings';
import { PasswordInput } from '../../components/password-input';

type Activity = User & {
  posts: Page<Post>;
  comments: { id: string; content: string }[];
  postLikes: { post: Post }[];
  commentLikes: { comment: { content: string } }[];
};

const sections = [
  ['personal', 'Personal Information'],
  ['photo', 'Profile Photo'],
  ['folk-id', 'Folk ID'],
  ['contact', 'Contact Information'],
  ['security', 'Password & Security'],
  ['privacy', 'Privacy Settings'],
  ['account', 'Account Management'],
] as const;

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [assertion, setAssertion] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [gateError, setGateError] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [form, setForm] = useState({
    displayName: '',
    legalName: '',
    representationType: 'INDIVIDUAL' as 'INDIVIDUAL' | 'ORGANIZATION',
    organizationName: '',
    bio: '',
    interests: '',
    avatarUrl: '',
    bannerUrl: '',
    username: '',
    visibility: 'PUBLIC' as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE',
  });
  const [baselineForm, setBaselineForm] = useState(form);

  const authenticated = Boolean(user);
  const accessGranted = authenticated && Boolean(assertion) && Date.now() < expiresAt;

  useEffect(() => {
    if (!expiresAt) return;
    const timeout = window.setTimeout(() => {
      setAssertion('');
      setExpiresAt(0);
      setGateError('Your re-authentication has expired. Confirm access again.');
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [expiresAt]);

  useEffect(() => {
    if (!accessGranted) return;
    api<Activity>('/users/me/activity?page=1&limit=20', {
      headers: { 'X-Step-Up-Assertion': assertion },
    }).then((loaded) => {
      setActivity(loaded);
      const nextForm = {
        displayName: loaded.profile?.displayName ?? '',
        legalName: loaded.profile?.legalName ?? '',
        representationType: loaded.profile?.representationType ?? 'INDIVIDUAL',
        organizationName: loaded.profile?.organizationName ?? '',
        bio: loaded.profile?.bio ?? '',
        interests: (loaded.profile?.interests ?? []).join('\n'),
        avatarUrl: loaded.profile?.avatarUrl ?? '',
        bannerUrl: loaded.profile?.bannerUrl ?? '',
        username: loaded.profile?.username ?? '',
        visibility: loaded.profile?.visibility ?? 'PUBLIC',
      };
      setForm(nextForm);
      setBaselineForm(nextForm);
    }).catch((cause: unknown) => {
      setAssertion('');
      setExpiresAt(0);
      setGateError(cause instanceof Error ? cause.message : 'Unable to load Profile Settings.');
    });
  }, [accessGranted, assertion]);

  if (!user) return <div className="card"><h1 className="text-2xl font-bold">Log in to see your activity.</h1></div>;

  async function verifyPassword(event: FormEvent) {
    event.preventDefault();
    setGateError('');
    setGateBusy(true);
    try {
      const result = await api<{ assertion: string; expiresAt: string }>('/identity/mfa/step-up', {
        method: 'POST',
        body: JSON.stringify({
          action: 'profile.settings.access',
          password,
          ...(mfaCode ? { code: mfaCode } : {}),
        }),
      });
      setAssertion(result.assertion);
      setExpiresAt(new Date(result.expiresAt).getTime());
      setPassword('');
      setMfaCode('');
    } catch (cause) {
      setGateError(cause instanceof Error ? cause.message : 'Unable to verify your password.');
    } finally {
      setGateBusy(false);
    }
  }

  async function saveProfile(fields: Partial<typeof form>) {
    setSaveMessage('');
    try {
      const nextForm = {
        ...form,
        ...fields,
        interests: fields.interests === undefined
          ? form.interests
          : fields.interests,
      };
      const updated = await api<User>('/users/me', {
        method: 'PATCH',
        headers: { 'X-Step-Up-Assertion': assertion },
        body: JSON.stringify({
          username: nextForm.username,
          displayName: nextForm.displayName,
          legalName: nextForm.legalName,
          representationType: nextForm.representationType,
          organizationName: nextForm.organizationName,
          bio: nextForm.bio,
          avatarUrl: nextForm.avatarUrl,
          bannerUrl: nextForm.bannerUrl,
          interests: nextForm.interests.split('\n').map((value) => value.trim()).filter(Boolean),
          visibility: nextForm.visibility,
        }),
      });
      updateUser(updated);
      setForm(nextForm);
      setBaselineForm(nextForm);
      setSaveMessage('Changes saved.');
      setActivity((current) => current ? { ...current, ...updated } : current);
    } catch (cause) {
      setSaveMessage(cause instanceof Error ? cause.message : 'Unable to save changes.');
    }
  }

  function cancelProfileChanges() {
    setForm(baselineForm);
    setSaveMessage('Unsaved changes discarded.');
  }

  if (!accessGranted) {
    return (
      <div className="mx-auto max-w-lg">
        <form className="card space-y-5" onSubmit={verifyPassword} aria-labelledby="profile-gate-title">
          <div>
            <p className="text-sm text-ink/50">Protected area</p>
            <h1 id="profile-gate-title" className="mt-1 text-2xl font-black">Confirm access to Profile Settings</h1>
            <p className="mt-2 text-sm text-ink/65">Enter your current password to continue.</p>
          </div>
          <label className="block text-sm font-bold">
            Current password
            <PasswordInput label="Current password" className="field mt-1" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <label className="block text-sm font-bold">
            Authenticator or backup code <span className="font-normal text-ink/60">(only if MFA is enabled)</span>
            <input className="field mt-1" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} autoComplete="one-time-code" />
          </label>
          {gateError && <p role="alert" className="text-sm text-coral">{gateError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="button-quiet" onClick={() => window.history.back()}>Cancel</button>
            <button className="button-primary" disabled={gateBusy}>{gateBusy ? 'Verifying...' : 'Continue'}</button>
          </div>
        </form>
      </div>
    );
  }

  if (!activity) return <p>Loading Profile Settings...</p>;

  return (
    <div className="max-w-3xl">
      <header className="mb-6">
        <h1 className="text-3xl font-black">Profile Settings</h1>
        <p className="mt-2 text-sm text-ink/60">Manage your public profile, account information and security preferences.</p>
      </header>
      {saveMessage && <p role="status" className="mb-4 rounded-xl bg-sand p-3 text-sm">{saveMessage}</p>}
      <div className="space-y-3">
        {sections.map(([id, label]) => {
          const open = openSection === id;
          return (
            <section className="card p-0" key={id}>
              <h2>
                <button type="button" className="flex w-full items-center justify-between p-5 text-left" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpenSection(open ? null : id)}>
                  <span className="font-bold">{label}</span><span aria-hidden="true">{open ? '−' : '+'}</span>
                </button>
              </h2>
              {open && (
                <div id={`${id}-panel`} className="border-t border-ink/10 p-5">
                  {id === 'personal' && (
                    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void saveProfile({}); }}>
                      <p className="text-xs text-ink/60">Public-facing profile information</p>
                      <label className="block text-sm font-bold">Display name<input className="field mt-1" required value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} /></label>
                      <label className="block text-sm font-bold">Bio<textarea className="field mt-1 min-h-24" value={form.bio} onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))} /></label>
                      <label className="block text-sm font-bold">Interests<textarea className="field mt-1 min-h-20" value={form.interests} onChange={(event) => setForm((current) => ({ ...current, interests: event.target.value }))} /><span className="mt-1 block text-xs font-normal text-ink/60">One interest per line.</span></label>
                      <label className="block text-sm font-bold">Private legal name<input className="field mt-1" required value={form.legalName} onChange={(event) => setForm((current) => ({ ...current, legalName: event.target.value }))} /><span className="mt-1 block text-xs font-normal text-ink/60">Private to you.</span></label>
                      {form.representationType === 'ORGANIZATION' && <label className="block text-sm font-bold">Organization name<input className="field mt-1" required value={form.organizationName} onChange={(event) => setForm((current) => ({ ...current, organizationName: event.target.value }))} /></label>}
                      <div className="flex justify-end gap-2">
                        <button type="button" className="button-quiet" onClick={cancelProfileChanges}>Cancel</button>
                        <button className="button-primary">Save personal information</button>
                      </div>
                    </form>
                  )}
                  {id === 'photo' && (
                    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void saveProfile({}); }}>
                      {form.avatarUrl && <img src={form.avatarUrl} alt="Current profile photo" className="h-24 w-24 rounded-full object-cover" />}
                      <label className="block text-sm font-bold">Profile photo URL<input className="field mt-1" type="url" value={form.avatarUrl} onChange={(event) => setForm((current) => ({ ...current, avatarUrl: event.target.value }))} /></label>
                      <label className="block text-sm font-bold">Banner URL<input className="field mt-1" type="url" value={form.bannerUrl} onChange={(event) => setForm((current) => ({ ...current, bannerUrl: event.target.value }))} /></label>
                      <div className="flex justify-end gap-2">
                        <button type="button" className="button-quiet" onClick={cancelProfileChanges}>Cancel</button>
                        <button className="button-primary">Save photo settings</button>
                      </div>
                    </form>
                  )}
                  {id === 'folk-id' && (
                    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void saveProfile({}); }}>
                      <label className="block text-sm font-bold">Folk ID<input className="field mt-1" required minLength={5} maxLength={32} pattern="^f@[a-z0-9]+(?:[._][a-z0-9]+)*$" value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value.toLowerCase() }))} /><span className="mt-1 block text-xs font-normal text-ink/60">Keep the f@ prefix. Folk IDs may be changed no more than once every 30 days.</span></label>
                      <div className="flex justify-end gap-2">
                        <button type="button" className="button-quiet" onClick={cancelProfileChanges}>Cancel</button>
                        <button className="button-primary">Save Folk ID</button>
                      </div>
                    </form>
                  )}
                  {id === 'contact' && <><VerificationSettings /><PhoneVerificationSettings /></>}
                  {id === 'security' && <><MfaSettings /><SecuritySettings /></>}
                  {id === 'privacy' && (
                    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void saveProfile({}); }}>
                      <label className="block text-sm font-bold">Profile visibility<select className="field mt-1" value={form.visibility} onChange={(event) => setForm((current) => ({ ...current, visibility: event.target.value as typeof form.visibility }))}><option value="PUBLIC">Public</option><option value="CONNECTIONS">Connections only</option><option value="PRIVATE">Private</option></select></label>
                      <p className="text-xs text-ink/60">Private account details remain excluded from public profile views.</p>
                      <div className="flex justify-end gap-2">
                        <button type="button" className="button-quiet" onClick={cancelProfileChanges}>Cancel</button>
                        <button className="button-primary">Save privacy settings</button>
                      </div>
                    </form>
                  )}
                  {id === 'account' && <><AccountLifecycleSettings /><PersonalDataExportSettings /></>}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <h2 className="mb-4 mt-10 text-2xl font-bold">Your posts</h2>
      <div className="space-y-5">{activity.posts.data.map((item) => <PostCard key={item.id} item={item} />)}</div>
    </div>
  );
}
