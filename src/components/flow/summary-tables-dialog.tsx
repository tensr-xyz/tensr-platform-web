'use client';

import { useState } from 'react';
import { Button } from '@/components/atoms/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/molecules/dialog';
import { flowJson } from '@/lib/flow-api';
import { summaryTablesNote } from '@/lib/tables-first-run';
import '@/components/flow/summary-tables-dialog.css';

/** Tables → Summary tables: one-click one-way tables (Paper / Displayr D106). */
export function SummaryTablesDialog({
  datasetId,
  open,
  onOpenChange,
  onSaved,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (note: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const run = () => {
    if (!datasetId || busy) return;
    setBusy(true);
    setError('');
    setNote('');
    void flowJson<{ n_saved?: number; truncated?: boolean; limit?: number }>(
      `/datasets/${datasetId}/data-checks/summary-tables/save`,
      { method: 'POST', body: JSON.stringify({}) }
    )
      .then(result => {
        const text = summaryTablesNote(result);
        setNote(text);
        onSaved?.(text);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not build summary tables'))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="summary-tables-dialog flow-modal"
        aria-describedby="summary-tables-copy"
      >
        <div className="summary-tables-head flow-modal-head">
          <DialogTitle className="summary-tables-title">Summary tables</DialogTitle>
        </div>
        <div className="flow-modal-body">
          <DialogDescription id="summary-tables-copy" className="summary-tables-copy">
            Build a one-way table for every question: unweighted counts, shares, and missing.
            Weights and helper variables are left out. The same set opens as charts from Tables →
            Chart, and the run writes a summary report.
          </DialogDescription>
          {error ? <p className="summary-tables-error">{error}</p> : null}
          {note ? <p className="summary-tables-note">{note}</p> : null}
        </div>
        <div className="summary-tables-foot flow-modal-foot">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" disabled={!datasetId || busy} onClick={run}>
            {busy ? 'Building…' : 'Run summary tables'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
