'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { MediaUploadControl } from '../../components/media-upload-control';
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
  const [accessVerified, setAccessVerified] = useState(false);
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
    username: '',
    visibility: 'PUBLIC' as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE',
  });
  const [baselineForm, setBaselineForm] = useState(form);
  const [pendingProfileSave, setPendingProfileSave] = useState<typeof form | null>(null);
  const [savePassword, setSavePassword] = useState('');
  const [saveMfaCode, setSaveMfaCode] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);
  const [mediaPassword, setMediaPassword] = useState('');
  const [mediaMfaCode, setMediaMfaCode] = useState('');
  const [profilePictureUrl, setProfilePictureUrl] = useState('');
  const [profileBannerUrl, setProfileBannerUrl] = useState('');
  const [mediaRemovalBusy, setMediaRemovalBusy] = useState(false);

  const authenticated = Boolean(user);
  const accessGranted = authenticated && accessVerified && Date.now() < expiresAt;

  useEffect(() => {
    if (!expiresAt) return;
    const timeout = window.setTimeout(() => {
      setAccessVerified(false);
      setExpiresAt(0);
      setActivity(null);
      setPendingProfileSave(null);
      setSavePassword('');
      setSaveMfaCode('');
      setGateError('Your re-authentication has expired. Confirm access again.');
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [expiresAt]);

  if (!user) return <div className="card"><h1 className="text-2xl font-bold">Log in to see your activity.</h1></div>;

  async function verifyPassword(event: FormEvent) {
    event.preventDefault();
    setGateError('');
    setGateBusy(true);
    try {
      const { assertion, expiresAt: assertionExpiresAt } = await api<{
        assertion: string;
        expiresAt: string;
      }>('/identity/mfa/step-up', {
        method: 'POST',
        body: JSON.stringify({
          action: 'profile.settings.access',
          password,
          ...(mfaCode ? { code: mfaCode } : {}),
        }),
      });
      const loaded = await api<Activity>('/users/me/activity?page=1&limit=20', {
        headers: { 'X-Step-Up-Assertion': assertion },
      });
      const nextForm = {
        displayName: loaded.profile?.displayName ?? '',
        legalName: loaded.profile?.legalName ?? '',
        representationType: loaded.profile?.representationType ?? 'INDIVIDUAL',
        organizationName: loaded.profile?.organizationName ?? '',
        bio: loaded.profile?.bio ?? '',
        interests: (loaded.profile?.interests ?? []).join('\n'),
        username: loaded.profile?.username ?? '',
        visibility: loaded.profile?.visibility ?? 'PUBLIC',
      };
      setActivity(loaded);
      const [pictureDelivery, bannerDelivery] = await Promise.all([
        loaded.profile?.avatarMediaId
          ? api<{ url: string }>(`/media/${loaded.profile.avatarMediaId}/delivery`)
          : Promise.resolve(null),
        loaded.profile?.bannerMediaId
          ? api<{ url: string }>(`/media/${loaded.profile.bannerMediaId}/delivery`)
          : Promise.resolve(null),
      ]);
      setProfilePictureUrl(pictureDelivery?.url ?? '');
      setProfileBannerUrl(bannerDelivery?.url ?? '');
      setForm(nextForm);
      setBaselineForm(nextForm);
      setExpiresAt(new Date(assertionExpiresAt).getTime());
      setAccessVerified(true);
      setPassword('');
      setMfaCode('');
    } catch (cause) {
      setAccessVerified(false);
      setExpiresAt(0);
      setGateError(cause instanceof Error ? cause.message : 'Unable to verify your password.');
    } finally {
      setGateBusy(false);
    }
  }

  function saveProfile(fields: Partial<typeof form>) {
    setSaveMessage('');
    setSaveError('');
    setSavePassword('');
    setSaveMfaCode('');
    setPendingProfileSave({
      ...form,
      ...fields,
      interests: fields.interests === undefined
        ? form.interests
        : fields.interests,
    });
  }

  async function confirmProfileSave(event: FormEvent) {
    event.preventDefault();
    if (!pendingProfileSave) return;
    setSaveError('');
    setSaveBusy(true);
    try {
      const { assertion, expiresAt: assertionExpiresAt } = await api<{
        assertion: string;
        expiresAt: string;
      }>('/identity/mfa/step-up', {
        method: 'POST',
        body: JSON.stringify({
          action: 'profile.settings.access',
          password: savePassword,
          ...(saveMfaCode ? { code: saveMfaCode } : {}),
        }),
      });
      setExpiresAt(new Date(assertionExpiresAt).getTime());
      setAccessVerified(true);
      const updated = await api<User>('/users/me', {
        method: 'PATCH',
        headers: { 'X-Step-Up-Assertion': assertion },
        body: JSON.stringify({
          username: pendingProfileSave.username,
          displayName: pendingProfileSave.displayName,
          legalName: pendingProfileSave.legalName,
          representationType: pendingProfileSave.representationType,
          organizationName: pendingProfileSave.organizationName,
          bio: pendingProfileSave.bio,
          interests: pendingProfileSave.interests.split('\n').map((value) => value.trim()).filter(Boolean),
          visibility: pendingProfileSave.visibility,
        }),
      });
      updateUser(updated);
      setForm(pendingProfileSave);
      setBaselineForm(pendingProfileSave);
      setSaveMessage('Changes saved.');
      setActivity((current) => current ? { ...current, ...updated } : current);
      setPendingProfileSave(null);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Unable to save changes.');
    } finally {
      setSaveBusy(false);
      setSavePassword('');
      setSaveMfaCode('');
    }
  }

  function cancelProfileSave() {
    setPendingProfileSave(null);
    setSavePassword('');
    setSaveMfaCode('');
    setSaveError('');
  }

  function cancelProfileChanges() {
    setForm(baselineForm);
    setSaveMessage('Unsaved changes discarded.');
  }

  async function issueMediaStepUp() {
    const result = await api<{ assertion: string }>('/identity/mfa/step-up', {
      method: 'POST',
      body: JSON.stringify({
        action: 'profile.settings.access',
        password: mediaPassword,
        ...(mediaMfaCode ? { code: mediaMfaCode } : {}),
      }),
    });
    return result.assertion;
  }

  async function removeProfileMedia(category: 'PROFILE_PICTURE' | 'PROFILE_BANNER') {
    const assetId = category === 'PROFILE_PICTURE'
      ? activity?.profile?.avatarMediaId
      : activity?.profile?.bannerMediaId;
    if (!assetId || mediaRemovalBusy) return;
    setMediaRemovalBusy(true);
    setSaveError('');
    try {
      const assertion = await issueMediaStepUp();
      await api(`/media/${assetId}`, {
        method: 'DELETE',
        headers: { 'X-Step-Up-Assertion': assertion },
      });
      setActivity((current) => current ? {
        ...current,
        profile: current.profile ? {
          ...current.profile,
          ...(category === 'PROFILE_PICTURE'
            ? { avatarMediaId: null }
            : { bannerMediaId: null }),
        } : current.profile,
      } : current);
      if (category === 'PROFILE_PICTURE') setProfilePictureUrl('');
      else setProfileBannerUrl('');
      setSaveMessage('Managed media removed.');
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Unable to remove managed media.');
    } finally {
      setMediaRemovalBusy(false);
    }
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
      {pendingProfileSave && (
        <section className="card mb-4 space-y-4" aria-labelledby="profile-save-step-up-title">
          <form onSubmit={confirmProfileSave} className="space-y-4">
            <div>
              <h2 id="profile-save-step-up-title" className="text-lg font-bold">Confirm save to Profile Settings</h2>
              <p className="mt-1 text-sm text-ink/60">
                Each profile update requires fresh verification. Enter your current password and, if enabled, an authenticator or backup code.
              </p>
            </div>
            <label className="block space-y-2 text-sm font-bold">
              <span>Current password</span>
              <PasswordInput
                label="Current password to save profile changes"
                className="field"
                autoComplete="current-password"
                value={savePassword}
                onChange={(event) => setSavePassword(event.target.value)}
                required
              />
            </label>
            <label className="block space-y-2 text-sm font-bold">
              <span>Authenticator or backup code (if MFA is enabled)</span>
              <input
                className="field"
                aria-label="Authenticator or backup code to save profile changes"
                autoComplete="one-time-code"
                value={saveMfaCode}
                onChange={(event) => setSaveMfaCode(event.target.value)}
              />
            </label>
            {saveError && <p role="alert" className="text-sm text-coral">{saveError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="button-quiet" onClick={cancelProfileSave} disabled={saveBusy}>Cancel save</button>
              <button className="button-primary" disabled={saveBusy}>
                {saveBusy ? 'Verifying and saving...' : 'Confirm and save changes'}
              </button>
            </div>
          </form>
        </section>
      )}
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
                    <div className="space-y-6">
                      <label className="block text-sm font-bold">
                        Current password
                        <PasswordInput label="Current password for media upload" className="field mt-1" autoComplete="current-password" value={mediaPassword} onChange={(event) => setMediaPassword(event.target.value)} required />
                      </label>
                      <label className="block text-sm font-bold">
                        Authenticator or backup code <span className="font-normal text-ink/60">(only if MFA is enabled)</span>
                        <input className="field mt-1" value={mediaMfaCode} onChange={(event) => setMediaMfaCode(event.target.value)} autoComplete="one-time-code" />
                      </label>
                      {saveError && <p role="alert" className="text-sm text-coral">{saveError}</p>}
                      <MediaUploadControl
                        category="PROFILE_PICTURE"
                        resourceId={user.id}
                        label="Profile picture"
                        getStepUpAssertion={issueMediaStepUp}
                        onCompleted={async (assetId) => {
                          const assertion = await issueMediaStepUp();
                          await api(`/media/${assetId}/publish-profile`, {
                            method: 'POST',
                            headers: { 'X-Step-Up-Assertion': assertion },
                            body: JSON.stringify({ category: 'PROFILE_PICTURE' }),
                          });
                          const delivery = await api<{ url: string }>(`/media/${assetId}/delivery`);
                          setProfilePictureUrl(delivery.url);
                          setActivity((current) => current ? {
                            ...current,
                            profile: current.profile ? {
                              ...current.profile,
                              avatarMediaId: assetId,
                            } : current.profile,
                          } : current);
                        }}
                      />
                      {profilePictureUrl && (
                        <div className="space-y-2">
                          <img src={profilePictureUrl} alt="Current profile picture" className="h-24 w-24 rounded-full object-cover" />
                          <button type="button" className="button-quiet" disabled={mediaRemovalBusy} onClick={() => void removeProfileMedia('PROFILE_PICTURE')}>Remove profile picture</button>
                        </div>
                      )}
                      <MediaUploadControl
                        category="PROFILE_BANNER"
                        resourceId={user.id}
                        label="Profile banner"
                        getStepUpAssertion={issueMediaStepUp}
                        onCompleted={async (assetId) => {
                          const assertion = await issueMediaStepUp();
                          await api(`/media/${assetId}/publish-profile`, {
                            method: 'POST',
                            headers: { 'X-Step-Up-Assertion': assertion },
                            body: JSON.stringify({ category: 'PROFILE_BANNER' }),
                          });
                          const delivery = await api<{ url: string }>(`/media/${assetId}/delivery`);
                          setProfileBannerUrl(delivery.url);
                          setActivity((current) => current ? {
                            ...current,
                            profile: current.profile ? {
                              ...current.profile,
                              bannerMediaId: assetId,
                            } : current.profile,
                          } : current);
                        }}
                      />
                      {profileBannerUrl && (
                        <div className="space-y-2">
                          <img src={profileBannerUrl} alt="Current profile banner" className="h-32 w-full rounded-xl object-cover" />
                          <button type="button" className="button-quiet" disabled={mediaRemovalBusy} onClick={() => void removeProfileMedia('PROFILE_BANNER')}>Remove profile banner</button>
                        </div>
                      )}
                    </div>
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
