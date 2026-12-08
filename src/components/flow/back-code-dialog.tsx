'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  backCodeConfirmLabel,
  backCodeRowHint,
  pickBackCodePair,
  type BackCodeAnswer,
  type BackCodeOption,
  type BackCodePair,
  type BackCodePreview,
} from '@/lib/back-code';
import './back-code-dialog.css';

const NEW_ANSWER = '__new__';

/** Responses column-menu / code-frame rail: Inputs and Back Coding (Paper TEN-148). */
export function BackCodeDialog({
  datasetId,
  column,
  open,
  onOpenChange,
  onApplied,
}: {
  datasetId?: string;
  column: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied?: (datasetId: string) => void;
}) {
  const [pair, setPair] = useState<BackCodePair | null>(null);
  const [preview, setPreview] = useState<BackCodePreview | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !datasetId) return;
    let live = true;
    setBusy(true);
    setError('');
    setPreview(null);
    setChoices({});
    void flowJson<{ pairs?: BackCodePair[] }>(`/datasets/${datasetId}/open-end/back-code-pairs`)
      .then(async result => {
        if (!live) return;
        const next = pickBackCodePair(result.pairs || [], column);
        setPair(next);
        if (!next) {
          setError('No Other / specify write-in is linked to a closed question on this file.');
          return;
        }
        const previewBody = await flowJson<BackCodePreview>(
          `/datasets/${datasetId}/open-end/back-code/preview`,
          {
            method: 'POST',
            body: JSON.stringify({
              parent_column: next.parent_column,
              text_column: next.text_column,
            }),
          }
        );
        if (!live) return;
        setPreview(previewBody);
        const initial: Record<string, string> = {};
        for (const answer of previewBody.answers || []) {
          const key = String(answer.row);
          const suggested = (answer.suggested || [])[0];
          if (suggested) initial[key] = suggested;
        }
        setChoices(initial);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load Other / specify answers');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, datasetId, column]);

  const options = preview?.parent_options || [];
  const answers = preview?.answers || [];
  const assigned = useMemo(
    () => Object.values(choices).filter(value => value && value !== NEW_ANSWER).length,
    [choices]
  );

  async function apply() {
    if (!datasetId || !pair || busy) return;
    const assignments: Record<string, string[]> = {};
    const newCodes: { code: string; label: string }[] = [];
    for (const answer of answers) {
      const key = String(answer.row);
      const chosen = choices[key];
      if (!chosen) continue;
      if (chosen === NEW_ANSWER) {
        const label = window.prompt('New answer label', answer.text.slice(0, 40)) || '';
        if (!label.trim()) continue;
        const code = `new_${answer.row}`;
        newCodes.push({ code, label: label.trim() });
        assignments[key] = [code];
      } else {
        assignments[key] = [chosen];
      }
    }
    if (!Object.keys(assignments).length) {
      setError('Choose an answer for at least one write-in.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = await flowJson<{ dataset_id?: string }>(
        `/datasets/${datasetId}/open-end/back-code`,
        {
          method: 'POST',
          body: JSON.stringify({
            parent_column: pair.parent_column,
            text_column: pair.text_column,
            assignments,
            new_codes: newCodes,
          }),
        }
      );
      const next = String(saved.dataset_id || '');
      onOpenChange(false);
      if (next) onApplied?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not back-code those answers');
    } finally {
      setBusy(false);
    }
  }

  const selectOptions = [
    { value: '', label: 'Choose an answer…' },
    ...options.map((option: BackCodeOption) => ({
      value: option.code,
      label: option.label,
    })),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="back-code-dialog" aria-describedby="back-code-copy">
        <p className="back-code-eyebrow">Responses → column menu → Back-code Other answers</p>
        <DialogTitle className="back-code-title">Back-code Other / specify</DialogTitle>
        <DialogDescription id="back-code-copy" className="back-code-question">
          Closed question: {preview?.parent_label || pair?.parent_label || column}
          {preview?.n_other_with_text != null
            ? ` · ${preview.n_other_with_text} write-in${preview.n_other_with_text === 1 ? '' : 's'} on Other`
            : ''}
        </DialogDescription>

        <p className="back-code-section">Write-ins on Other</p>
        <div className="back-code-rows" aria-busy={busy}>
          {answers.length ? (
            answers.map((answer: BackCodeAnswer) => {
              const key = String(answer.row);
              return (
                <div key={key} className="back-code-row">
                  <p className="back-code-quote">“{answer.text}”</p>
                  <p className="back-code-hint">{backCodeRowHint(answer, options)}</p>
                  <div className="back-code-assign">
                    <ChoiceSelect
                      className="back-code-select"
                      aria-label={`Answer for ${answer.text}`}
                      value={choices[key] && choices[key] !== NEW_ANSWER ? choices[key] : ''}
                      disabled={busy}
                      options={selectOptions}
                      onValueChange={value => setChoices(current => ({ ...current, [key]: value }))}
                    />
                    <button
                      type="button"
                      className="back-code-new"
                      disabled={busy}
                      onClick={() => setChoices(current => ({ ...current, [key]: NEW_ANSWER }))}
                    >
                      + New answer
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="back-code-empty">
              {busy ? '…' : error || 'No Other write-ins to back-code on this question.'}
            </p>
          )}
        </div>

        <p className="back-code-note">
          Saves a new version. People without a write-in stay on Other.
        </p>
        {error && answers.length ? <p className="back-code-error">{error}</p> : null}

        <div className="back-code-foot">
          <Button type="button" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="back-code-primary"
            disabled={busy || assigned === 0}
            onClick={() => void apply()}
          >
            {backCodeConfirmLabel(assigned)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
