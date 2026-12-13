'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowFetch, flowJson } from '@/lib/flow-api';
import './participant-quality-screen.css';

export type QualityDecision = 'keep' | 'review' | 'remove';

export type ParticipantQualityRow = {
  person_id: string;
  label?: string;
  source_kind?: string;
  source_label?: string;
  flags?: string[];
  reasons?: string[];
  why?: string;
  decision?: QualityDecision;
  removed?: boolean;
  restorable?: boolean;
  evidence?: { question?: string; text?: string }[];
  respondent_id?: string;
};

export type ParticipantQualityReport = {
  rows?: ParticipantQualityRow[];
  summary?: {
    checked?: number;
    flagged?: number;
    review?: number;
    remove?: number;
    removed?: number;
    keep?: number;
    survey_linked?: number;
  };
  hint?: string;
};

export function qualityWhy(row: ParticipantQualityRow): string {
  if (row.why) return row.why;
  const reasons = (row.reasons || []).filter(Boolean);
  return reasons.length ? reasons.join(' · ') : 'No quality flags';
}

/** Recount summary cards from rows (same rules as the API run summary). */
export function recountQualitySummary(
  rows: ParticipantQualityRow[],
  prev: ParticipantQualityReport['summary'] = {}
): NonNullable<ParticipantQualityReport['summary']> {
  return {
    ...prev,
    flagged: rows.filter(row => (row.flags || []).length > 0).length,
    review: rows.filter(
      row => (row.flags || []).length > 0 && !row.removed && row.decision !== 'keep'
    ).length,
    remove: rows.filter(row => row.decision === 'remove' && !row.removed).length,
    removed: rows.filter(row => row.removed).length,
    keep: rows.filter(row => row.decision === 'keep' && !row.removed).length,
  };
}

export function ParticipantQualityScreen({
  projectId,
  onYChange,
}: {
  projectId: string;
  onYChange?: (y: number) => void;
}) {
  const [report, setReport] = useState<ParticipantQualityReport | null>(null);
  const [rows, setRows] = useState<ParticipantQualityRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (rescan: boolean) => {
      setBusy(true);
      setError('');
      try {
        const path = rescan
          ? `/api/projects/${projectId}/participant-quality/scan`
          : `/api/projects/${projectId}/participant-quality`;
        const payload = await flowJson<ParticipantQualityReport>(
          path,
          rescan ? { method: 'POST' } : undefined
        );
        setReport(payload);
        const next = payload.rows || [];
        setRows(next);
        // After Re-check, drop selection if that person left the flagged set.
        setSelectedId(current => {
          if (current && next.some(row => row.person_id === current)) {
            return current;
          }
          const firstFlagged = next.find(row => (row.flags || []).length) || next[0];
          return firstFlagged?.person_id || '';
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Participant quality did not load.');
      } finally {
        setBusy(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    void load(false);
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const summary = report?.summary || {};
  const selected = useMemo(
    () => rows.find(row => row.person_id === selectedId) || null,
    [rows, selectedId]
  );
  const shown = useMemo(
    () => rows.filter(row => (row.flags || []).length || row.removed || row.decision === 'remove'),
    [rows]
  );

  const applyDecisionLocally = (
    personId: string,
    decision: QualityDecision,
    result: {
      y?: number;
      summary?: ParticipantQualityReport['summary'];
    }
  ) => {
    const nextRows = rows.map(item =>
      item.person_id === personId
        ? {
            ...item,
            decision,
            removed: decision === 'remove',
            restorable: decision === 'remove',
          }
        : item
    );
    setRows(nextRows);
    setReport(current => ({
      ...(current || {}),
      rows: nextRows,
      summary: result.summary || recountQualitySummary(nextRows, current?.summary),
    }));
    if (typeof result.y === 'number') onYChange?.(result.y);
  };

  const setDecision = async (personId: string, decision: QualityDecision) => {
    setBusy(true);
    setError('');
    try {
      const row = rows.find(item => item.person_id === personId);
      const result = await flowJson<{
        y?: number;
        summary?: ParticipantQualityReport['summary'];
      }>(`/api/projects/${projectId}/participant-quality/decisions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decisions: [
            {
              person_id: personId,
              decision,
              reasons: row?.reasons || [],
            },
          ],
        }),
      });
      applyDecisionLocally(personId, decision, result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision was not saved.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async (personId: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<{
        y?: number;
        summary?: ParticipantQualityReport['summary'];
      }>(`/api/projects/${projectId}/participant-quality/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ person_ids: [personId] }),
      });
      applyDecisionLocally(personId, 'review', result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const exportList = async () => {
    try {
      const response = await flowFetch(
        `/api/projects/${projectId}/participant-quality/removal-list.csv`
      );
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'removal-list.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const checkedLabel =
    typeof summary.checked === 'number' ? `${summary.checked.toLocaleString('en-GB')} people` : '—';

  return (
    <section className="pq-screen" aria-label="Participant quality">
      <div className="pq-main">
        <header className="pq-head">
          <div>
            <p className="pq-kicker">Chatbot interviews and transcripts</p>
            <h1 className="pq-title">Participant quality</h1>
          </div>
          <div className="pq-actions">
            <Button
              type="button"
              className="flow-btn"
              onClick={() => void exportList()}
              disabled={busy}
            >
              Export removal list
            </Button>
            <Button
              type="button"
              className="sources-ink"
              onClick={() => void load(true)}
              disabled={busy}
              data-testid="pq-recheck"
            >
              Re-check all
            </Button>
          </div>
        </header>

        {error ? (
          <p className="flow-banner warn" role="alert">
            {error}
          </p>
        ) : null}

        <div className="pq-summary">
          <div className="pq-stat">
            <span className="pq-stat-label">Checked</span>
            <span className="pq-stat-value">{checkedLabel}</span>
          </div>
          <div className="pq-stat" data-tone="review">
            <span className="pq-stat-label">To review</span>
            <span className="pq-stat-value">{summary.review ?? 0}</span>
          </div>
          <div className="pq-stat">
            <span className="pq-stat-label">Removed</span>
            <span className="pq-stat-value">
              {summary.removed ?? rows.filter(r => r.removed).length}
              {(summary.removed ?? 0) > 0 || rows.some(r => r.removed) ? ' · restorable' : ''}
            </span>
          </div>
          <div className="pq-stat">
            <span className="pq-stat-label">Flagged in survey</span>
            <span className="pq-stat-value">
              {summary.survey_linked ? `${summary.survey_linked} linked` : '0 linked'}
            </span>
          </div>
        </div>

        <div className="pq-table" role="table" aria-label="Flagged participants">
          <div className="pq-table-head" role="row">
            <span className="pq-col-person">Person</span>
            <span className="pq-col-source">Source</span>
            <span className="pq-col-why">Why flagged</span>
            <span className="pq-col-decision">Decision</span>
          </div>
          {shown.length ? (
            shown.map(row => {
              const active = row.person_id === selectedId;
              const decision = row.removed ? 'remove' : row.decision || 'review';
              return (
                <div
                  key={row.person_id}
                  className="pq-row"
                  role="row"
                  tabIndex={0}
                  data-active={active ? 'true' : 'false'}
                  data-testid={`pq-row-${row.person_id}`}
                  onClick={() => setSelectedId(row.person_id)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelectedId(row.person_id);
                    }
                  }}
                >
                  <span
                    className="pq-col-person"
                    title={row.label || row.respondent_id || row.person_id}
                  >
                    {row.label || row.respondent_id || row.person_id}
                  </span>
                  <span className="pq-col-source" data-testid={`pq-source-${row.person_id}`}>
                    {row.source_label || (row.source_kind === 'chatbot' ? 'Chatbot' : 'Transcript')}
                  </span>
                  <span className="pq-col-why">{qualityWhy(row)}</span>
                  <span className="pq-col-decision" onClick={event => event.stopPropagation()}>
                    {row.removed ? (
                      <>
                        <span className="pq-decision-status" data-tone="removed">
                          Removed
                        </span>
                        <Button
                          type="button"
                          className="pq-decision-btn"
                          onClick={() => void restore(row.person_id)}
                          disabled={busy}
                        >
                          Restore
                        </Button>
                      </>
                    ) : decision === 'review' && !active ? (
                      <span className="pq-decision-status">To review</span>
                    ) : (
                      (['keep', 'remove', 'review'] as const).map(option => (
                        <Button
                          key={option}
                          type="button"
                          className="pq-decision-btn"
                          data-active={decision === option ? 'true' : 'false'}
                          data-testid={`pq-decision-${option}-${row.person_id}`}
                          onClick={() => void setDecision(row.person_id, option)}
                          disabled={busy}
                        >
                          {option === 'keep' ? 'Keep' : option === 'remove' ? 'Remove' : 'Review'}
                        </Button>
                      ))
                    )}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="pq-empty">
              {busy
                ? 'Checking participants…'
                : 'No flagged participants yet. Run Re-check all after importing chatbot interviews or transcripts.'}
            </p>
          )}
        </div>

        <p className="pq-hint">
          {report?.hint ||
            'Nothing is removed without a decision. Removed people drop out of grids, chat and counts, and can be restored.'}
        </p>
      </div>

      <aside className="pq-evidence" aria-label="Why flagged">
        {selected ? (
          <>
            <p className="pq-evidence-title">
              {selected.label || selected.respondent_id || selected.person_id} · why flagged
            </p>
            {(selected.reasons || []).length ? (
              (selected.reasons || []).map(reason => (
                <div key={reason} className="pq-evidence-card">
                  <strong>{reason}</strong>
                  <p>
                    {(selected.evidence || [])[0]?.text ||
                      'Open the transcript or chatbot answers to inspect the passages behind this flag.'}
                  </p>
                </div>
              ))
            ) : (
              <div className="pq-evidence-card">
                <strong>Passed</strong>
                <p>No quality flags on this participant.</p>
              </div>
            )}
            {(selected.evidence || []).slice(0, 2).map((item, index) => (
              <div key={`${selected.person_id}-ev-${index}`} className="pq-evidence-card">
                <strong>{item.question || 'Answer'}</strong>
                <p>{item.text}</p>
              </div>
            ))}
            <p className="pq-evidence-foot">
              Removing this person drops them from the interview count (y) by 1. They can be
              restored.
            </p>
          </>
        ) : (
          <p className="pq-empty">Select a flagged person to see why.</p>
        )}
      </aside>
    </section>
  );
}
