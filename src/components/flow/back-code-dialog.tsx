'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  backCodeAssignmentKeys,
  backCodeConfirmLabel,
  backCodeNewAnswerCode,
  backCodeRowHint,
  columnChoiceOptions,
  guessWriteInColumn,
  pickBackCodePair,
  type BackCodeAnswer,
  type BackCodeColumnChoice,
  type BackCodeOption,
  type BackCodePair,
  type BackCodePreview,
} from '@/lib/back-code';
import './back-code-dialog.css';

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
  const [columns, setColumns] = useState<BackCodeColumnChoice[]>([]);
  const [manualParent, setManualParent] = useState('');
  const [manualText, setManualText] = useState('');
  const [needsManual, setNeedsManual] = useState(false);
  const [preview, setPreview] = useState<BackCodePreview | null>(null);
  const [extraOptions, setExtraOptions] = useState<BackCodeOption[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadPreview(next: BackCodePair) {
    if (!datasetId) return;
    setBusy(true);
    setError('');
    setPair(next);
    try {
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
      setPreview(previewBody);
      setExtraOptions([]);
      const initial: Record<string, string> = {};
      for (const answer of previewBody.answers || []) {
        const key = String(answer.row);
        const suggested = (answer.suggested || [])[0];
        if (suggested) initial[key] = suggested;
      }
      setChoices(initial);
      setNeedsManual(false);
    } catch (err) {
      setPreview(null);
      setChoices({});
      setError(err instanceof Error ? err.message : 'Could not load Other / specify answers');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!open || !datasetId) return;
    let live = true;
    setBusy(true);
    setError('');
    setPreview(null);
    setChoices({});
    setExtraOptions([]);
    setNeedsManual(false);
    setPair(null);
    void flowJson<{ pairs?: BackCodePair[]; columns?: BackCodeColumnChoice[] }>(
      `/datasets/${datasetId}/open-end/back-code-pairs`
    )
      .then(async result => {
        if (!live) return;
        const available = result.columns || [];
        setColumns(available);
        const next = pickBackCodePair(result.pairs || [], column);
        if (next) {
          await loadPreview(next);
          return;
        }
        // Auto-link found nothing: let the user pick the write-in (and parent if needed).
        const names = new Set(available.map(col => col.column));
        const parentGuess = names.has(column) ? column : '';
        const textGuess = guessWriteInColumn(available, parentGuess || column);
        setManualParent(parentGuess || column);
        setManualText(textGuess);
        setNeedsManual(true);
        setBusy(false);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load Other / specify answers');
        setBusy(false);
      });
    return () => {
      live = false;
    };
    // loadPreview closes over datasetId; re-run when the dialog opens on a column.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, datasetId, column]);

  const options = useMemo(
    () => [...(preview?.parent_options || []), ...extraOptions],
    [preview?.parent_options, extraOptions]
  );
  const answers = preview?.answers || [];
  const assigned = useMemo(
    () => Object.values(choices).filter(value => Boolean(value)).length,
    [choices]
  );

  function addNewAnswer(answer: BackCodeAnswer) {
    const label = String(answer.text || '')
      .trim()
      .slice(0, 60);
    if (!label) {
      setError('Write-in text is empty — type a new answer label first.');
      return;
    }
    const code = backCodeNewAnswerCode(label, options);
    setExtraOptions(current =>
      current.some(opt => opt.code === code) ? current : [...current, { code, label }]
    );
    setChoices(current => ({ ...current, [String(answer.row)]: code }));
    setError('');
  }

  async function apply() {
    if (!datasetId || !pair || busy) return;
    const assignments: Record<string, string[]> = {};
    const newCodes: { code: string; label: string }[] = [];
    const known = new Set((preview?.parent_options || []).map(opt => opt.code));
    for (const answer of answers) {
      const cardKey = String(answer.row);
      const chosen = choices[cardKey];
      if (!chosen) continue;
      const option = options.find(opt => opt.code === chosen);
      if (option && !known.has(chosen)) {
        newCodes.push({ code: option.code, label: option.label });
        known.add(chosen);
      }
      for (const key of backCodeAssignmentKeys(answer)) {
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
  const parentChoices = [
    { value: '', label: 'Choose closed question…' },
    ...columnChoiceOptions(columns),
  ];
  const textChoices = [
    { value: '', label: 'Choose write-in column…' },
    ...columnChoiceOptions(columns, manualParent),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="back-code-dialog" aria-describedby="back-code-copy">
        <p className="back-code-eyebrow">Responses → column menu → Back-code Other answers</p>
        <DialogTitle className="back-code-title">Back-code Other / specify</DialogTitle>
        <DialogDescription id="back-code-copy" className="back-code-question">
          Closed question: {preview?.parent_label || pair?.parent_label || manualParent || column}
          {preview?.n_other_with_text != null
            ? ` · ${preview.n_other_with_text} write-in${preview.n_other_with_text === 1 ? '' : 's'} on Other`
            : ''}
        </DialogDescription>

        {needsManual ? (
          <div className="back-code-manual" data-testid="back-code-manual-pick">
            <p className="back-code-section">Link a write-in column</p>
            <p className="back-code-hint">
              No Other / specify write-in was linked automatically. Pick the closed question and its
              write-in column.
            </p>
            <label className="back-code-manual-field">
              <span>Closed question</span>
              <ChoiceSelect
                className="back-code-select"
                aria-label="Closed question"
                value={manualParent}
                disabled={busy}
                options={parentChoices}
                onValueChange={value => {
                  setManualParent(value);
                  if (!manualText) setManualText(guessWriteInColumn(columns, value));
                }}
              />
            </label>
            <label className="back-code-manual-field">
              <span>Write-in column</span>
              <ChoiceSelect
                className="back-code-select"
                aria-label="Write-in column"
                value={manualText}
                disabled={busy}
                options={textChoices}
                onValueChange={setManualText}
              />
            </label>
            <Button
              type="button"
              className="back-code-primary"
              disabled={busy || !manualParent || !manualText || manualParent === manualText}
              onClick={() =>
                void loadPreview({
                  parent_column: manualParent,
                  text_column: manualText,
                  parent_label: columns.find(col => col.column === manualParent)?.label,
                  text_label: columns.find(col => col.column === manualText)?.label,
                })
              }
            >
              Load write-ins
            </Button>
          </div>
        ) : null}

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
                      value={choices[key] || ''}
                      disabled={busy}
                      options={selectOptions}
                      noun="answer"
                      onValueChange={value => setChoices(current => ({ ...current, [key]: value }))}
                    />
                    <Button
                      type="button"
                      className="back-code-new"
                      disabled={busy}
                      onClick={() => addNewAnswer(answer)}
                    >
                      + New answer
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="back-code-empty">
              {busy
                ? '…'
                : needsManual
                  ? 'Pick the write-in column above, then load write-ins.'
                  : error || 'No Other write-ins to back-code on this question.'}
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
