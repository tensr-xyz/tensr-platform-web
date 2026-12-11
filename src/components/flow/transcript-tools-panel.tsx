'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import './transcript-tools-panel.css';

export type TranscriptHit = {
  id: string;
  interview_id?: string;
  filename?: string;
  file_label?: string;
  start?: string;
  snippet?: string;
  selected?: boolean;
  left_as_is?: boolean;
};

export type TranscriptFindResult = {
  find?: string;
  hits?: TranscriptHit[];
  hit_count?: number;
  file_count?: number;
  summary?: string;
};

export type RetranscribeWarning = {
  hand_segment_count?: number;
  message?: string;
};

export type AmbiguousNamePrompt = {
  name?: string;
  person_count?: number;
  message?: string;
  options?: Array<{
    person_id?: string;
    name?: string;
    filenames?: string[];
    file_labels?: string[];
  }>;
};

export type TranscriptActions = {
  interview_id?: string;
  filename?: string;
  file_label?: string;
  has_baseline?: boolean;
  reset_hint?: string;
  retranscribe_warning?: RetranscribeWarning | null;
  duplicate_merge_count?: number;
  ambiguous_names?: AmbiguousNamePrompt[];
  shortcuts?: string;
};

export function transcriptHitsLabel(hitCount: number, fileCount: number): string {
  const hits = hitCount === 1 ? '1 hit' : `${hitCount} hits`;
  const files = fileCount === 1 ? '1 file' : `${fileCount} files`;
  return `${hits} in ${files}`;
}

export function replaceTickedLabel(n: number): string {
  if (n <= 0) return 'Replace ticked';
  return `Replace ${n} ticked`;
}

export function formatHitLine(hit: TranscriptHit): string {
  const file = hit.file_label || (hit.filename || 'Transcript').replace(/\.[^.]+$/, '');
  const time = hit.start || '—';
  return `${file} · ${time} “${hit.snippet || ''}”`;
}

export function selectedHitIds(hits: TranscriptHit[], selected: Set<string>): string[] {
  return hits.filter(hit => selected.has(hit.id)).map(hit => hit.id);
}

/** Paper M4 · Transcript tools — find/replace + per-file actions. */
export function TranscriptToolsPanel({
  projectId,
  interviewId,
  onChanged,
}: {
  projectId: string;
  interviewId?: string;
  onChanged?: () => void;
}) {
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [preview, setPreview] = useState<TranscriptFindResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actions, setActions] = useState<TranscriptActions | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadActions = () => {
    if (!interviewId) {
      setActions(null);
      return;
    }
    void flowJson<TranscriptActions>(
      `/api/projects/${projectId}/interviews/${interviewId}/transcript-actions`
    )
      .then(setActions)
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load actions'));
  };

  useEffect(() => {
    loadActions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, interviewId]);

  const hits = preview?.hits || [];
  const ticked = useMemo(() => selectedHitIds(hits, selected), [hits, selected]);

  const runFind = () => {
    if (!find.trim()) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    void flowJson<TranscriptFindResult>(`/api/projects/${projectId}/transcripts/find`, {
      method: 'POST',
      body: JSON.stringify({ find }),
    })
      .then(result => {
        setPreview(result);
        setSelected(new Set((result.hits || []).map(hit => hit.id)));
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Find failed'))
      .finally(() => setBusy(false));
  };

  const runReplace = (all: boolean) => {
    if (!find.trim() || !preview) return;
    setBusy(true);
    setError(null);
    void flowJson<{ summary?: string; files_changed?: number }>(
      `/api/projects/${projectId}/transcripts/replace`,
      {
        method: 'POST',
        body: JSON.stringify({
          find,
          replace,
          replace_all: all,
          hit_ids: all ? undefined : ticked,
        }),
      }
    )
      .then(result => {
        setStatus(result.summary || `Replaced in ${result.files_changed || 0} files`);
        setPreview(null);
        setSelected(new Set());
        onChanged?.();
        loadActions();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Replace failed'))
      .finally(() => setBusy(false));
  };

  const resetTranscript = () => {
    if (!interviewId) return;
    setBusy(true);
    setError(null);
    void flowJson(`/api/projects/${projectId}/interviews/${interviewId}/reset-transcript`, {
      method: 'POST',
    })
      .then(() => {
        setStatus('Transcript reset');
        onChanged?.();
        loadActions();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Reset failed'))
      .finally(() => setBusy(false));
  };

  const mergeAll = () => {
    setBusy(true);
    setError(null);
    void flowJson<{ merged_group_count?: number }>(
      `/api/projects/${projectId}/interview-speakers/merge-all-duplicates`,
      { method: 'POST' }
    )
      .then(result => {
        setStatus(`Merged ${result.merged_group_count || 0} duplicate name groups`);
        onChanged?.();
        loadActions();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Merge failed'))
      .finally(() => setBusy(false));
  };

  const pickAmbiguous = (name: string, filename: string) => {
    setBusy(true);
    setError(null);
    void flowJson(`/api/projects/${projectId}/interview-speakers/resolve-ambiguous`, {
      method: 'POST',
      body: JSON.stringify({ name, filename }),
    })
      .then(result => {
        const message =
          result && typeof result === 'object' && 'message' in result
            ? String((result as { message?: string }).message || 'Picked by file name')
            : 'Picked by file name';
        setStatus(message);
        loadActions();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not pick person'))
      .finally(() => setBusy(false));
  };

  const toggleHit = (id: string) => {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className="transcript-tools" aria-label="Transcript tools">
      <div className="transcript-tools-find">
        <h3 className="transcript-tools-title">Find and replace across transcripts</h3>
        <div className="transcript-tools-fields">
          <Input
            className="transcript-tools-input"
            aria-label="Find"
            placeholder="Find"
            value={find}
            onChange={event => setFind(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') runFind();
            }}
          />
          <Input
            className="transcript-tools-input"
            aria-label="Replace"
            placeholder="Replace"
            value={replace}
            onChange={event => setReplace(event.target.value)}
          />
        </div>
        <div className="transcript-tools-find-actions">
          <Button
            type="button"
            className="transcript-tools-secondary"
            disabled={busy || !find.trim()}
            onClick={runFind}
          >
            Find
          </Button>
        </div>
        {preview ? (
          <>
            <p className="transcript-tools-muted">
              {preview.summary ||
                transcriptHitsLabel(preview.hit_count || 0, preview.file_count || 0)}
            </p>
            <ul className="transcript-tools-hits">
              {hits.map(hit => {
                const on = selected.has(hit.id);
                return (
                  <li key={hit.id} className="transcript-tools-hit">
                    <label>
                      <Checkbox
                        checked={on}
                        onCheckedChange={() => toggleHit(hit.id)}
                        aria-label={formatHitLine(hit)}
                      />
                      <span>{formatHitLine(hit)}</span>
                    </label>
                    {!on ? <span className="transcript-tools-muted">left as is</span> : null}
                  </li>
                );
              })}
            </ul>
            <div className="transcript-tools-foot">
              <Button
                type="button"
                className="transcript-tools-secondary"
                disabled={busy || hits.length === 0}
                onClick={() => runReplace(true)}
              >
                Replace all
              </Button>
              <Button
                type="button"
                className="transcript-tools-primary"
                disabled={busy || ticked.length === 0}
                onClick={() => runReplace(false)}
              >
                {replaceTickedLabel(ticked.length)}
              </Button>
            </div>
          </>
        ) : null}
      </div>

      <div className="transcript-tools-actions">
        <h3 className="transcript-tools-title">
          Transcript actions
          {actions?.file_label ? ` · ${actions.file_label}` : ''}
        </h3>
        <div className="transcript-tools-row">
          <Button
            type="button"
            className="transcript-tools-link"
            disabled={busy || !interviewId || !actions?.has_baseline}
            onClick={resetTranscript}
          >
            Reset transcript
          </Button>
          <span className="transcript-tools-muted">
            {actions?.reset_hint || 'undoes translation, speaker labels and annotations'}
          </span>
        </div>
        {actions?.retranscribe_warning?.message ? (
          <p className="transcript-tools-warn" role="status">
            {actions.retranscribe_warning.message}
          </p>
        ) : null}
        <p className="transcript-tools-speakers-label">Speakers</p>
        <div className="transcript-tools-row">
          <Button
            type="button"
            className="transcript-tools-link"
            disabled={busy}
            onClick={mergeAll}
          >
            Merge duplicates
            {actions?.duplicate_merge_count ? ` (${actions.duplicate_merge_count})` : ''}
          </Button>
          <span className="transcript-tools-muted">
            {actions?.shortcuts || 'S segments · R rename · ⇧R role · M merge'}
          </span>
        </div>
        {(actions?.ambiguous_names || []).map(prompt => (
          <div key={prompt.name || prompt.message} className="transcript-tools-ambiguous">
            <p className="transcript-tools-ambiguous-msg">
              {prompt.message ||
                `"${prompt.name}" matches more than one person · pick by file name`}
            </p>
            <div className="transcript-tools-ambiguous-options">
              {(prompt.options || []).map(option => {
                const file =
                  (option.filenames && option.filenames[0]) ||
                  (option.file_labels && option.file_labels[0]) ||
                  '';
                if (!file || !prompt.name) return null;
                return (
                  <Button
                    key={`${prompt.name}-${file}`}
                    type="button"
                    className="transcript-tools-secondary"
                    disabled={busy}
                    onClick={() => pickAmbiguous(prompt.name!, file)}
                  >
                    {option.file_labels?.[0] || file.replace(/\.[^.]+$/, '')}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {status ? <p className="transcript-tools-status">{status}</p> : null}
      {error ? <p className="transcript-tools-error">{error}</p> : null}
    </section>
  );
}
