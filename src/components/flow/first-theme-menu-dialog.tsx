'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { useScoringMetadataColumns } from '@/hooks/use-scoring-metadata-columns';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { themeColumns } from '@/lib/flow-columns';
import { flowJson } from '@/lib/flow-api';
import './text-extras-dialog.css';

/** Search analyses → Text analysis → First theme. Same save as Responses → Save main theme only. */
export function FirstThemeMenuDialog({ children }: { children: ReactNode }) {
  const { datasetId } = useWorkspaceDataset();
  const { columns: metadataColumns, loading } = useScoringMetadataColumns(datasetId);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const themes = useMemo(() => {
    if (!metadataColumns?.length) return [];
    return themeColumns(
      metadataColumns.map(column => ({
        name: column.name,
        label: column.label || column.name,
        source_text_column: column.source_text_column || undefined,
        coded_multi: Boolean(column.coded_multi),
        multi_response: Boolean(column.multi_response),
        codeframe: column.codeframe || undefined,
      }))
    );
  }, [metadataColumns]);
  const [stub, setStub] = useState('');
  const selected = stub || themes[0]?.value || '';
  const empty = !datasetId
    ? 'Open a dataset first'
    : loading
      ? 'Fetching columns…'
      : themes.length
        ? ''
        : 'Code themes first, then save the first theme';

  async function save() {
    if (!datasetId || !selected || busy) return;
    setBusy(true);
    setError('');
    try {
      const saved = await flowJson<{ derived_dataset_id?: string }>(
        `/datasets/${datasetId}/open-end/first-theme`,
        { method: 'POST', body: JSON.stringify({ code_column: selected }) }
      );
      if (saved.derived_dataset_id) adoptDerivedDataset({ dataset_id: saved.derived_dataset_id });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the first theme');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" className="contents" onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="text-extras-dialog" aria-describedby="first-theme-copy">
          <div className="text-extras-head">
            <p className="text-extras-eyebrow">Text analysis</p>
            <DialogTitle className="text-extras-title">First theme</DialogTitle>
            <DialogDescription id="first-theme-copy" className="text-extras-copy">
              Keep only the first theme of each answer as its own variable.
            </DialogDescription>
          </div>
          <div className="text-extras-body">
            <label className="text-extras-field">
              <span>Themes</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Themes"
                value={selected}
                disabled={busy || !themes.length}
                onValueChange={setStub}
                options={
                  themes.length ? themes : [{ value: '', label: empty || 'No theme column' }]
                }
              />
            </label>
            {error ? (
              <p className="text-extras-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="text-extras-footer">
            <Button type="button" className="flow-btn" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="flow-btn"
              data-active
              disabled={busy || !selected}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save first theme'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
