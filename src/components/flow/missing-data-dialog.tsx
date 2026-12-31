'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import {
  completeCasesFilterPath,
  missingDataCanSaveFilter,
  missingDataEyebrow,
  missingDataFooterNote,
  missingDataPath,
  missingDataSaveLabel,
  missingDataTitle,
  type MissingDataSummary,
} from '@/lib/missing-data-panel';
import './missing-data-dialog.css';

/** Paper TEN-161 · Responses → Missing data (MCAR + complete cases). */
export function MissingDataDialog({
  datasetId,
  open,
  onOpenChange,
  onSaved,
}: {
  datasetId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (payload: { dataset_id: string; parent_dataset_id?: string; summary?: string }) => void;
}) {
  const [summary, setSummary] = useState<MissingDataSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !datasetId) return;
    let live = true;
    setBusy(true);
    setError('');
    setSummary(null);
    void flowJson<MissingDataSummary>(missingDataPath(datasetId))
      .then(next => {
        if (!live) return;
        setSummary(next);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load missing data');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, datasetId]);

  const canSave = missingDataCanSaveFilter(summary) && Boolean(datasetId) && !saving;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="missing-data-dialog flow-modal"
        aria-describedby="missing-data-note"
      >
        <div className="flow-modal-head">
          <DialogTitle className="missing-data-eyebrow">{missingDataEyebrow()}</DialogTitle>
          <div className="missing-data-title">{missingDataTitle()}</div>
        </div>

        <div className="flow-modal-body">
          {busy ? (
            <div className="missing-data-list" aria-busy="true">
              <p className="missing-data-complete" role="status">
                Loading missing data
              </p>
              <Skeleton className="missing-data-skeleton" />
              <Skeleton className="missing-data-skeleton short" />
            </div>
          ) : null}

          {!busy && error ? <p className="flow-error">{error}</p> : null}

          {!busy && !error && summary ? (
            <div className="missing-data-list">
              <div className="missing-data-mcar" data-testid="missing-data-mcar">
                {summary.mcar_line}
              </div>
              <div className="missing-data-complete" data-testid="missing-data-complete">
                {summary.complete_line}
              </div>
              <Button
                type="button"
                className="missing-data-save"
                data-testid="missing-data-save"
                disabled={!canSave}
                onClick={() => {
                  if (!datasetId || !canSave) return;
                  setSaving(true);
                  setError('');
                  void flowJson<{
                    dataset_id: string;
                    parent_dataset_id?: string;
                    summary?: string;
                  }>(completeCasesFilterPath(datasetId), {
                    method: 'POST',
                    body: JSON.stringify({}),
                  })
                    .then(saved => {
                      onSaved?.(saved);
                      onOpenChange(false);
                    })
                    .catch(err => {
                      setError(
                        err instanceof Error ? err.message : 'Could not save complete-cases filter'
                      );
                    })
                    .finally(() => setSaving(false));
                }}
              >
                {missingDataSaveLabel()}
              </Button>
            </div>
          ) : null}
        </div>

        <p id="missing-data-note" className="missing-data-note flow-modal-foot">
          {missingDataFooterNote()}
        </p>
      </DialogContent>
    </Dialog>
  );
}
