'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import { UseNewerConfirm } from './use-newer-confirm';
import './interview-code-variables-panel.css';

type InterviewCodeVariable = {
  label: string;
  code_label?: string;
  name: string;
};

type InterviewCodeVariablesPayload = {
  linked_respondent_count?: number;
  variable_count?: number;
  variables?: InterviewCodeVariable[];
  how_it_works?: string;
  ok?: boolean;
  dataset_id?: string;
  activated?: boolean;
  usable_on_active?: boolean;
  message?: string;
};

/** I6 · Tables: interview codes as banner 0/1 variables on the linked survey. */
export function InterviewCodeVariablesPanel({
  projectId,
  activeDatasetId,
  onUseNewer,
}: {
  projectId?: string;
  activeDatasetId?: string;
  onUseNewer?: (datasetId: string) => void;
}) {
  const [payload, setPayload] = useState<InterviewCodeVariablesPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmNewerId, setConfirmNewerId] = useState<string | null>(null);

  const load = () => {
    if (!projectId) {
      setPayload(null);
      return;
    }
    void flowJson<InterviewCodeVariablesPayload>(
      `/api/projects/${projectId}/interview-code-variables`
    )
      .then(page => {
        setPayload(page);
        setError('');
        const prepared = String(page.dataset_id || '').trim();
        const open = String(activeDatasetId || '').trim();
        if (prepared && page.usable_on_active !== true && prepared !== open) {
          setPendingId(prepared);
        }
      })
      .catch(err => {
        setPayload(null);
        setError(err instanceof Error ? err.message : 'Could not load interview code variables');
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when project changes
  }, [projectId, activeDatasetId]);

  if (!projectId) return null;

  const variables = payload?.variables || [];
  const linked = Number(payload?.linked_respondent_count || 0);
  const how =
    payload?.how_it_works ||
    'Each code is a yes/no per person. Mentioned once or ten times, it counts as 1.';

  const onWrite = () => {
    setBusy(true);
    setError('');
    void flowJson<InterviewCodeVariablesPayload>(
      `/api/projects/${projectId}/interview-code-variables`,
      { method: 'POST', body: JSON.stringify({ activate: false }) }
    )
      .then(page => {
        setPayload(page);
        setBusy(false);
        const nextId = String(page.dataset_id || '').trim();
        if (nextId && page.activated !== true) {
          setPendingId(nextId);
        }
      })
      .catch(err => {
        setBusy(false);
        setError(err instanceof Error ? err.message : 'Could not write interview code variables');
      });
  };

  const switchToNewer = (datasetId: string) => {
    if (onUseNewer) {
      onUseNewer(datasetId);
      setPendingId(null);
      setConfirmNewerId(null);
      return;
    }
    void flowJson(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ active_dataset_id: datasetId }),
    })
      .then(() => {
        setPendingId(null);
        setConfirmNewerId(null);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not switch dataset');
      });
  };

  return (
    <div className="interview-code-vars" data-testid="interview-code-variables">
      <div className="interview-code-vars-head">
        <span>Interview codes as variables</span>
        {linked > 0 ? (
          <span className="interview-code-vars-base">
            Base: {linked} interviewee{linked === 1 ? '' : 's'} linked to the survey
          </span>
        ) : null}
      </div>
      {error ? <p className="flow-muted">{error}</p> : null}
      {variables.length === 0 ? (
        <p className="flow-muted">
          Code interviews with a linked survey, then write them onto the survey as yes/no banners.
        </p>
      ) : (
        <>
          <div className="interview-code-vars-cards">
            <div className="interview-code-vars-card">
              <div className="interview-code-vars-card-label">How codes become variables</div>
              <p>{how}</p>
            </div>
            <div className="interview-code-vars-card">
              <div className="interview-code-vars-card-label">Variable list</div>
              <ul className="interview-code-vars-list">
                {variables.map(row => (
                  <li key={row.name}>
                    <span className="interview-code-vars-label">{row.label}</span>
                    <span className="interview-code-vars-name" title="Internal name for export">
                      {row.name}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="interview-code-vars-export">Included in .sav and Excel data exports</p>
            </div>
          </div>
          {linked > 0 && linked < 30 ? (
            <p className="interview-code-vars-warn" role="status">
              Small base. Each code column is a handful of people, so read these as counts of
              people, not percentages to report.
            </p>
          ) : null}
        </>
      )}
      {pendingId && !confirmNewerId ? (
        <p className="flow-banner warn" role="status" data-testid="interview-code-vars-ready">
          {payload?.message ||
            'Interview code variables are ready. Switch when you want Tables to use them.'}
          <Button
            className="flow-btn"
            type="button"
            onClick={() => setConfirmNewerId(pendingId)}
            data-testid="interview-code-vars-use-newer"
          >
            Use newer
          </Button>
        </p>
      ) : null}
      {confirmNewerId ? (
        <UseNewerConfirm
          newerId={confirmNewerId}
          onCancel={() => setConfirmNewerId(null)}
          onConfirm={id => switchToNewer(id)}
        />
      ) : null}
      <Button
        className="flow-btn"
        type="button"
        disabled={busy}
        onClick={onWrite}
        data-testid="interview-code-variables-write"
      >
        {busy ? 'Writing…' : 'Write onto survey'}
      </Button>
    </div>
  );
}
