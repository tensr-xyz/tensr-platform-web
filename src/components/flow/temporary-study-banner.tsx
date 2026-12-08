'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';

import './temporary-study-banner.css';

type Props = {
  datasetId?: string | null;
  idleMinutes?: number | null;
  lastUsedAt?: string | null;
  onKept?: (datasetId: string) => void;
};

function minutesLeft(idleMinutes: number, lastUsedAt?: string | null): number {
  const last = lastUsedAt ? Date.parse(lastUsedAt) : NaN;
  if (!Number.isFinite(last) || idleMinutes <= 0) return idleMinutes;
  const elapsed = Math.max(0, (Date.now() - last) / 60000);
  return Math.max(1, Math.ceil(idleMinutes - elapsed));
}

/** Paper TEN-263 · Chat · Temporary study banner + Keep — under the project tabs. */
export function TemporaryStudyBanner({ datasetId, idleMinutes, lastUsedAt, onKept }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);

  const idle = typeof idleMinutes === 'number' ? idleMinutes : 0;
  if (!datasetId || idle <= 0 || kept) return null;

  const remaining = minutesLeft(idle, lastUsedAt);

  async function keep() {
    if (!datasetId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await flowJson(`/datasets/${encodeURIComponent(datasetId)}/temporary-study/keep`, {
        method: 'POST',
      });
      setKept(true);
      onKept?.(datasetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not keep this study.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="temp-study-banner" role="status" data-testid="temporary-study-banner">
      <div className="temp-study-banner__copy">
        <span className="temp-study-banner__icon" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M6 3.4V6.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="6" cy="8.4" r="0.7" fill="currentColor" />
          </svg>
        </span>
        <div className="temp-study-banner__text">
          <strong>Temporary study, deleted after {remaining} min idle</strong>
          <span>
            Uploaded from chat. Keep it to save into this project, or it deletes itself when idle.
          </span>
          {error ? <span className="temp-study-banner__error">{error}</span> : null}
        </div>
      </div>
      <Button
        type="button"
        className="temp-study-banner__keep"
        onClick={() => void keep()}
        disabled={busy}
        data-testid="temporary-study-keep"
      >
        {busy ? 'Keeping…' : 'Keep'}
      </Button>
    </div>
  );
}
