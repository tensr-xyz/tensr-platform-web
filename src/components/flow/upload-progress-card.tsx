'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { describeUploadProgress, limitTitle, splitLimitMessage } from '@/lib/upload-progress';
import './upload-progress-card.css';

/** Where a file is while it goes up: sending, carried on after a drop, or being read. */
export function UploadProgressCard({
  fileName,
  mark,
  size,
  pct,
  resumedFraction,
  stalled,
  onRetry,
}: {
  fileName: string;
  mark: string;
  size: number;
  pct: number;
  resumedFraction?: number;
  stalled?: boolean;
  onRetry?: () => void;
}) {
  const view = describeUploadProgress({ size, pct, resumedFraction, stalled });
  return (
    <section
      className="upload-card"
      data-phase={view.phase}
      aria-label={`Uploading ${fileName}`}
      aria-live="polite"
    >
      <div className="upload-card-head">
        <span className="sources-kind">{mark}</span>
        <span className="upload-card-text">
          <strong>{fileName}</strong>
          <span className="upload-card-note">{view.note}</span>
        </span>
        <span className="upload-card-percent">
          {view.percent === null ? 'Preparing…' : `${view.percent}%`}
        </span>
        {view.phase === 'stalled' && onRetry ? (
          <span className="upload-card-actions">
            <Button className="flow-btn primary" type="button" onClick={onRetry}>
              Retry
            </Button>
          </span>
        ) : null}
      </div>
      <div
        className="upload-card-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={view.bar}
      >
        <span style={{ width: `${view.bar}%` }} />
      </div>
      {view.sizeLine ? <span className="upload-card-size">{view.sizeLine}</span> : null}
    </section>
  );
}

/** The plan's size limit refused the file. Nothing was sent. */
export function UploadLimitCard({
  fileName,
  mark,
  message,
  onDismiss,
}: {
  fileName: string;
  mark: string;
  message: string;
  onDismiss: () => void;
}) {
  const { text, upgradeHref } = splitLimitMessage(message);
  return (
    <section className="upload-card upload-card-limit" role="alert">
      <div className="upload-card-head">
        <span className="sources-kind">{mark}</span>
        <span className="upload-card-text">
          <strong>{limitTitle(fileName, message)}</strong>
          <span className="upload-card-note">{text}</span>
        </span>
        <span className="upload-card-actions">
          <Button className="flow-btn" type="button" onClick={onDismiss}>
            Dismiss
          </Button>
          {upgradeHref ? (
            <Link className="flow-btn sources-ink upload-card-upgrade" href={upgradeHref}>
              Upgrade
            </Link>
          ) : null}
        </span>
      </div>
    </section>
  );
}
