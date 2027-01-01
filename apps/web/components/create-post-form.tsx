'use client';

import { FormEvent, useState } from 'react';
import { post } from '../lib/api';
import { MediaUploadControl } from './media-upload-control';
import { useAuth } from './auth-context';
import type { Post } from '../lib/types';

export function CreatePostForm({
  onCreated,
  communityId,
}: {
  onCreated: (post: Post) => void;
  communityId?: string;
}) {
  const { token } = useAuth();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdPostId, setCreatedPostId] = useState<string | null>(null);

  if (!token) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const created = await post<Post>('/posts', {
        title,
        content,
        published: true,
        ...(communityId ? { communityId } : {}),
      });
      setTitle('');
      setContent('');
      setCreatedPostId(created.id);
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create post');
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="card mb-8 space-y-3" onSubmit={submit}>
    <h2 className="text-lg font-bold">Start a conversation</h2>
    {error && <p className="text-sm text-coral">{error}</p>}
    <input className="field" placeholder="Post title" value={title} onChange={(e) => setTitle(e.target.value)} required />
    <textarea className="field min-h-24 resize-y" placeholder="What&apos;s on your mind?" value={content} onChange={(e) => setContent(e.target.value)} required />
    <button className="button-primary" disabled={submitting || Boolean(createdPostId)}>
      {submitting ? 'Publishing...' : 'Publish post'}
    </button>
    {createdPostId && (
      <MediaUploadControl
        category="POST_IMAGE"
        resourceId={createdPostId}
        label="Post image"
        onCompleted={(assetId) => post(`/posts/${createdPostId}/media`, {
          assetId,
          category: 'POST_IMAGE',
        })}
      />
    )}
  </form>;
}
