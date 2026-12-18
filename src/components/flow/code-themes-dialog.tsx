'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import { codingProposeBody } from '@/lib/coding-verbatims';
import './code-themes-dialog.css';

type FrameCode = {
  id: string;
  label: string;
  keywords?: string[];
  definition?: string;
  examples?: unknown[];
};

/**
 * Themes → Code themes (Paper TEN-148 · Split positive and negative).
 * Fits the existing Themes toolbar — not a new page.
 */
export function CodeThemesDialog({
  open,
  onOpenChange,
  datasetId,
  textColumns,
  initialColumn = '',
  onApplied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId?: string;
  textColumns: { name: string; label: string }[];
  initialColumn?: string;
  onApplied?: (datasetId: string, codeColumn: string) => void;
}) {
  const [textColumn, setTextColumn] = useState(initialColumn);
  const [splitSentiment, setSplitSentiment] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    // Only pick a column that is in the open-end list (never a closed stub name).
    const names = new Set(textColumns.map(column => column.name));
    const preferred = String(initialColumn || '').trim();
    const next = (preferred && names.has(preferred) ? preferred : '') || textColumns[0]?.name || '';
    setTextColumn(next);
    setSplitSentiment(true);
    setError('');
    setBusy(false);
  }, [open, initialColumn, textColumns]);

  async function run() {
    if (!datasetId || !textColumn || busy) return;
    setBusy(true);
    setError('');
    try {
      const proposed = await flowJson<{ codes?: FrameCode[] }>(
        `/datasets/${datasetId}/open-end/propose`,
        {
          method: 'POST',
          body: JSON.stringify(
            codingProposeBody({
              textColumn,
              useModel: true,
              confirm: true,
              splitSentiment,
            })
          ),
        }
      );
      const codes = Array.isArray(proposed.codes) ? proposed.codes : [];
      if (!codes.length) {
        setError('No themes were read from those answers.');
        return;
      }
      let jobId: string | null = null;
      for (;;) {
        const applied: Record<string, unknown> = await flowJson(
          `/datasets/${datasetId}/open-end/apply`,
          {
            method: 'POST',
            body: JSON.stringify({
              text_column: textColumn,
              codes,
              use_model: true,
              job_id: jobId,
            }),
          }
        );
        if (applied.done) {
          const nextId = String(applied.derived_dataset_id || '');
          const codeColumn = String(applied.code_column || `${textColumn}_themes`);
          if (!nextId) throw new Error('The themes were saved but no new version came back.');
          onApplied?.(nextId, codeColumn);
          onOpenChange(false);
          return;
        }
        if (!applied.job_id) throw new Error('Coding stopped before it finished.');
        jobId = String(applied.job_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coding failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="code-themes-dialog" aria-describedby={undefined}>
        <DialogHeader>
          <p className="code-themes-eyebrow">Responses → Themes → Code themes</p>
          <DialogTitle>Split positive and negative</DialogTitle>
          <DialogDescription>
            On by default. Praise and complaints about the same topic stay in separate themes.
          </DialogDescription>
        </DialogHeader>
        <ChoiceSelect
          className="flow-input"
          aria-label="Open-end column"
          value={textColumn}
          onValueChange={setTextColumn}
          options={[
            { value: '', label: 'Open-end column' },
            ...textColumns.map(column => ({
              value: column.name,
              label: column.label || column.name,
            })),
          ]}
        />
        <label className="code-themes-split">
          <Checkbox
            checked={splitSentiment}
            onCheckedChange={value => setSplitSentiment(value === true)}
            aria-label="Split positive and negative"
          />
          <span>
            <strong>Split positive and negative</strong>
            <span className="flow-muted">
              Off merges polarity. Or select two themes in the code-frame rail → Merge.
            </span>
          </span>
        </label>
        {error ? <p className="flow-error">{error}</p> : null}
        <div className="code-themes-actions">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!datasetId || !textColumn || busy}
            onClick={() => void run()}
          >
            {busy ? 'Coding…' : 'Code themes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
