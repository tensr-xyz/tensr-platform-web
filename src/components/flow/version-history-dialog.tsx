'use client';
import { Loader } from '@/components/molecules/loading';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  formatRevisionWhen,
  revisionMeta,
  revisionPagesLabel,
  revisionTitle,
  revisionsEmptyLabel,
  visibleRevisions,
  type ReportRevision,
  type ReportRevisionList,
} from '@/lib/report-history';

/** Report version history with restore across sessions (Paper 6o, Displayr D634). */
export function VersionHistoryDialog({
  datasetId,
  open,
  onOpenChange,
  onRestored,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: () => void;
}) {
  const [rows, setRows] = useState<ReportRevision[] | null>(null);
  const [currentPages, setCurrentPages] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    if (!datasetId) return;
    setError('');
    try {
      const [list, current] = await Promise.all([
        flowJson<ReportRevisionList>(`/datasets/${datasetId}/report/revisions`),
        flowJson<{ document?: { pages?: unknown[] } | null }>(
          `/datasets/${datasetId}/report/document`
        ).catch(() => ({ document: null })),
      ]);
      setRows(visibleRevisions(list.revisions));
      const pages = current.document?.pages;
      setCurrentPages(Array.isArray(pages) ? pages.length : null);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load version history');
    }
  }, [datasetId]);

  useEffect(() => {
    if (!open) return;
    setRows(null);
    setCurrentPages(null);
    setConfirmId(null);
    setNote('');
    setBusy(false);
    void load();
  }, [open, load]);

  async function restore(revision: ReportRevision) {
    if (!datasetId || busy) return;
    setBusy(true);
    setError('');
    try {
      await flowJson(
        `/datasets/${datasetId}/report/revisions/${encodeURIComponent(revision.id)}/restore`,
        { method: 'POST' }
      );
      setConfirmId(null);
      setNote(`Restored “${revisionTitle(revision)}”. The version before it is kept.`);
      onRestored?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore that version');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="version-history-dialog" aria-describedby="version-history-note">
        <header className="version-history-head">
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription id="version-history-note">
            Every change to the report is kept. Restore an earlier version and the current one is
            saved first, so you can come back.
          </DialogDescription>
        </header>

        <div className="version-history-list" aria-busy={rows === null}>
          <div className="version-history-row" data-current="true">
            <span className="version-history-what">
              <strong>Current version</strong>
              <span>{currentPages == null ? 'Live report' : revisionPagesLabel(currentPages)}</span>
            </span>
            <span className="version-history-live">Live</span>
          </div>
          {rows === null ? <Loader centered size="sm" message="Loading versions" /> : null}
          {rows !== null && rows.length === 0 ? (
            <p className="version-history-empty">{revisionsEmptyLabel()}</p>
          ) : null}
          {(rows || []).map(revision => {
            const confirming = confirmId === revision.id;
            return (
              <div
                key={revision.id}
                className="version-history-row"
                data-confirming={confirming || undefined}
              >
                <span className="version-history-what">
                  <strong>{revisionTitle(revision)}</strong>
                  {confirming ? (
                    <span className="version-history-warn">
                      Replaces the current report. It is saved as a version first.
                    </span>
                  ) : (
                    <span title={formatRevisionWhen(revision.created_at)}>
                      {revisionMeta(revision)}
                    </span>
                  )}
                </span>
                {confirming ? (
                  <>
                    <Button
                      type="button"
                      className="version-history-ghost"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      className="version-history-primary"
                      disabled={busy}
                      onClick={() => void restore(revision)}
                    >
                      Restore this version
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    className="version-history-secondary"
                    disabled={busy}
                    aria-label={`Restore ${revisionTitle(revision)}, ${revisionMeta(revision)}`}
                    onClick={() => setConfirmId(revision.id)}
                  >
                    Restore
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {error ? <p className="version-history-error">{error}</p> : null}
        {note ? <p className="version-history-saved">{note}</p> : null}

        <footer className="version-history-foot">
          <span>The last 50 versions are kept. Data files have their own versions on Sources.</span>
          <Button
            type="button"
            className="version-history-secondary"
            onClick={() => onOpenChange(false)}
          >
            Done
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
