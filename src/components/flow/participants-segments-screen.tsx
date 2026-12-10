'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './participants-segments-screen.css';

export type ParticipantVoice = {
  interview_id: string;
  speaker_id: string;
  filename?: string;
};

export type ParticipantRow = {
  person_id: string;
  name?: string;
  role?: string;
  role_label?: string;
  confirmed?: boolean;
  confirmation_status?: string;
  name_suggestion?: string;
  name_suggestion_source?: string;
  files?: string[];
  files_label?: string;
  file_count?: number;
  segments_label?: string;
  segment_chips?: string[];
  merge_hint?: string | null;
  voices?: ParticipantVoice[];
};

export type FixChange = {
  id: string;
  interview_id: string;
  speaker_id: string;
  filename: string;
  from_name?: string;
  to_name?: string;
  to_role?: string;
  to_role_label?: string;
  selected?: boolean;
  kind?: string;
};

export type ParticipantsPage = {
  participants?: ParticipantRow[];
  speaker_count?: number;
  file_count?: number;
  summary?: string;
  duplicate_merge_count?: number;
};

export function participantStatusLabel(row: ParticipantRow): string {
  if (row.confirmation_status) return row.confirmation_status;
  return row.confirmed ? 'Confirmed' : 'Unconfirmed';
}

export function participantRoleLabel(row: ParticipantRow): string {
  if (row.role_label) return row.role_label;
  const role = String(row.role || '').toLowerCase();
  if (role === 'interviewer' || role === 'researcher') return 'Researcher';
  if (role === 'participant') return 'Participant';
  if (role === 'translator') return 'Translator';
  return 'Unknown';
}

export function selectedChangeCount(changes: FixChange[]): number {
  return changes.filter(change => change.selected !== false).length;
}

export function ParticipantsSegmentsScreen({
  projectId,
  interviewCount = 0,
  onBackToInterviews,
}: {
  projectId: string;
  interviewCount?: number;
  onBackToInterviews?: () => void;
}) {
  const [page, setPage] = useState<ParticipantsPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fixOpen, setFixOpen] = useState(false);
  const [instruction, setInstruction] = useState(
    'The moderator is Sarah in every file. Prefix participants with the session code from the file name.'
  );
  const [changes, setChanges] = useState<FixChange[]>([]);
  const [previewLabel, setPreviewLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    void flowJson<ParticipantsPage>(`/api/projects/${projectId}/interview-participants`)
      .then(next => {
        setPage(next);
        setError(null);
      })
      .catch(err => {
        setPage({ participants: [] });
        setError(err instanceof Error ? err.message : 'Could not load participants');
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const rows = page?.participants || [];
  const selectedRows = useMemo(
    () => rows.filter(row => selected.has(row.person_id)),
    [rows, selected]
  );

  const toggle = (personId: string) => {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const runPreview = () => {
    setBusy(true);
    void flowJson<{
      changes?: FixChange[];
      preview_label?: string;
      change_count?: number;
    }>(`/api/projects/${projectId}/interview-speakers/fix-preview`, {
      method: 'POST',
      body: JSON.stringify({ instruction }),
    })
      .then(body => {
        setChanges(
          (body.changes || []).map(change => ({
            ...change,
            selected: change.selected !== false,
          }))
        );
        setPreviewLabel(
          body.preview_label ||
            `Preview · ${body.change_count || 0} changes · nothing is written until you apply`
        );
        setFixOpen(true);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Preview failed'))
      .finally(() => setBusy(false));
  };

  const applySelected = () => {
    const selectedIds = changes.filter(c => c.selected !== false).map(c => c.id);
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/fix-apply`, {
      method: 'POST',
      body: JSON.stringify({ changes, selected_ids: selectedIds }),
    })
      .then(() => {
        setFixOpen(false);
        setChanges([]);
        load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Apply failed'))
      .finally(() => setBusy(false));
  };

  const confirmSelected = () => {
    const voices = selectedRows.flatMap(row => row.voices || []);
    if (!voices.length) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/confirm`, {
      method: 'POST',
      body: JSON.stringify({ voices, confirmed: true }),
    })
      .then(() => {
        setSelected(new Set());
        load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Confirm failed'))
      .finally(() => setBusy(false));
  };

  const mergeSelected = () => {
    const ids = selectedRows.map(row => row.person_id);
    if (ids.length < 2) return;
    setBusy(true);
    void flowJson(`/api/projects/${projectId}/interview-speakers/merge`, {
      method: 'POST',
      body: JSON.stringify({ person_ids: ids }),
    })
      .then(() => {
        setSelected(new Set());
        load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Merge failed'))
      .finally(() => setBusy(false));
  };

  const byFile = useMemo(() => {
    const map = new Map<string, FixChange[]>();
    for (const change of changes) {
      const list = map.get(change.filename) || [];
      list.push(change);
      map.set(change.filename, list);
    }
    return [...map.entries()];
  }, [changes]);

  const tickCount = selectedChangeCount(changes);
  const duplicateCount = page?.duplicate_merge_count || 0;

  return (
    <div className="participants-shell">
      <aside className="participants-nav" aria-label="Interviews sections">
        <button
          type="button"
          className="participants-nav-item"
          data-active="false"
          onClick={() => onBackToInterviews?.()}
        >
          <span>Interviews</span>
          <span className="participants-nav-count">{interviewCount || page?.file_count || 0}</span>
        </button>
        <button type="button" className="participants-nav-item" data-active="true">
          <span>Participants</span>
          <span className="participants-nav-count">{page?.speaker_count || rows.length}</span>
        </button>
        <button type="button" className="participants-nav-item" disabled>
          <span>Concepts</span>
        </button>
        <button type="button" className="participants-nav-item" disabled>
          <span>Grids</span>
        </button>
        <button type="button" className="participants-nav-item" disabled>
          <span>Content report</span>
        </button>
        <button type="button" className="participants-nav-item" disabled>
          <span>Quote Finder</span>
        </button>
      </aside>

      <div className="participants-main">
        <div className="participants-head">
          <div>
            <p className="participants-kicker">
              {page?.summary || 'Speakers · only confirmed speakers are analysed'}
            </p>
            <h2 className="participants-title">Participants and segments</h2>
          </div>
          <div className="participants-actions">
            <Button
              type="button"
              className="participants-chip"
              disabled={duplicateCount < 2 && selected.size < 2}
              onClick={mergeSelected}
            >
              Merge duplicates{duplicateCount ? ` · ${duplicateCount}` : ''}
            </Button>
            <Button type="button" className="participants-chip" disabled>
              Segments from sheet
            </Button>
            <Button type="button" className="participants-chip" disabled>
              Group by file
            </Button>
          </div>
        </div>

        {error ? <p className="participants-kicker">{error}</p> : null}

        <div className="participants-table" role="table" aria-label="Participants and segments">
          <div className="participants-row participants-row-head" role="row">
            <div className="participants-check" />
            <div className="participants-col-speaker participants-head-muted">Speaker</div>
            <div className="participants-col-role participants-head-muted">Role</div>
            <div className="participants-col-files participants-head-muted">Files</div>
            <div className="participants-col-segments participants-head-muted">Segments</div>
            <div className="participants-col-status participants-head-muted">Status</div>
          </div>
          {rows.map(row => {
            const role = participantRoleLabel(row);
            const status = participantStatusLabel(row);
            const unconfirmed = status === 'Unconfirmed';
            return (
              <div
                key={row.person_id}
                className="participants-row"
                role="row"
                data-selected={selected.has(row.person_id) ? 'true' : 'false'}
              >
                <div className="participants-check">
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.name || 'speaker'}`}
                    checked={selected.has(row.person_id)}
                    onChange={() => toggle(row.person_id)}
                  />
                </div>
                <div className="participants-col-speaker">
                  <span>{row.name || 'Speaker'}</span>
                  {row.merge_hint ? (
                    <span className="participants-merge-hint">{row.merge_hint}</span>
                  ) : null}
                </div>
                <div
                  className="participants-col-role"
                  data-unknown={role === 'Unknown' ? 'true' : 'false'}
                  data-researcher={role === 'Researcher' ? 'true' : 'false'}
                >
                  {role}
                </div>
                <div className="participants-col-files">{row.files_label || '—'}</div>
                <div className="participants-col-segments">
                  {(row.segment_chips || []).length
                    ? row.segment_chips!.map(chip => (
                        <span key={chip} className="participants-seg-chip">
                          {chip}
                        </span>
                      ))
                    : row.segments_label || 'Add segments'}
                </div>
                <div
                  className="participants-col-status"
                  data-unconfirmed={unconfirmed ? 'true' : 'false'}
                >
                  {status}
                </div>
              </div>
            );
          })}
        </div>

        {selected.size > 0 ? (
          <div className="participants-bulk" aria-label="Bulk speaker actions">
            <span>{selected.size} selected</span>
            <div className="participants-bulk-actions">
              <button type="button" onClick={confirmSelected} disabled={busy}>
                Confirm
              </button>
              <button type="button" onClick={mergeSelected} disabled={busy || selected.size < 2}>
                Merge M
              </button>
              <button
                type="button"
                data-accent="true"
                onClick={() => {
                  setFixOpen(true);
                }}
              >
                Fix names with AI…
              </button>
            </div>
          </div>
        ) : (
          <div className="participants-actions">
            <Button type="button" className="participants-chip" onClick={() => setFixOpen(true)}>
              Fix names or roles
            </Button>
          </div>
        )}
      </div>

      {fixOpen ? (
        <aside className="participants-fix-panel" aria-label="Fix names or roles">
          <div className="participants-fix-head">
            <h3 className="participants-fix-title">Fix names or roles</h3>
            <textarea
              className="participants-fix-input"
              aria-label="Fix names instruction"
              value={instruction}
              onChange={event => setInstruction(event.target.value)}
            />
            <p className="participants-kicker">
              {previewLabel ||
                'Preview · write an instruction, then preview — nothing is written until you apply'}
            </p>
            <Button
              type="button"
              className="participants-chip"
              disabled={busy}
              onClick={runPreview}
            >
              {busy ? 'Working…' : 'Preview changes'}
            </Button>
          </div>
          <div className="participants-fix-body">
            {byFile.slice(0, 4).map(([filename, fileChanges]) => (
              <div key={filename}>
                <div className="participants-fix-file">{filename}</div>
                {fileChanges.map(change => (
                  <label key={change.id} className="participants-fix-change">
                    <input
                      type="checkbox"
                      checked={change.selected !== false}
                      onChange={() => {
                        setChanges(current =>
                          current.map(row =>
                            row.id === change.id
                              ? { ...row, selected: !(row.selected !== false) }
                              : row
                          )
                        );
                      }}
                    />
                    <span className="participants-fix-from">{change.from_name}</span>
                    <span className="participants-fix-to">
                      → {change.to_name}
                      {change.to_role_label ? ` · ${change.to_role_label}` : ''}
                    </span>
                  </label>
                ))}
              </div>
            ))}
            {byFile.length > 4 ? (
              <p className="participants-kicker">+ {byFile.length - 4} more files</p>
            ) : null}
          </div>
          <div className="participants-fix-foot">
            <button type="button" className="participants-chip" onClick={() => setFixOpen(false)}>
              Back
            </button>
            <button
              type="button"
              className="participants-fix-apply"
              disabled={busy || tickCount === 0}
              onClick={applySelected}
            >
              Apply {tickCount} change{tickCount === 1 ? '' : 's'}
            </button>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
