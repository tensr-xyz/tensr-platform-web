'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './interview-code-counts-panel.css';

export type InterviewCodeCount = {
  label?: string;
  person_count?: number;
  also_in_interviews?: string;
};

export type InterviewCodeCountsPayload = {
  interview_count?: number;
  codes?: InterviewCodeCount[];
};

export function InterviewCodeCountsPanel({
  projectId,
  refreshKey = 0,
  onCoded,
}: {
  projectId: string;
  refreshKey?: number;
  onCoded?: () => void;
}) {
  const [page, setPage] = useState<InterviewCodeCountsPayload | null>(null);
  const [error, setError] = useState('');
  const [coding, setCoding] = useState(false);

  const load = useCallback(() => {
    if (!projectId) return;
    setError('');
    void flowJson<InterviewCodeCountsPayload>(`/api/projects/${projectId}/interview-code-counts`)
      .then(setPage)
      .catch(err => {
        setPage(null);
        setError(err instanceof Error ? err.message : 'Could not load interview codes');
      });
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const interviewCount = page?.interview_count ?? 0;
  const codes = page?.codes || [];

  return (
    <div className="interview-code-counts" data-testid="interview-code-counts">
      <div className="interview-code-counts-head">
        <h3>Coding · shared frame</h3>
        <p className="flow-muted">
          {interviewCount
            ? `${interviewCount} interview${interviewCount === 1 ? '' : 's'} · person once per code`
            : 'Code interviews with the project frame'}
        </p>
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
      {codes.length ? (
        <ul className="interview-code-counts-list">
          {codes.map(row => (
            <li key={row.label || 'code'}>
              <span className="interview-code-counts-label">{row.label}</span>
              <span className="interview-code-counts-n">
                {row.also_in_interviews || `${row.person_count ?? 0} of ${interviewCount}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flow-muted">No interview codes yet.</p>
      )}
      <Button
        className="flow-btn primary"
        type="button"
        disabled={coding || !projectId}
        onClick={() => {
          setCoding(true);
          setError('');
          void flowJson(`/api/projects/${projectId}/interviews/code-with-frame`, {
            method: 'POST',
            body: JSON.stringify({}),
          })
            .then(() => {
              setCoding(false);
              load();
              onCoded?.();
            })
            .catch(err => {
              setCoding(false);
              setError(err instanceof Error ? err.message : 'Could not code interviews');
            });
        }}
      >
        {coding ? 'Coding…' : 'Code with project frame'}
      </Button>
    </div>
  );
}
