'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import { CodeframeRefinePanel } from './codeframe-refine-panel';
import { runCodeWithFrameAndWait } from './interview-code-with-frame-job';
import { MergeCodeDialog } from './merge-code-dialog';
import { UseNewerConfirm } from './use-newer-confirm';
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

type PendingVariables = { datasetId: string; message?: string };

function pendingVariablesFromCodingResult(
  result: Record<string, unknown> | null | undefined
): PendingVariables | null {
  const vars = result?.respondent_variables;
  if (!vars || typeof vars !== 'object') return null;
  const row = vars as Record<string, unknown>;
  if (row.activated === true) return null;
  const datasetId = String(row.dataset_id || '').trim();
  if (!datasetId) return null;
  const message = String(row.message || '').trim();
  return { datasetId, message: message || undefined };
}

const LOCK_HINT = 'Lock a shared frame in Coding history, then code interviews.';

export function InterviewCodeCountsPanel({
  projectId,
  datasetId,
  refreshKey = 0,
  canEdit = true,
  onCoded,
  onUseNewer,
}: {
  projectId: string;
  datasetId?: string | null;
  refreshKey?: number;
  canEdit?: boolean;
  onCoded?: () => void;
  onUseNewer?: (datasetId: string) => void;
}) {
  const [page, setPage] = useState<InterviewCodeCountsPayload | null>(null);
  const [error, setError] = useState('');
  const [coding, setCoding] = useState(false);
  const [progress, setProgress] = useState('');
  const [pendingVars, setPendingVars] = useState<PendingVariables | null>(null);
  const [confirmNewerId, setConfirmNewerId] = useState<string | null>(null);
  const [locked, setLocked] = useState<boolean | null>(null);
  const [mergeSource, setMergeSource] = useState('');
  const [frameOpen, setFrameOpen] = useState(false);
  const [frameColumn, setFrameColumn] = useState('');
  const [frameDataset, setFrameDataset] = useState('');

  const load = useCallback(() => {
    if (!projectId) return;
    setError('');
    void flowJson<InterviewCodeCountsPayload>(`/api/projects/${projectId}/interview-code-counts`)
      .then(setPage)
      .catch(err => {
        setPage(null);
        setError(err instanceof Error ? err.message : 'Could not load interview codes');
      });
    void flowJson<{ locked?: unknown }>(`/api/projects/${projectId}/frame-versions`)
      .then(body => setLocked(Boolean(body.locked)))
      .catch(() => setLocked(null));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const switchToNewer = (nextId: string) => {
    if (onUseNewer) {
      onUseNewer(nextId);
      setPendingVars(null);
      setConfirmNewerId(null);
      return;
    }
    void flowJson(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ active_dataset_id: nextId }),
    })
      .then(() => {
        setPendingVars(null);
        setConfirmNewerId(null);
        onCoded?.();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not switch dataset'));
  };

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
      {coding && progress ? (
        <p className="flow-muted" data-testid="interview-code-progress">
          {progress}
        </p>
      ) : null}
      {pendingVars && !confirmNewerId ? (
        <p className="flow-banner warn" role="status" data-testid="interview-code-vars-ready">
          {pendingVars.message ||
            'Interview code variables are ready. Switch when you want Tables to use them.'}
          <Button
            className="flow-btn"
            type="button"
            onClick={() => setConfirmNewerId(pendingVars.datasetId)}
          >
            Use newer
          </Button>
        </p>
      ) : null}
      {confirmNewerId ? (
        <UseNewerConfirm
          newerId={confirmNewerId}
          onCancel={() => setConfirmNewerId(null)}
          onConfirm={nextId => switchToNewer(nextId)}
        />
      ) : null}
      {page == null && !error ? (
        <p className="flow-muted" data-testid="interview-code-counts-loading">
          Loading interview codes…
        </p>
      ) : codes.length ? (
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
      {canEdit && locked === false ? (
        <p className="flow-muted" data-testid="interview-code-lock-hint">
          {LOCK_HINT}
        </p>
      ) : null}
      {canEdit ? (
        <Button
          className="flow-btn primary"
          type="button"
          disabled={coding || !projectId}
          onClick={() => {
            setCoding(true);
            setError('');
            setProgress('Starting interview coding');
            setPendingVars(null);
            setConfirmNewerId(null);
            void runCodeWithFrameAndWait(projectId, { onProgress: setProgress })
              .then(result => {
                setCoding(false);
                setProgress('');
                const freshCodes = Array.isArray(result.codes) ? result.codes : null;
                if (freshCodes?.length) {
                  setPage({
                    interview_count: Number(result.interview_count) || 0,
                    codes: freshCodes as InterviewCodeCount[],
                  });
                }
                setPendingVars(pendingVariablesFromCodingResult(result));
                load();
                onCoded?.();
              })
              .catch(err => {
                setCoding(false);
                setProgress('');
                const message = err instanceof Error ? err.message : 'Could not code interviews';
                setError(/lock a shared codeframe/i.test(message) ? LOCK_HINT : message);
              });
          }}
        >
          {coding ? 'Coding…' : 'Code with project frame'}
        </Button>
      ) : null}
      {canEdit && codes.length > 1 ? (
        <Button
          className="flow-btn"
          type="button"
          data-testid="interview-merge-codes"
          onClick={() => setMergeSource(String(codes[0]?.label || ''))}
        >
          Merge codes
        </Button>
      ) : null}
      {canEdit ? (
        <Button
          className="flow-btn"
          type="button"
          data-testid="interview-edit-code-frame"
          onClick={() => {
            const query = datasetId ? `?dataset_id=${encodeURIComponent(datasetId)}` : '';
            void flowJson<{ frames?: Array<{ dataset_id?: string; code_column?: string }> }>(
              `/api/projects/${projectId}/frame-versions/open-end-frames${query}`
            ).then(body => {
              const frame = (body.frames || [])[0];
              const column = String(frame?.code_column || '').trim();
              const ds = String(frame?.dataset_id || datasetId || '').trim();
              if (!column || !ds) {
                setError('Save a survey themes column before editing the code frame.');
                return;
              }
              setFrameDataset(ds);
              setFrameColumn(column);
              setFrameOpen(true);
            });
          }}
        >
          Edit code frame
        </Button>
      ) : null}
      {mergeSource ? (
        <MergeCodeDialog
          open
          onOpenChange={open => {
            if (!open) setMergeSource('');
          }}
          projectId={projectId}
          sourceCode={mergeSource}
          datasetId={datasetId || undefined}
          onMerged={() => {
            setMergeSource('');
            load();
            onCoded?.();
          }}
        />
      ) : null}
      {frameOpen && frameColumn ? (
        <CodeframeRefinePanel
          open
          onOpenChange={setFrameOpen}
          datasetId={frameDataset}
          codeColumn={frameColumn}
          title="Shared code frame"
        />
      ) : null}
    </div>
  );
}
