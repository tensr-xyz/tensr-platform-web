'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './frame-versions-panel.css';

export type FrameVersion = {
  id?: string;
  frame_key?: string;
  title?: string;
  version?: number;
  status?: string;
  in_use?: boolean;
  codes?: { id?: string; label?: string }[];
  created_at?: string;
  locked_at?: string;
};

function versionWhen(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return 'today';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function statusLabel(row: FrameVersion): string {
  const version = row.version != null ? `v${row.version}` : 'Version';
  if (row.status === 'locked' && row.in_use) return `${version} · locked, in use`;
  if (row.status === 'locked') return `${version} · locked`;
  if (row.status === 'draft') return `${version} · draft`;
  if (row.status === 'superseded') return `${version} · previous`;
  return version;
}

/**
 * I9 · Frame versions (locked frame). Lives beside Coding history on Interviews.
 */
export function FrameVersionsPanel({
  projectId,
  frameKey,
  refreshKey = 0,
  onLock,
}: {
  projectId: string;
  frameKey?: string;
  refreshKey?: number;
  /** Optional codes to lock when the panel offers Lock (tests / parent supply). */
  onLock?: () => Promise<void> | void;
}) {
  const [versions, setVersions] = useState<FrameVersion[] | null>(null);
  const [locked, setLocked] = useState<FrameVersion | null>(null);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const params = frameKey ? `?frame_key=${encodeURIComponent(frameKey)}` : '';
    setError('');
    void flowJson<{
      versions?: FrameVersion[];
      locked?: FrameVersion | null;
      hint?: string;
    }>(`/api/projects/${projectId}/frame-versions${params}`)
      .then(body => {
        setVersions(body.versions || []);
        setLocked(body.locked || null);
        setHint(
          body.hint ||
            'New interviews added to a locked frame are coded with it. Nothing already coded moves until you apply a new version.'
        );
      })
      .catch(err => {
        setVersions([]);
        setLocked(null);
        setError(err instanceof Error ? err.message : 'Frame versions did not load.');
      });
  }, [projectId, frameKey]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const lockNow = async () => {
    if (!onLock) return;
    setBusy(true);
    setError('');
    try {
      await onLock();
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock the frame.');
    } finally {
      setBusy(false);
    }
  };

  const title = locked?.title || locked?.frame_key || frameKey || 'Shared frame';
  const headline = locked
    ? `v${locked.version} · locked, in use`
    : versions?.[0]
      ? statusLabel(versions[0])
      : 'No locked frame yet';

  return (
    <aside className="frame-versions" aria-label="Frame versions">
      <header className="frame-versions-head">
        <p className="frame-versions-kicker">{title} · shared by survey and interviews</p>
        <h2 className="frame-versions-title">{headline}</h2>
      </header>

      <div className="frame-versions-impact">
        <p className="frame-versions-section-label">With this locked frame</p>
        <div className="frame-versions-row">
          <span>Existing codes</span>
          <span className="frame-versions-ok">unchanged</span>
        </div>
        <div className="frame-versions-row">
          <span>New interviews</span>
          <span>coded with locked version</span>
        </div>
      </div>

      <div className="frame-versions-list">
        <p className="frame-versions-section-label">Versions</p>
        {error ? <p className="frame-versions-error">{error}</p> : null}
        {versions === null ? (
          <p className="frame-versions-empty">Loading…</p>
        ) : !versions.length ? (
          <p className="frame-versions-empty">
            Lock a codeframe to freeze counts for new interviews.
          </p>
        ) : (
          versions.map(row => (
            <div className="frame-versions-row" key={row.id || `${row.frame_key}-${row.version}`}>
              <span>{statusLabel(row)}</span>
              <span className="frame-versions-when">
                {versionWhen(row.locked_at || row.created_at)}
              </span>
            </div>
          ))
        )}
      </div>

      <p className="frame-versions-hint">{hint}</p>

      <div className="frame-versions-actions">
        {onLock ? (
          <Button
            className="frame-versions-lock"
            type="button"
            disabled={busy}
            onClick={() => void lockNow()}
          >
            {busy ? 'Locking…' : locked ? 'Lock new version' : 'Lock frame'}
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
