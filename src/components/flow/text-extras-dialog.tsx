'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  TEXT_EXTRAS_OPTIONS,
  textExtrasBlocker,
  textExtrasRequest,
  textExtrasSummary,
  type TextExtrasKind,
} from '@/lib/text-extras';
import './text-extras-dialog.css';

/** Paper TEN-169 · Responses → Themes → Text tools (list, entities, topics, waves). */
export function TextExtrasDialog({
  datasetId,
  textColumns,
  themeColumns,
  waveColumns,
  weightColumns,
  initialColumn,
  open,
  onOpenChange,
  onSaved,
}: {
  datasetId?: string;
  textColumns: { value: string; label: string }[];
  themeColumns: { value: string; label: string }[];
  waveColumns: { value: string; label: string }[];
  weightColumns: { value: string; label: string }[];
  initialColumn?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (datasetId: string) => void;
}) {
  const [kind, setKind] = useState<TextExtrasKind>('list_items');
  const [column, setColumn] = useState(initialColumn || textColumns[0]?.value || '');
  const [stub, setStub] = useState(themeColumns[0]?.value || '');
  const [wave, setWave] = useState(waveColumns[0]?.value || '');
  const [sentimentCol, setSentimentCol] = useState(themeColumns[0]?.value || '');
  const [itemsText, setItemsText] = useState('');
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const blocker = textExtrasBlocker({
    kind,
    textColumn: column,
    itemsText,
    stubColumn: stub,
    waveColumn: wave,
    sentimentColumn: sentimentCol,
  });

  async function run() {
    if (!datasetId || busy || blocker) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { path, body } = textExtrasRequest({
        kind,
        textColumn: column,
        itemsText,
        stubColumn: stub,
        waveColumn: wave,
        weightColumn: weight,
        sentimentColumn: sentimentCol,
      });
      const next = await flowJson<Record<string, unknown>>(
        `/datasets/${datasetId}/open-end/${path}`,
        { method: 'POST', body: JSON.stringify(body) }
      );
      setResult(next);
      const derived = String(next.derived_dataset_id || '');
      if (derived) onSaved?.(derived);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That text tool did not finish.');
    } finally {
      setBusy(false);
    }
  }

  const finished = Boolean(result);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="text-extras-dialog" aria-describedby="text-extras-copy">
        <div className="text-extras-head">
          <p className="text-extras-eyebrow">Text analysis</p>
          <DialogTitle className="text-extras-title">Text tools</DialogTitle>
          <DialogDescription id="text-extras-copy" className="text-extras-copy">
            Code brands into a multi-response set, extract entities or keywords, score sentiment by
            entity, open a topic view, or track themes and sentiment across waves.
          </DialogDescription>
        </div>

        {finished ? (
          <div className="text-extras-body" role="status">
            <p className="text-extras-eyebrow">
              {TEXT_EXTRAS_OPTIONS.find(item => item.kind === kind)?.label || 'Result'}
            </p>
            <p className="text-extras-result">{textExtrasSummary(kind, result || {})}</p>
            {result?.set_label ? (
              <p className="text-extras-note">Saved as {String(result.set_label)}.</p>
            ) : null}
          </div>
        ) : (
          <div className="text-extras-body">
            <div className="text-extras-field">
              <span>What to run</span>
              <div className="text-extras-tiles" role="radiogroup" aria-label="What to run">
                {TEXT_EXTRAS_OPTIONS.map(option => (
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
            {kind === 'wave_trends' ? (
              <>
                <label className="text-extras-field">
                  <span>Theme or sentiment</span>
                  <ChoiceSelect
                    className="flow-input"
                    aria-label="Theme or sentiment"
                    value={stub}
                    disabled={busy}
                    onValueChange={setStub}
                    options={themeColumns}
                  />
                </label>
                <label className="text-extras-field">
                  <span>Wave</span>
                  <ChoiceSelect
                    className="flow-input"
                    aria-label="Wave"
                    value={wave}
                    disabled={busy}
                    onValueChange={setWave}
                    options={waveColumns}
                  />
                </label>
              </>
            ) : (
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
            )}
            {kind === 'list_items' || kind === 'entities' || kind === 'sentiment_by_entity' ? (
              <label className="text-extras-field">
                <span>
                  {kind === 'list_items'
                    ? 'Items · one per line'
                    : kind === 'sentiment_by_entity'
                      ? 'Entities · one per line'
                      : 'Known brands (optional) · one per line'}
                </span>
                <Textarea
                  className="flow-input text-extras-labels"
                  aria-label="Items"
                  value={itemsText}
                  disabled={busy}
                  placeholder={'Brand A\nBrand B\nBrand C'}
                  onChange={event => setItemsText(event.target.value)}
                />
              </label>
            ) : null}
            {kind === 'sentiment_by_entity' ? (
              <label className="text-extras-field">
                <span>Sentiment variable (optional)</span>
                <ChoiceSelect
                  className="flow-input"
                  aria-label="Sentiment variable"
                  value={sentimentCol}
                  disabled={busy}
                  onValueChange={setSentimentCol}
                  options={[{ value: '', label: 'Score from the answers' }, ...themeColumns]}
                />
              </label>
            ) : null}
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
