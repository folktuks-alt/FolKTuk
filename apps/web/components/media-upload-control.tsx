'use client';

import { ChangeEvent, useRef, useState } from 'react';
import { completeMediaUpload, uploadMediaFile } from '../lib/api';
import type { MediaCategory } from '../lib/types';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 8192;

export function MediaUploadControl({
  category,
  resourceId,
  label,
  stepUpAssertion,
  getStepUpAssertion,
  onCompleted,
}: {
  category: MediaCategory;
  resourceId: string;
  label: string;
  stepUpAssertion?: string;
  getStepUpAssertion?: () => Promise<string>;
  onCompleted: (assetId: string) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function validateFile(file: File) {
    if (!ALLOWED_TYPES.has(file.type)) {
      throw new Error('Choose a JPEG, PNG or WebP image.');
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new Error('Image exceeds the 10 MiB limit.');
    }
    const bitmap = await createImageBitmap(file);
    if (
      bitmap.width > MAX_DIMENSION
      || bitmap.height > MAX_DIMENSION
      || bitmap.width * bitmap.height > MAX_DIMENSION * MAX_DIMENSION
    ) {
      bitmap.close();
      throw new Error('Image dimensions exceed the approved limit.');
    }
    bitmap.close();
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setMessage('Validating image...');
    try {
      await validateFile(file);
      setMessage('Uploading...');
      const assertion = stepUpAssertion ?? await getStepUpAssertion?.();
      const session = await uploadMediaFile({
        file,
        category,
        resourceId,
        stepUpAssertion: assertion,
      });
      setMessage('Processing and scanning...');
      const completed = await completeMediaUpload(session.assetId);
      if (completed.state !== 'APPROVED') {
        throw new Error('Image processing or scanning did not approve this file.');
      }
      setMessage('Attaching approved media...');
      await onCompleted(session.assetId);
      setMessage('Upload complete.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to upload media.');
      setMessage('');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-bold">{label}</label>
      <input
        ref={inputRef}
        className="field"
        type="file"
        aria-label={label}
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={upload}
      />
      {message && <p role="status" className="text-sm text-ink/60">{message}</p>}
      {error && <p role="alert" className="text-sm text-coral">{error}</p>}
    </div>
  );
}
