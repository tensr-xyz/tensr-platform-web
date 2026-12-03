'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { projectQueryKeys } from '@/lib/project-query-cache';
import { useProjectDetail, type ProjectDetailPayload } from '@/hooks/api/use-project-data';
import {
  NO_PROJECT_HIGHLIGHT,
  normalizeProjectHighlight,
  sameProjectHighlight,
  updateProjectHighlight,
  type ProjectHighlight,
} from '@/lib/project-highlight';

/** TEN-206 · Details side column: the one answer every chart and deck highlights. */
export function ProjectHighlightPanel({
  projectId,
  readOnly,
}: {
  projectId: string;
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
          <Input
            aria-label="Answer to highlight"
            className="flow-input"
            value={answer}
            disabled={locked}
            placeholder="Automatic · the top answer"
            onChange={event => setAnswer(event.target.value)}
          />
        </span>
      </label>
      <label className="project-highlight-field">
        <span>
          Compare with <span className="flow-muted">(optional)</span>
        </span>
        <span className="project-highlight-input">
          <i className="project-highlight-swatch" aria-hidden="true" />
          <Input
            aria-label="Compare with"
            className="flow-input"
            value={comparator}
            disabled={locked || !answer.trim()}
            placeholder="None"
            onChange={event => setComparator(event.target.value)}
          />
        </span>
      </label>
      <p className="flow-muted project-highlight-note">
        Every chart and deck shows this answer in the accent colour and the rest in grey. Type it as
        it appears in your tables.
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
