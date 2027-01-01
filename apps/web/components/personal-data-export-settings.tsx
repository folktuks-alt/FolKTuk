'use client';

import { useEffect, useState } from 'react';
import { downloadBlob, get, post } from '../lib/api';

type ExportRequest = {
  id: string;
  status: 'PENDING' | 'READY' | 'EXPIRED' | 'FAILED';
  expiresAt: string;
  completedAt: string | null;
  downloadedAt: string | null;
  createdAt: string;
};

export function PersonalDataExportSettings() {
  const [exports, setExports] = useState<ExportRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    get<ExportRequest[]>('/identity/data-export')
      .then(setExports)
      .catch(() => setExports([]));
  }, []);

  async function requestExport() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await post<ExportRequest>('/identity/data-export/request', {});
      setExports((current) => [created, ...current]);
      setMessage('Your personal data export is ready for download.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to prepare your export.');
    } finally {
      setBusy(false);
    }
  }

  async function download(exportRequest: ExportRequest) {
    setBusy(true);
    setError('');
    try {
      await downloadBlob(
        `/identity/data-export/${exportRequest.id}/download`,
        `folktuk-data-export-${exportRequest.id}.zip`,
      );
      setMessage('Your personal data export download has started.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to download your export.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-6 space-y-4" aria-labelledby="personal-data-export-heading">
      <div>
        <h2 id="personal-data-export-heading" className="text-xl font-bold">Personal data export</h2>
        <p className="mt-1 text-sm text-ink/60">
          Prepare a protected ZIP copy containing JSON data for account identity/profile, posts, comments, reactions, communities and notifications, plus a human-readable manifest. Downloads are available for 24 hours after the export is ready.
        </p>
      </div>
      {message && <p role="status" className="rounded-xl bg-sand p-3 text-sm">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
      <button className="button-primary" type="button" onClick={requestExport} disabled={busy}>
        {busy ? 'Preparing...' : 'Request export'}
      </button>
      {exports.length > 0 && (
        <div className="space-y-2">
          {exports.map((exportRequest) => (
            <div className="flex items-center justify-between rounded-xl bg-sand p-3" key={exportRequest.id}>
              <div>
                <p className="text-sm font-semibold">{exportRequest.status}</p>
                <p className="text-xs text-ink/60">
                  Available until {new Date(exportRequest.expiresAt).toLocaleString()}
                </p>
              </div>
              {exportRequest.status === 'READY' && (
                <button className="button-quiet" type="button" disabled={busy} onClick={() => download(exportRequest)}>
                  Download
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
