'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ChoiceSelect } from '@/components/ui/select';
import { TextAdvancedResult } from '@/components/flow/text-advanced-result';
import { flowJson } from '@/lib/flow-api';
import {
  TEXT_ADVANCED_OPTIONS,
  textAdvancedBlocker,
  textAdvancedRequest,
  type TextAdvancedKind,
} from '@/lib/text-advanced';
import './text-extras-dialog.css';

/** Paper TEN-169 · Responses → Themes → Advanced text tools / Search analyses → Text analysis · Advanced. */
export function TextAdvancedDialog({
  datasetId,
  textColumns,
  weightColumns,
  outcomeColumns,
  initialColumn,
  initialWeight = '',
  initialKind = 'co_occurrence',
  open,
  onOpenChange,
  onSaved,
}: {
  datasetId?: string;
  textColumns: { value: string; label: string }[];
  weightColumns: { value: string; label: string }[];
  outcomeColumns?: { value: string; label: string }[];
  initialColumn?: string;
  initialWeight?: string;
  initialKind?: TextAdvancedKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (datasetId: string) => void;
}) {
  const [kind, setKind] = useState<TextAdvancedKind>(initialKind);
  const [column, setColumn] = useState(initialColumn || textColumns[0]?.value || '');
  const [seed, setSeed] = useState('');
  const [outcome, setOutcome] = useState('');
  const [extraStops, setExtraStops] = useState('');
  const [stemming, setStemming] = useState(true);
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (open) {
      setKind(initialKind);
      setColumn(initialColumn || textColumns[0]?.value || '');
      setWeight(initialWeight);
      setResult(null);
      setError('');
    }
  }, [open, initialKind, initialColumn, initialWeight, textColumns]);

  const blocker = textAdvancedBlocker({ kind, textColumn: column, outcomeColumn: outcome });
  const outcomes = outcomeColumns || weightColumns;

  async function run() {
    if (!datasetId || busy || blocker) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { path, body } = textAdvancedRequest({
        kind,
        textColumn: column,
        seed,
        outcomeColumn: outcome,
        stemming,
        extraStopWords: extraStops,
        weightColumn: weight,
      });
      const next = await flowJson<Record<string, unknown>>(
        `/datasets/${datasetId}/open-end/${path}`,
        { method: 'POST', body: JSON.stringify(body) }
      );
      setResult(next);
      const derived = String(next.derived_dataset_id || '');
      if (derived) onSaved?.(derived);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That advanced text tool did not finish.');
    } finally {
      setBusy(false);
    }
  }

  const finished = Boolean(result);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="text-extras-dialog" aria-describedby="text-advanced-copy">
        <div className="text-extras-head">
          <p className="text-extras-eyebrow">Text analysis · Advanced</p>
          <DialogTitle className="text-extras-title">Advanced text</DialogTitle>
          <DialogDescription id="text-advanced-copy" className="text-extras-copy">
            Word map, predictive tree, text PCA, term–document matrix, tidied text, and text setup.
            Saves as a new version when needed.
          </DialogDescription>
        </div>

        {finished ? (
          <div className="text-extras-body" role="status">
            <TextAdvancedResult kind={kind} result={result || {}} />
            {result?.label ? (
              <p className="text-extras-note">Saved as {String(result.label)}.</p>
            ) : null}
          </div>
        ) : (
          <div className="text-extras-body">
            <div className="text-extras-field">
              <span>What to run</span>
              <div className="text-extras-tiles" role="radiogroup" aria-label="What to run">
                {TEXT_ADVANCED_OPTIONS.map(option => (
                  <Button
                    key={option.kind}
                    type="button"
                    role="radio"
                    aria-checked={kind === option.kind}
                    className="text-extras-tile"
                    data-on={kind === option.kind ? 'true' : undefined}
                    disabled={busy}
                    onClick={() => setKind(option.kind)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                  </Button>
                ))}
              </div>
            </div>
            <label className="text-extras-field">
              <span>Answers</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Answers"
                value={column}
                disabled={busy}
                onValueChange={setColumn}
                options={textColumns}
              />
            </label>
            {kind === 'word_tree' ? (
              <>
                <label className="text-extras-field">
                  <span>Predict (outcome)</span>
                  <ChoiceSelect
                    className="flow-input"
                    aria-label="Predict outcome"
                    value={outcome}
                    disabled={busy}
                    onValueChange={setOutcome}
                    options={[{ value: '', label: 'Choose the outcome' }, ...outcomes]}
                  />
                </label>
                {!outcome ? (
                  <label className="text-extras-field">
                    <span>Seed word (optional)</span>
                    <Input
                      className="flow-input"
                      aria-label="Seed word"
                      value={seed}
                      disabled={busy}
                      placeholder="e.g. price"
                      onChange={event => setSeed(event.target.value)}
                    />
                  </label>
                ) : null}
              </>
            ) : null}
            <label className="text-extras-field">
              <span>Stemming</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Stemming"
                value={stemming ? 'on' : 'off'}
                disabled={busy}
                onValueChange={value => setStemming(value === 'on')}
                options={[
                  { value: 'on', label: 'On' },
                  { value: 'off', label: 'Off' },
                ]}
              />
            </label>
            <label className="text-extras-field">
              <span>Extra stop words · one per line</span>
              <Textarea
                className="flow-input text-extras-labels"
                aria-label="Extra stop words"
                value={extraStops}
                disabled={busy}
                placeholder={'coffee\nbrand'}
                onChange={event => setExtraStops(event.target.value)}
              />
            </label>
            <p className="text-extras-note">
              Stemming, spelling corrections and stop words apply to every advanced tool.
            </p>
            <label className="text-extras-field">
              <span>Weight shares by</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Weight shares by"
                value={weight}
                disabled={busy}
                onValueChange={setWeight}
                options={[{ value: '', label: 'Unweighted' }, ...weightColumns]}
              />
            </label>
          </div>
        )}

        {error ? (
          <p className="text-extras-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="text-extras-footer">
          <Button
            type="button"
            className="flow-btn"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {finished ? 'Close' : 'Cancel'}
          </Button>
          {!finished ? (
            <Button
              type="button"
              className="flow-btn"
              data-active
              disabled={busy || Boolean(blocker)}
              title={blocker || undefined}
              onClick={() => void run()}
            >
              {busy ? 'Running…' : 'Run'}
            </Button>
          ) : result?.derived_dataset_id ? (
            <Button
              type="button"
              className="flow-btn"
              data-active
              onClick={() => {
                onSaved?.(String(result.derived_dataset_id));
                onOpenChange(false);
              }}
            >
              Use coded file
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
