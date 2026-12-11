'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import './merge-code-dialog.css';

export type MergeCodeTarget = {
  id: string;
  label: string;
  counts_label?: string;
  interview_count?: number;
  survey_count?: number;
};

export type MergeCodePreview = {
  source?: {
    label?: string;
    eyebrow?: string;
    person_count?: number;
    passage_count?: number;
  };
  targets?: MergeCodeTarget[];
  into?: string | null;
  effect?: {
    headline?: string;
    summary?: string;
    survey_line?: string;
    passages_to_reassign?: number;
    into_person_count_before?: number;
    into_person_count_after?: number;
  } | null;
  search_placeholder?: string;
  next_frame_version?: number;
  back_code_survey?: boolean;
};

/** K2 · Merge code dialog (TEN-303 C98). Themes / code-frame → Merge. */
export function MergeCodeDialog({
  open,
  onOpenChange,
  projectId,
  sourceCode,
  preferredInto,
  datasetId,
  codeColumn,
  onMerged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  sourceCode: string;
  preferredInto?: string;
  datasetId?: string;
  codeColumn?: string;
  onMerged?: (result: { into: string; frame_version?: number }) => void;
}) {
  const [preview, setPreview] = useState<MergeCodePreview | null>(null);
  const [into, setInto] = useState('');
  const [query, setQuery] = useState('');
  const [backCode, setBackCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !projectId || !sourceCode) return;
    let live = true;
    setBusy(true);
    setError('');
    setQuery('');
    setBackCode(false);
    setInto(preferredInto || '');
    void flowJson<MergeCodePreview>(`/api/projects/${projectId}/codes/merge/preview`, {
      method: 'POST',
      body: JSON.stringify({
        source_code: sourceCode,
        into_code: preferredInto || undefined,
        dataset_id: datasetId,
        code_column: codeColumn,
        back_code_survey: false,
      }),
    })
      .then(body => {
        if (!live) return;
        setPreview(body);
        if (preferredInto) setInto(preferredInto);
        else if (body.targets?.[0]?.label) setInto(String(body.targets[0].label));
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not preview merge');
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, projectId, sourceCode, preferredInto, datasetId, codeColumn]);

  async function refresh(nextInto: string, nextQuery: string, nextBack: boolean) {
    if (!projectId || !sourceCode) return;
    setBusy(true);
    setError('');
    try {
      const body = await flowJson<MergeCodePreview>(
        `/api/projects/${projectId}/codes/merge/preview`,
        {
          method: 'POST',
          body: JSON.stringify({
            source_code: sourceCode,
            into_code: nextInto || undefined,
            query: nextQuery || undefined,
            dataset_id: datasetId,
            code_column: codeColumn,
            back_code_survey: nextBack,
          }),
        }
      );
      setPreview(body);
      setInto(nextInto);
      setQuery(nextQuery);
      setBackCode(nextBack);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview merge');
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!projectId || !sourceCode || !into || busy) return;
    setBusy(true);
    setError('');
    try {
      const body = await flowJson<{ into?: string; frame_version?: number }>(
        `/api/projects/${projectId}/codes/merge`,
        {
          method: 'POST',
          body: JSON.stringify({
            source_code: sourceCode,
            into_code: into,
            back_code_survey: backCode,
            dataset_id: datasetId,
            code_column: codeColumn,
          }),
        }
      );
      onOpenChange(false);
      onMerged?.({ into: String(body.into || into), frame_version: body.frame_version });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not merge codes');
    } finally {
      setBusy(false);
    }
  }

  const sourceLabel = preview?.source?.label || sourceCode;
  const targets = preview?.targets || [];
  const effect = preview?.effect;
  const version = preview?.next_frame_version;
  const confirm = version ? `Merge · makes frame v${version}` : 'Merge';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="merge-code-dialog" aria-describedby="merge-code-effect">
        <div className="merge-code-head">
          <p className="merge-code-eyebrow">{preview?.source?.eyebrow || 'Suggested code'}</p>
          <DialogTitle className="merge-code-title">Merge “{sourceLabel}” into…</DialogTitle>
        </div>

        <div className="merge-code-body">
          <Input
            className="merge-code-search"
            aria-label="Search codes"
            placeholder={preview?.search_placeholder || 'Search codes'}
            value={query}
            disabled={busy}
            onChange={event => {
              const next = event.target.value;
              setQuery(next);
              void refresh(into, next, backCode);
            }}
          />

          <div className="merge-code-targets" role="listbox" aria-label="Merge into">
            {targets.map(target => {
              const selected = target.label === into || target.id === into;
              return (
                <Button
                  key={target.id || target.label}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="merge-code-target"
                  data-selected={selected ? 'true' : undefined}
                  disabled={busy}
                  onClick={() => void refresh(target.label, query, backCode)}
                >
                  <span className="merge-code-target-label">{target.label}</span>
                  <span className="merge-code-target-counts">
                    {target.counts_label ||
                      `${target.survey_count ?? 0} survey · ${target.interview_count ?? 0} interviews`}
                  </span>
                </Button>
              );
            })}
            {!targets.length && !busy ? (
              <p className="merge-code-eyebrow">No other codes in this frame.</p>
            ) : null}
          </div>

          <div className="merge-code-effect" id="merge-code-effect">
            <strong>{effect?.headline || 'What changes'}</strong>
            <DialogDescription className="sr-only">
              Merge {sourceLabel} into another code. Passages and person counts are kept.
            </DialogDescription>
            <p>
              {effect?.summary ||
                (into
                  ? `Passages coded “${sourceLabel}” move to “${into}”. Person counts update.`
                  : 'Pick a code to merge into.')}
            </p>
            <p>
              {backCode
                ? 'Survey open ends will be back-coded to match.'
                : effect?.survey_line || "Survey open ends aren't touched unless you back-code."}
            </p>
          </div>

          <div className="merge-code-toggle">
            <span>Also back-code survey open ends</span>
            <Button
              type="button"
              className="merge-code-toggle-state"
              aria-label="Also back-code survey open ends"
              aria-pressed={backCode}
              disabled={!datasetId || !codeColumn}
              onClick={() => setBackCode(current => !current)}
            >
              {backCode ? 'On' : 'Off'}
            </Button>
          </div>

          {error ? <p className="merge-code-error">{error}</p> : null}
        </div>

        <div className="merge-code-foot">
          <Button
            type="button"
            className="merge-code-secondary"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="merge-code-primary"
            disabled={busy || !into}
            onClick={() => void apply()}
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
