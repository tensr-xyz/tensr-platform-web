'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './interview-uncoded-panel.css';

export type UncodedSuggestion = {
  label?: string;
  keywords?: string[];
  person_count?: number;
  passage_count?: number;
  sample_quote?: string;
  summary?: string;
};

export type UncodedInInterview = {
  passage_id?: string;
  start?: string;
  snippet?: string;
  label?: string;
};

export type InterviewUncodedPayload = {
  interview_count?: number;
  uncoded_passage_count?: number;
  uncoded_percent?: number;
  uncoded_summary?: string;
  note?: string;
  suggestions?: UncodedSuggestion[];
  uncoded_in_interview?: UncodedInInterview[];
};

export function InterviewUncodedPanel({
  projectId,
  sourceId,
  refreshKey = 0,
  canEdit = true,
  onChanged,
  onJumpToPassage,
}: {
  projectId: string;
  sourceId?: string | null;
  refreshKey?: number;
  canEdit?: boolean;
  onChanged?: () => void;
  onJumpToPassage?: (passageId: string) => void;
}) {
  const [page, setPage] = useState<InterviewUncodedPayload | null>(null);
  const [error, setError] = useState('');
  const [busyLabel, setBusyLabel] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);

  const load = useCallback(() => {
    if (!projectId) return;
    setError('');
    const query = sourceId ? `?source_id=${encodeURIComponent(sourceId)}` : '';
    void flowJson<InterviewUncodedPayload>(`/api/projects/${projectId}/interview-uncoded${query}`)
      .then(setPage)
      .catch(err => {
        setPage(null);
        setError(err instanceof Error ? err.message : 'Could not load uncoded passages');
      });
  }, [projectId, sourceId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const suggestions = (page?.suggestions || []).filter(
    row => row.label && !skipped.includes(row.label.toLowerCase())
  );
  const localUncoded = page?.uncoded_in_interview || [];

  return (
    <div className="interview-uncoded" data-testid="interview-uncoded">
      <div className="interview-uncoded-head">
        <span className="interview-uncoded-muted">
          Uncoded across {page?.interview_count ?? 0} interview
          {(page?.interview_count ?? 0) === 1 ? '' : 's'}
        </span>
        <span className="interview-uncoded-warn" data-testid="interview-uncoded-percent">
          {page?.uncoded_summary || '—'}
        </span>
      </div>
      <p className="interview-uncoded-note">
        {page?.note ||
          'Nothing is dropped. Passages that fit no code wait here until you code them or make a new code.'}
      </p>
      {error ? <p className="flow-error">{error}</p> : null}

      <div className="interview-uncoded-section">
        <span className="interview-uncoded-muted">Suggested new codes</span>
        {page == null && !error ? (
          <p className="flow-muted">Loading suggestions…</p>
        ) : suggestions.length ? (
          <ul className="interview-uncoded-suggestions">
            {suggestions.map(row => (
              <li key={row.label}>
                <div className="interview-uncoded-suggestion-top">
                  <strong>{row.label}</strong>
                  <span className="interview-uncoded-muted">
                    {row.summary ||
                      `${row.person_count ?? 0} people · ${row.passage_count ?? 0} passages`}
                  </span>
                </div>
                {row.sample_quote ? (
                  <p className="interview-uncoded-quote">“{row.sample_quote}”</p>
                ) : null}
                {canEdit ? (
                  <div className="interview-uncoded-actions">
                    <Button
                      type="button"
                      className="flow-btn primary"
                      disabled={Boolean(busyLabel)}
                      onClick={() => {
                        if (!row.label) return;
                        setBusyLabel(row.label);
                        setError('');
                        void flowJson(
                          `/api/projects/${projectId}/interview-uncoded/add-suggestion`,
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              label: row.label,
                              keywords: row.keywords || [],
                              sample_quote: row.sample_quote || null,
                              source_id: sourceId || null,
                            }),
                          }
                        )
                          .then(() => {
                            setBusyLabel('');
                            load();
                            onChanged?.();
                          })
                          .catch(err => {
                            setBusyLabel('');
                            setError(
                              err instanceof Error ? err.message : 'Could not add suggested code'
                            );
                          });
                      }}
                    >
                      {busyLabel === row.label ? 'Adding…' : 'Add to frame'}
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busyLabel)}
                      onClick={() => {
                        if (!row.label) return;
                        setSkipped(current => [...current, row.label!.toLowerCase()]);
                      }}
                    >
                      Skip
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flow-muted">No suggestions right now.</p>
        )}
        <p className="interview-uncoded-muted interview-uncoded-foot">
          Adding a code makes a new frame version. Only matching uncoded passages are recoded.
        </p>
      </div>

      {sourceId ? (
        <div className="interview-uncoded-section">
          <span className="interview-uncoded-muted">Other uncoded in this interview</span>
          {localUncoded.length ? (
            <ul className="interview-uncoded-local">
              {localUncoded.map(row => (
                <li key={row.passage_id || row.label}>
                  <span>{row.label || row.snippet}</span>
                  {canEdit && row.passage_id && onJumpToPassage ? (
                    <Button
                      type="button"
                      className="flow-btn link"
                      onClick={() => onJumpToPassage(row.passage_id!)}
                    >
                      Code →
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flow-muted">None left in this interview.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
