'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import './frame-versions-panel.css';
import { Loader } from '@/components/molecules/loading';

export type FrameVersion = {
  id?: string;
  frame_key?: string;
  title?: string;
  version?: number;
  status?: string;
  in_use?: boolean;
  codes?: { id?: string; label?: string }[];
  created_at?: string;
  locked_at?: string;
};

type OpenEndFrame = {
  dataset_id?: string;
  code_column?: string;
  label?: string;
  code_count?: number;
  code_labels?: string[];
};

function versionWhen(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return 'today';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function statusLabel(row: FrameVersion): string {
  const version = row.version != null ? `v${row.version}` : 'Version';
  if (row.status === 'locked' && row.in_use) return `${version} · locked, in use`;
  if (row.status === 'locked') return `${version} · locked`;
  if (row.status === 'draft') return `${version} · draft`;
  if (row.status === 'superseded') return `${version} · previous`;
  return version;
}

/**
 * I9 · Frame versions (locked frame). Lives beside Coding history on Interviews.
 * When none is locked yet, offers import / draft / reuse so "Code with project frame" can start.
 */
export function FrameVersionsPanel({
  projectId,
  frameKey,
  refreshKey = 0,
  onLock,
  onLocked,
}: {
  projectId: string;
  frameKey?: string;
  refreshKey?: number;
  /** Optional codes to lock when the panel offers Lock (tests / parent supply). */
  onLock?: () => Promise<void> | void;
  onLocked?: () => void;
}) {
  const [versions, setVersions] = useState<FrameVersion[] | null>(null);
  const [locked, setLocked] = useState<FrameVersion | null>(null);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [openEnds, setOpenEnds] = useState<OpenEndFrame[]>([]);
  const [reuseColumn, setReuseColumn] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    const params = frameKey ? `?frame_key=${encodeURIComponent(frameKey)}` : '';
    setError('');
    void flowJson<{
      versions?: FrameVersion[];
      locked?: FrameVersion | null;
      hint?: string;
    }>(`/api/projects/${projectId}/frame-versions${params}`)
      .then(body => {
        setVersions(body.versions || []);
        setLocked(body.locked || null);
        setHint(
          body.hint ||
            'New interviews added to a locked frame are coded with it. Nothing already coded moves until you apply a new version.'
        );
      })
      .catch(err => {
        setVersions([]);
        setLocked(null);
        setError(err instanceof Error ? err.message : 'Frame versions did not load.');
      });
  }, [projectId, frameKey]);

  const loadOpenEnds = useCallback(() => {
    void flowJson<{ frames?: OpenEndFrame[] }>(
      `/api/projects/${projectId}/frame-versions/open-end-frames`
    )
      .then(body => {
        const frames = body.frames || [];
        setOpenEnds(frames);
        if (!reuseColumn && frames[0]?.code_column) {
          setReuseColumn(String(frames[0].code_column));
        }
      })
      .catch(() => setOpenEnds([]));
  }, [projectId, reuseColumn]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (!locked) loadOpenEnds();
  }, [locked, loadOpenEnds]);

  const lockNow = async () => {
    if (!onLock) return;
    setBusy(true);
    setError('');
    try {
      await onLock();
      load();
      onLocked?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock the frame.');
    } finally {
      setBusy(false);
    }
  };

  const lockFrom = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      await flowJson(`/api/projects/${projectId}/frame-versions/lock-from`, {
        method: 'POST',
        body: JSON.stringify({ frame_key: frameKey || 'shared', ...body }),
      });
      setInstruction('');
      load();
      onLocked?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock the frame.');
    } finally {
      setBusy(false);
    }
  };

  const onImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const file = files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      void lockFrom({
        mode: 'import',
        filename: file.name,
        content,
        title: `Imported · ${file.name}`,
      });
    };
    reader.onerror = () => setError('That codeframe file could not be read.');
    reader.readAsText(file);
  };

  const title = locked?.title || locked?.frame_key || frameKey || 'Shared frame';
  const headline = locked
    ? `v${locked.version} · locked, in use`
    : versions?.[0]
      ? statusLabel(versions[0])
      : 'No locked frame yet';
  const needsSetup = !locked;

  return (
    <aside className="frame-versions" aria-label="Frame versions">
      <header className="frame-versions-head">
        <p className="frame-versions-kicker">{title} · shared by survey and interviews</p>
        <h2 className="frame-versions-title">{headline}</h2>
      </header>

      {locked ? (
        <div className="frame-versions-impact">
          <p className="frame-versions-section-label">With this locked frame</p>
          <div className="frame-versions-row">
            <span>Existing codes</span>
            <span className="frame-versions-ok">unchanged</span>
          </div>
          <div className="frame-versions-row">
            <span>New interviews</span>
            <span>coded with locked version</span>
          </div>
        </div>
      ) : (
        <div className="frame-versions-impact">
          <p className="frame-versions-section-label">No locked frame</p>
          <p className="frame-versions-hint">
            Interviews already in the project are not coded until you use Code with project frame.
          </p>
        </div>
      )}

      <div className="frame-versions-list">
        <p className="frame-versions-section-label">Versions</p>
        {error ? <p className="frame-versions-error">{error}</p> : null}
        {versions === null ? (
          <Loader centered size="sm" />
        ) : !versions.length ? (
          <p className="frame-versions-empty">
            Lock a codeframe to freeze counts for new interviews.
          </p>
        ) : (
          versions.map(row => (
            <div className="frame-versions-row" key={row.id || `${row.frame_key}-${row.version}`}>
              <span>{statusLabel(row)}</span>
              <span className="frame-versions-when">
                {versionWhen(row.locked_at || row.created_at)}
              </span>
            </div>
          ))
        )}
      </div>

      <p className="frame-versions-hint">{hint}</p>

      {needsSetup ? (
        <div className="frame-versions-setup" data-testid="frame-lock-setup">
          <p className="frame-versions-section-label">Lock a shared frame</p>
          <p className="frame-versions-hint">
            Import a .csv/.xlsx of codes, draft from an instruction, or reuse a survey open-end
            frame. Then Code with project frame can run.
          </p>
          <Input
            ref={fileRef}
            className="frame-versions-file"
            type="file"
            accept=".csv,.tsv,.xlsx,.xlsm,.xls,text/csv"
            aria-label="Import codeframe file"
            data-testid="frame-lock-import-input"
            disabled={busy}
            onChange={onImportFile}
          />
          <Button
            type="button"
            className="frame-versions-lock"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            Import codeframe
          </Button>
          <Textarea
            className="frame-versions-instruction"
            aria-label="Draft codes for the shared frame"
            placeholder="Codes: Atmosphere / seating; Speed / queue; Taste / consistency"
            value={instruction}
            disabled={busy}
            onChange={event => setInstruction(event.target.value)}
          />
          <Button
            type="button"
            className="flow-btn primary frame-versions-lock"
            disabled={busy || !instruction.trim()}
            onClick={() =>
              void lockFrom({
                mode: 'draft_sample',
                instruction: instruction.trim(),
                title: 'Draft from sample',
              })
            }
          >
            {busy ? 'Locking…' : 'Draft and lock'}
          </Button>
          {openEnds.length ? (
            <>
              <ChoiceSelect
                className="flow-input"
                aria-label="Reuse open-end frame"
                value={reuseColumn}
                onValueChange={setReuseColumn}
                options={[
                  { value: '', label: 'Survey open-end frame' },
                  ...openEnds.map(frame => ({
                    value: String(frame.code_column || ''),
                    label: `${frame.label || frame.code_column} · ${frame.code_count || 0} codes`,
                  })),
                ]}
              />
              <Button
                type="button"
                className="frame-versions-lock"
                disabled={busy || !reuseColumn}
                onClick={() => {
                  const match = openEnds.find(frame => frame.code_column === reuseColumn);
                  void lockFrom({
                    mode: 'reuse_open_end',
                    dataset_id: match?.dataset_id,
                    code_column: reuseColumn,
                    title: match?.label || reuseColumn,
                  });
                }}
              >
                Reuse open-end frame
              </Button>
            </>
          ) : (
            <p className="frame-versions-empty">No survey open-end frame to reuse yet.</p>
          )}
        </div>
      ) : null}

      <div className="frame-versions-actions">
        {onLock ? (
          <Button
            className="frame-versions-lock"
            type="button"
            disabled={busy}
            onClick={() => void lockNow()}
          >
            {busy ? 'Locking…' : locked ? 'Lock new version' : 'Lock frame'}
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
