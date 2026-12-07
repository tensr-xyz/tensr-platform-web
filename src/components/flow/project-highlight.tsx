'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { projectQueryKeys } from '@/lib/project-query-cache';
import { useProjectDetail, type ProjectDetailPayload } from '@/hooks/api/use-project-data';
import {
  NO_PROJECT_HIGHLIGHT,
  normalizeProjectHighlight,
  sameProjectHighlight,
  updateProjectHighlight,
  type ProjectHighlight,
} from '@/lib/project-highlight';

const AUTOMATIC = '';

/** TEN-206 · Details side column: the one answer every chart and deck highlights. */
export function ProjectHighlightPanel({
  projectId,
  answers = [],
  readOnly,
}: {
  projectId: string;
  /** Labels from the file (value labels + set members). Empty = automatic only. */
  answers?: string[];
  /** Askers and viewers see the setting but cannot change it. */
  readOnly?: boolean;
}) {
  const queryClient = useQueryClient();
  const detailQuery = useProjectDetail(projectId);
  const [saved, setSaved] = useState<ProjectHighlight>(NO_PROJECT_HIGHLIGHT);
  const [answer, setAnswer] = useState('');
  const [comparator, setComparator] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!detailQuery.data) return;
    const next = normalizeProjectHighlight(detailQuery.data.project?.highlight);
    setSaved(next);
    setAnswer(next.answer);
    setComparator(next.comparator);
  }, [detailQuery.data]);

  // Fields stay locked until the saved value is in, so typing is never overwritten.
  const loading = !detailQuery.data && !detailQuery.isError;
  const locked = Boolean(readOnly) || busy || loading;
  const draft = normalizeProjectHighlight({ answer, comparator });
  const changed = !sameProjectHighlight(draft, saved);

  const answerOptions = useMemo(() => {
    const listed = answers
      .map(label => String(label || '').trim())
      .filter(Boolean)
      .filter((label, index, all) => all.findIndex(other => other === label) === index);
    // Keep a saved answer visible even when the file no longer lists it.
    if (answer && !listed.some(label => label.toLowerCase() === answer.toLowerCase())) {
      listed.unshift(answer);
    }
    return [
      { value: AUTOMATIC, label: 'Automatic · the top answer' },
      ...listed.map(label => ({ value: label, label })),
    ];
  }, [answers, answer]);

  const comparatorOptions = useMemo(() => {
    const listed = answerOptions
      .filter(option => option.value && option.value.toLowerCase() !== answer.toLowerCase())
      .map(option => ({ value: option.value, label: option.label }));
    if (
      comparator &&
      !listed.some(option => option.value.toLowerCase() === comparator.toLowerCase())
    ) {
      listed.unshift({ value: comparator, label: comparator });
    }
    return [{ value: AUTOMATIC, label: 'None' }, ...listed];
  }, [answerOptions, answer, comparator]);

  const save = async (next: ProjectHighlight) => {
    if (readOnly) return;
    setBusy(true);
    setError('');
    try {
      const stored = await updateProjectHighlight(projectId, next);
      setSaved(stored);
      setAnswer(stored.answer);
      setComparator(stored.comparator);
      const prior = queryClient.getQueryData<ProjectDetailPayload>(
        projectQueryKeys.detail(projectId)
      );
      queryClient.setQueryData(projectQueryKeys.detail(projectId), {
        ...prior,
        project: { ...(prior?.project || {}), highlight: stored },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the highlight.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="project-highlight">
      <div className="project-highlight-head">
        <span className="flow-muted details-label">Highlight</span>
        <span className="flow-muted">Used by: charts, tables, decks</span>
      </div>
      <label className="project-highlight-field">
        <span>Answer to highlight</span>
        <span className="project-highlight-input">
          <i className="project-highlight-swatch accent" aria-hidden="true" />
          <ChoiceSelect
            aria-label="Answer to highlight"
            className="flow-input"
            value={answer}
            disabled={locked}
            noun="answer"
            placeholder="Automatic · the top answer"
            options={answerOptions}
            onValueChange={next => {
              setAnswer(next);
              if (!next) setComparator('');
            }}
          />
        </span>
      </label>
      <label className="project-highlight-field">
        <span>
          Compare with <span className="flow-muted">(optional)</span>
        </span>
        <span className="project-highlight-input">
          <i className="project-highlight-swatch" aria-hidden="true" />
          <ChoiceSelect
            aria-label="Compare with"
            className="flow-input"
            value={comparator}
            disabled={locked || !answer.trim()}
            noun="answer"
            placeholder="None"
            options={comparatorOptions}
            onValueChange={setComparator}
          />
        </span>
      </label>
      <p className="flow-muted project-highlight-note">
        Every chart, table and deck shows this answer in the accent colour and the rest in grey.
        Pick it from the answers in your file.
      </p>
      <div className="project-highlight-actions">
        <Button
          type="button"
          className="flow-btn"
          disabled={locked || !(saved.answer || answer.trim())}
          onClick={() => void save(NO_PROJECT_HIGHLIGHT)}
        >
          Back to automatic
        </Button>
        <Button
          type="button"
          className="flow-btn primary"
          disabled={locked || !changed}
          onClick={() => void save(draft)}
        >
          {busy ? 'Saving…' : 'Save highlight'}
        </Button>
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
    </div>
  );
}
