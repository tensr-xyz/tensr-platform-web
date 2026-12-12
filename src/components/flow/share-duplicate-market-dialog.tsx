'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import './share-duplicate-market-dialog.css';
import { Loader } from '@/components/molecules/loading';

type DatasetChoice = { id: string; label: string };

function datasetChoicesFrom(page: unknown): DatasetChoice[] {
  const rows = Array.isArray(page)
    ? page
    : Array.isArray((page as { datasets?: unknown })?.datasets)
      ? ((page as { datasets: unknown[] }).datasets as unknown[])
      : [];
  const out: DatasetChoice[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const id = String((row as { id?: unknown }).id || '').trim();
    if (!id || seen.has(id)) continue;
    const label = String(
      (row as { name?: unknown; title?: unknown; filename?: unknown }).name ||
        (row as { title?: unknown }).title ||
        (row as { filename?: unknown }).filename ||
        id
    ).trim();
    seen.add(id);
    out.push({ id, label });
  }
  return out;
}

/** Duplicate this published report onto another market file (TEN-171 C6). */
export function ShareDuplicateMarketDialog({
  projectId,
  projectName,
  activeDatasetId,
  onClose,
  onDone,
}: {
  projectId: string;
  projectName: string;
  activeDatasetId?: string;
  onClose: () => void;
  onDone: (copyProjectId: string) => void;
}) {
  const [name, setName] = useState(`${projectName} · copy`);
  const [datasets, setDatasets] = useState<DatasetChoice[] | null>(null);
  const [datasetId, setDatasetId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    void flowJson<unknown>('/datasets?scope=all')
      .then(page => {
        if (!live) return;
        const choices = datasetChoicesFrom(page).filter(row => row.id !== activeDatasetId);
        setDatasets(choices);
        setDatasetId(choices[0]?.id || '');
      })
      .catch(err => {
        if (!live) return;
        setDatasets([]);
        setError(err instanceof Error ? err.message : 'Could not load your files');
      });
    return () => {
      live = false;
    };
  }, [activeDatasetId]);

  const selectedLabel = useMemo(
    () => datasets?.find(row => row.id === datasetId)?.label || '',
    [datasets, datasetId]
  );

  const run = () => {
    const nextName = name.trim() || `${projectName} · copy`;
    if (!datasetId) {
      setError('Pick a file to swap in.');
      return;
    }
    setBusy(true);
    setError('');
    void flowJson<{ project?: { id?: string } }>(`/api/projects/${projectId}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ name: nextName, with_data: false }),
    })
      .then(dup => {
        const copyId = String(dup.project?.id || '').trim();
        if (!copyId) throw new Error('Could not duplicate this project');
        return flowJson(`/api/projects/${copyId}/swap-dataset`, {
          method: 'POST',
          body: JSON.stringify({ dataset_id: datasetId }),
        }).then(() => copyId);
      })
      .then(copyId => {
        onDone(copyId);
        onClose();
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not duplicate that report');
        setBusy(false);
      });
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="share-dialog share-duplicate-market flow-modal">
        <DialogHeader className="share-head flow-modal-head">
          <DialogTitle>Duplicate for another market</DialogTitle>
          <DialogDescription>
            Same pages, layout and controls. Every output re-runs on the file you pick.
          </DialogDescription>
        </DialogHeader>
        <div className="share-body share-scroll flow-modal-body">
          <label className="share-duplicate-field">
            <span>Name</span>
            <Input
              aria-label="Duplicate name"
              value={name}
              onChange={event => setName(event.target.value)}
            />
          </label>
          <label className="share-duplicate-field">
            <span>Data</span>
            {datasets === null ? (
              <Loader centered size="sm" message="Loading files" />
            ) : datasets.length ? (
              <ChoiceSelect
                aria-label="Data file"
                value={datasetId}
                options={datasets.map(row => ({ value: row.id, label: row.label }))}
                onValueChange={setDatasetId}
              />
            ) : (
              <p className="flow-muted">Add another prepared file first, then swap it in here.</p>
            )}
          </label>
          {selectedLabel ? (
            <div className="share-duplicate-summary" aria-label="Duplicate summary">
              <p>✓ Pages, layout and controls stay the same</p>
              <p>✓ Tables re-run on {selectedLabel}</p>
              <p>✓ Filters and the calculator carry over</p>
            </div>
          ) : null}
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
        <div className="share-foot flow-modal-foot">
          <span className="share-foot-note" />
          <span className="share-picker-actions">
            <Button className="flow-btn" type="button" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={busy || !datasetId}
              onClick={run}
            >
              Duplicate and publish
            </Button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
