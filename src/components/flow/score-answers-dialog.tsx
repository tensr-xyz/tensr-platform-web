'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
import {
  CLASSIFIER_OPTIONS,
  classifierRequest,
  scoreAnswersBlocker,
  scoreAnswersButtonLabel,
  shareSummary,
  type ClassifierKind,
  type ClassifierShare,
} from '@/lib/text-classifier';

type ScoreProgress = {
  done?: boolean;
  job_id?: string;
  processed?: number;
  total?: number;
  review_count?: number;
  base?: number;
  shares?: ClassifierShare[];
  derived_dataset_id?: string;
  classifier?: string;
  status?: string;
};

/** Paper TEN-169 · Responses → Themes → Score answers. Sentiment, emotion, intent or your own labels. */
export function ScoreAnswersDialog({
  datasetId,
  textColumns,
  weightColumns,
  contextColumns,
  initialColumn,
  initialWeight = '',
  initialKind = 'sentiment',
  open,
  onOpenChange,
  onScored,
}: {
  datasetId?: string;
  textColumns: { value: string; label: string }[];
  weightColumns: { value: string; label: string }[];
  contextColumns?: { value: string; label: string }[];
  initialColumn?: string;
  initialWeight?: string;
  initialKind?: ClassifierKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The scored file's id, when the person chooses to use it. Scoring itself changes nothing in view. */
  onScored?: (datasetId: string) => void;
}) {
  const [column, setColumn] = useState(initialColumn || textColumns[0]?.value || '');
  const [kind, setKind] = useState<ClassifierKind>(initialKind);
  const [name, setName] = useState('');
  const [labelsText, setLabelsText] = useState('');
  const [weight, setWeight] = useState('');
  const [context, setContext] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<ScoreProgress | null>(null);

  useEffect(() => {
    if (!open) return;
    setWeight(initialWeight);
  }, [open, initialWeight]);

  const blocker = scoreAnswersBlocker({ textColumn: column, kind, labelsText, confirmed });

  async function run() {
    if (!datasetId || busy || blocker) return;
    setBusy(true);
    setError('');
    setProgress(null);
    try {
      let jobId: string | null = null;
      // Batches run until every answer has a label, so one press gives one result.
      for (let batch = 0; batch < 1000; batch += 1) {
        const next: ScoreProgress = await flowJson<ScoreProgress>(
          `/datasets/${datasetId}/open-end/sentiment`,
          {
            method: 'POST',
            body: JSON.stringify(
              classifierRequest({
                textColumn: column,
                kind,
                labelsText,
                name,
                weightColumn: weight,
                contextColumn: context,
                jobId,
              })
            ),
          }
        );
        setProgress(next);
        if (next.done) return;
        jobId = next.job_id || null;
        if (!jobId) break;
      }
      setError('Scoring did not finish. Nothing was saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scoring did not finish. Nothing was saved.');
    } finally {
      setBusy(false);
    }
  }

  const finished = Boolean(progress?.done);
  const total = progress?.total ?? null;
  const reviewCount = progress?.review_count || 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="score-answers-dialog" aria-describedby="score-answers-copy">
        <div className="score-answers-head">
          <p className="score-answers-eyebrow">
            {textColumns.find(item => item.value === column)?.label || 'Answers'}
          </p>
          <DialogTitle className="score-answers-title">Score answers</DialogTitle>
          <DialogDescription id="score-answers-copy" className="score-answers-copy">
            Gives every answer one label from a fixed set and saves it as a new version of the file.
            Nothing is overwritten.
          </DialogDescription>
        </div>

        {finished ? (
          <div className="score-answers-body" role="status">
            <p className="score-answers-eyebrow">
              {progress?.classifier || 'Scored'} · {(progress?.base ?? 0).toLocaleString('en-US')}{' '}
              answered
            </p>
            <p className="score-answers-result">{shareSummary(progress?.shares)}</p>
            {reviewCount > 0 ? (
              <p className="score-answers-note">
                {reviewCount} answer{reviewCount === 1 ? '' : 's'} the model was not sure about
                {reviewCount === 1 ? ' is' : ' are'} marked Needs review. They are not counted as a
                label.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="score-answers-body">
            <label className="score-answers-field">
              <span>Answers to score</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Answers to score"
                value={column}
                disabled={busy}
                onValueChange={setColumn}
                options={textColumns}
              />
            </label>
            <div className="score-answers-field">
              <span>What to measure</span>
              <div className="score-answers-tiles" role="radiogroup" aria-label="What to measure">
                {CLASSIFIER_OPTIONS.map(option => (
                  <Button
                    key={option.kind}
                    type="button"
                    role="radio"
                    aria-checked={kind === option.kind}
                    className="score-answers-tile"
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
            {kind === 'custom' ? (
              <>
                <label className="score-answers-field">
                  <span>Name</span>
                  <Input
                    aria-label="Name"
                    value={name}
                    disabled={busy}
                    placeholder="Reason for switching"
                    onChange={event => setName(event.target.value)}
                  />
                </label>
                <label className="score-answers-field">
                  <span>Labels · one per line</span>
                  <Textarea
                    className="flow-input score-answers-labels"
                    aria-label="Labels"
                    value={labelsText}
                    disabled={busy}
                    placeholder={'Price or bills\nService or support'}
                    onChange={event => setLabelsText(event.target.value)}
                  />
                  <small>
                    Add a short definition after a dash to help the model, e.g. Price or bills –
                    mentions cost.
                  </small>
                </label>
              </>
            ) : null}
            <label className="score-answers-field">
              <span>Classify using another variable</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Classify using another variable"
                value={context}
                disabled={busy}
                onValueChange={setContext}
                options={[{ value: '', label: 'None' }, ...(contextColumns || weightColumns)]}
              />
              <small>The model sees that variable&apos;s value with each answer.</small>
            </label>
            <label className="score-answers-field">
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
            <label className="score-answers-consent">
              <Checkbox
                checked={confirmed}
                disabled={busy}
                onCheckedChange={checked => setConfirmed(checked === true)}
              />
              Answers are sent to the model. Blank and “n/a” answers are left out.
            </label>
            {busy && progress?.status === 'saving' ? (
              <p className="score-answers-note" aria-live="polite">
                Saving the scored variable…
              </p>
            ) : busy && progress?.total ? (
              <p className="score-answers-note" aria-live="polite">
                Scored {(progress.processed || 0).toLocaleString('en-US')} of{' '}
                {progress.total.toLocaleString('en-US')}…
              </p>
            ) : null}
            {error ? (
              <p className="flow-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        )}

        <div className="score-answers-foot">
          <span className="score-answers-note">
            {finished ? '' : 'Answers it is unsure about go to Review, not guessed.'}
          </span>
          <Button
            type="button"
            className="score-answers-secondary"
            onClick={() => onOpenChange(false)}
          >
            {finished ? 'Close' : 'Cancel'}
          </Button>
          {finished && progress?.derived_dataset_id ? (
            <Button
              type="button"
              className="score-answers-primary"
              onClick={() => {
                onScored?.(String(progress.derived_dataset_id));
                onOpenChange(false);
              }}
            >
              Use scored file
            </Button>
          ) : null}
          {finished ? null : (
            <Button
              type="button"
              className="score-answers-primary"
              disabled={busy || Boolean(blocker)}
              title={blocker || undefined}
              onClick={() => void run()}
            >
              {busy ? 'Scoring…' : scoreAnswersButtonLabel(total)}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
