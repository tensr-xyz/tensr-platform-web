'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  translateConfirmLabel,
  translateRowCaption,
  type TranslatePreview,
} from '@/lib/open-end-translate';
import './translate-open-end-dialog.css';

/** Themes / code-frame: translate open ends before coding (Paper TEN-148). */
export function TranslateOpenEndDialog({
  datasetId,
  textColumn,
  questionLabel,
  open,
  onOpenChange,
  onApplied,
}: {
  datasetId?: string;
  textColumn: string;
  questionLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: (datasetId: string) => void;
}) {
  const [preview, setPreview] = useState<TranslatePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !datasetId || !textColumn) return;
    let live = true;
    setBusy(true);
    setError('');
    setPreview(null);
    void flowJson<TranslatePreview>(`/datasets/${datasetId}/open-end/translate/preview`, {
      method: 'POST',
      body: JSON.stringify({ text_column: textColumn, preview_limit: 12 }),
    })
      .then(result => {
        if (!live) return;
        setPreview(result);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not preview translations');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, datasetId, textColumn]);

  async function apply() {
    if (!datasetId || !textColumn || busy) return;
    setBusy(true);
    setError('');
    try {
      // Send the preview translations so apply writes what the user already saw
      // (a second model call was copying originals into the English column — QA 10 Dec).
      const rowTranslations = (preview?.rows || [])
        .filter(row => String(row.translation || '').trim())
        .map(row => ({
          row: row.row,
          translation: row.translation,
          language: row.language,
        }));
      const saved = await flowJson<{ dataset_id?: string }>(
        `/datasets/${datasetId}/open-end/translate`,
        {
          method: 'POST',
          body: JSON.stringify({
            text_column: textColumn,
            confirm_verbatims_sent: true,
            row_translations: rowTranslations,
          }),
        }
      );
      const next = String(saved.dataset_id || '');
      onOpenChange(false);
      if (next) onApplied?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not translate those answers');
    } finally {
      setBusy(false);
    }
  }

  const rows = preview?.rows || [];
  const nonEnglish = Number(preview?.summary?.non_english || 0);
  const question = questionLabel?.trim() || textColumn;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="translate-oe-dialog" aria-describedby="translate-oe-copy">
        <p className="translate-oe-eyebrow">Responses → Themes → Translate</p>
        <DialogTitle className="translate-oe-title">Translate open ends</DialogTitle>
        <DialogDescription id="translate-oe-copy" className="translate-oe-question">
          {question}
          {preview?.summary?.answered != null
            ? ` · ${preview.summary.answered} answered · ${nonEnglish} not English`
            : ''}
        </DialogDescription>

        <p className="translate-oe-section">Detected language · English translation</p>
        <div className="translate-oe-rows" aria-busy={busy}>
          {rows.length ? (
            rows.map(row => (
              <div key={row.row} className="translate-oe-row">
                <p className="translate-oe-original">“{row.original}”</p>
                <p className="translate-oe-translation">{row.translation}</p>
                <p className="translate-oe-lang">{translateRowCaption(row)}</p>
              </div>
            ))
          ) : (
            <p className="translate-oe-empty">
              {busy ? '…' : error || 'No answers to translate on this column.'}
            </p>
          )}
        </div>

        <p className="translate-oe-note">
          Saves language and English columns. Coding uses English; the original stays alongside.
        </p>
        {error && rows.length ? <p className="translate-oe-error">{error}</p> : null}

        <div className="translate-oe-foot">
          <Button type="button" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="translate-oe-primary"
            disabled={busy || !rows.length}
            onClick={() => void apply()}
          >
            {translateConfirmLabel(nonEnglish || rows.length)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
