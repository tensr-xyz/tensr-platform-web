'use client';

import { useCallback, useEffect, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import './coding-audit-panel.css';
import { Loader } from '@/components/molecules/loading';

export type CodingAuditEntry = {
  id?: string;
  created_at?: string;
  actor_kind?: string;
  actor_label?: string;
  action?: string;
  old_value?: string | null;
  new_value?: string | null;
  what_changed?: string;
  effect?: string | null;
  passage_id?: string | null;
  row_key?: string | null;
};

function whenLabel(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return `Today ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Coding history (Paper I9 / 4h). Newest first; pass passageId to scope to one passage.
 */
export function CodingAuditPanel({
  projectId,
  datasetId,
  passageId,
  title = 'Coding history',
  subtitle = 'Every change to codes, newest first',
  refreshKey = 0,
}: {
  projectId?: string | null;
  datasetId?: string | null;
  passageId?: string | null;
  title?: string;
  subtitle?: string;
  refreshKey?: number;
}) {
  const [entries, setEntries] = useState<CodingAuditEntry[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!projectId && !datasetId) {
      setEntries([]);
      return;
    }
    const params = new URLSearchParams();
    if (passageId) params.set('passage_id', passageId);
    if (datasetId && projectId) params.set('dataset_id', datasetId);
    const query = params.toString() ? `?${params}` : '';
    const path = projectId
      ? `/api/projects/${projectId}/coding-audit${query}`
      : `/datasets/${datasetId}/coding-audit${query}`;
    setError('');
    void flowJson<{ entries?: CodingAuditEntry[] }>(path)
      .then(body => setEntries(body.entries || []))
      .catch(err => {
        setEntries([]);
        setError(err instanceof Error ? err.message : 'The coding history did not load.');
      });
  }, [projectId, datasetId, passageId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return (
    <section className="coding-audit" aria-label={title}>
      <header className="coding-audit-head">
        <div>
          <p className="coding-audit-sub">{subtitle}</p>
          <h2 className="coding-audit-title">{title}</h2>
        </div>
      </header>
      {error ? <p className="coding-audit-error">{error}</p> : null}
      <div className="coding-audit-table" role="table" aria-label={title}>
        <div className="coding-audit-row coding-audit-cols" role="row">
          <span role="columnheader">When</span>
          <span role="columnheader">Who</span>
          <span role="columnheader">What changed</span>
          <span role="columnheader">Effect</span>
        </div>
        {entries === null ? (
          <Loader centered size="sm" />
        ) : !entries.length ? (
          <p className="coding-audit-empty">
            {passageId
              ? 'No code changes on this passage yet.'
              : 'No code changes recorded yet. Edit a code in Review uncoded answers to see it here.'}
          </p>
        ) : (
          entries.map(entry => (
            <div className="coding-audit-row" role="row" key={entry.id || entry.created_at}>
              <span className="coding-audit-when" role="cell">
                {whenLabel(entry.created_at)}
              </span>
              <span className="coding-audit-who" role="cell">
                {entry.actor_label || (entry.actor_kind === 'ai' ? 'Coder' : 'User')}
                {entry.actor_kind === 'ai' ? ' · AI' : ''}
              </span>
              <span className="coding-audit-what" role="cell">
                {entry.what_changed ||
                  (entry.old_value && entry.new_value
                    ? `${entry.old_value} → ${entry.new_value}`
                    : entry.new_value || entry.old_value || '—')}
              </span>
              <span className="coding-audit-effect" role="cell">
                {entry.effect || ''}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
