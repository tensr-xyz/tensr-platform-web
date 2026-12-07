'use client';

import './team-templates-screen.css';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/rest';
import { formatApiErrorMessage } from '@/lib/api-error';
import { flowJson } from '@/lib/flow-api';
import {
  canRenameTemplate,
  canSaveTemplate,
  cleanTemplateName,
  defaultKeepKeys,
  editedTemplateMessage,
  filterTeamTemplates,
  keptLabels,
  partCountLabel,
  teamTemplateRows,
  toggleKeepKey,
  type ProjectStartOption,
  type TeamTemplateRow,
  type TemplatePart,
} from '@/lib/project-templates';

type ListPage = { templates?: ProjectStartOption[] };

/** Projects → Templates: list team templates, rename, edit kept parts, remove. */
export function TeamTemplatesScreen() {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [rows, setRows] = useState<TeamTemplateRow[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [editing, setEditing] = useState<TeamTemplateRow | null>(null);

  const load = useCallback(async () => {
    const page = await flowJson<ListPage>('/api/projects/templates');
    setRows(teamTemplateRows(page.templates));
  }, []);

  useEffect(() => {
    let live = true;
    load()
      .then(() => live && setPhase('ready'))
      .catch(err => {
        if (!live) return;
        setPhase('error');
        setError(formatApiErrorMessage(err));
      });
    return () => {
      live = false;
    };
  }, [load]);

  const shown = useMemo(() => filterTeamTemplates(rows, query), [rows, query]);

  const rename = async (row: TeamTemplateRow, text: string) => {
    if (!canRenameTemplate(row.name, text) || busy) return;
    setBusy(row.id);
    setError('');
    try {
      const page = await flowJson<{ template?: ProjectStartOption }>(
        `/api/projects/templates/${row.id}`,
        { method: 'PATCH', body: JSON.stringify({ name: cleanTemplateName(text) }) }
      );
      const updated = teamTemplateRows(page.template ? [page.template] : [])[0];
      setRows(current =>
        current.map(item =>
          item.id === row.id ? updated || { ...item, name: cleanTemplateName(text) } : item
        )
      );
      setRenaming(null);
      setNote(`Renamed to “${cleanTemplateName(text)}”.`);
    } catch (err) {
      setError(formatApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (row: TeamTemplateRow) => {
    setBusy(row.id);
    setError('');
    try {
      await flowJson(`/api/projects/templates/${row.id}`, { method: 'DELETE' });
      setRows(current => current.filter(item => item.id !== row.id));
      setRemoving(null);
      setNote(`Removed “${row.name}”. Projects already started from it keep their setup.`);
    } catch (err) {
      setError(formatApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveContents = async (row: TeamTemplateRow, keep: string[], parts: TemplatePart[]) => {
    if (!canSaveTemplate(row.name, keep, Boolean(busy))) return;
    setBusy(row.id);
    setError('');
    try {
      const page = await flowJson<{ template?: ProjectStartOption }>(
        `/api/projects/templates/${row.id}`,
        { method: 'PATCH', body: JSON.stringify({ keep }) }
      );
      const updated = teamTemplateRows(page.template ? [page.template] : [])[0];
      setRows(current => current.map(item => (item.id === row.id ? updated || item : item)));
      setEditing(null);
      setNote(editedTemplateMessage(row.name, keptLabels(parts, keep)));
    } catch (err) {
      setError(formatApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (phase === 'loading') {
    return (
      <div className="tt-page" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (phase === 'error') {
    return <p className="flow-error">{error || 'Could not load team templates.'}</p>;
  }

  return (
    <div className="tt-page">
      <p className="tt-intro">
        Team templates save a study&apos;s setup without respondent data. Start a new project from
        one under New project, or edit what it keeps here.
      </p>
      <label className="home-search">
        <Input
          value={query}
          placeholder="Search templates"
          aria-label="Search templates"
          onChange={event => setQuery(event.target.value)}
        />
      </label>
      {note ? (
        <p className="save-template-done" role="status">
          {note}
        </p>
      ) : null}
      {error ? <p className="flow-error">{error}</p> : null}
      {shown.length === 0 ? (
        <p className="tt-empty">
          {rows.length === 0
            ? 'No team templates yet. Save one from Details → Save as template, or from New project.'
            : 'No templates match that search.'}
        </p>
      ) : (
        <div className="tt-list">
          {shown.map(row => {
            const isRenaming = renaming?.id === row.id;
            const isRemoving = removing === row.id;
            return (
              <div key={row.id} className="tt-row">
                <div className="tt-row-main">
                  <strong>{row.name}</strong>
                  <span className="flow-muted">{row.summary}</span>
                </div>
                {isRenaming ? (
                  <span className="tt-rename">
                    <Input
                      aria-label="Template name"
                      className="tt-name-input"
                      value={renaming.text}
                      maxLength={200}
                      onChange={event => setRenaming({ id: row.id, text: event.target.value })}
                      onKeyDown={event => {
                        if (event.key === 'Enter') void rename(row, renaming.text);
                        if (event.key === 'Escape') setRenaming(null);
                      }}
                    />
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy) || !canRenameTemplate(row.name, renaming.text)}
                      onClick={() => void rename(row, renaming.text)}
                    >
                      Save name
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => setRenaming(null)}
                    >
                      Cancel
                    </Button>
                  </span>
                ) : isRemoving ? (
                  <span className="tt-rename">
                    <span className="flow-muted">Remove this template?</span>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => void remove(row)}
                    >
                      Remove
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => setRemoving(null)}
                    >
                      Keep
                    </Button>
                  </span>
                ) : (
                  <div className="tt-actions">
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => setEditing(row)}
                    >
                      Edit contents
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => setRenaming({ id: row.id, text: row.name })}
                    >
                      Rename
                    </Button>
                    <Button
                      type="button"
                      className="flow-btn"
                      disabled={Boolean(busy)}
                      onClick={() => setRemoving(row.id)}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <EditTemplateDialog
        row={editing}
        busy={Boolean(busy)}
        onClose={() => setEditing(null)}
        onSave={(keep, parts) => {
          if (!editing) return;
          void saveContents(editing, keep, parts);
        }}
      />
    </div>
  );
}

function EditTemplateDialog({
  row,
  busy,
  onClose,
  onSave,
}: {
  row: TeamTemplateRow | null;
  busy: boolean;
  onClose: () => void;
  onSave: (keep: string[], parts: TemplatePart[]) => void;
}) {
  const parts = row?.parts || [];
  const [keep, setKeep] = useState<string[]>([]);

  useEffect(() => {
    if (!row) return;
    setKeep(defaultKeepKeys(row.parts));
  }, [row]);

  return (
    <Dialog open={Boolean(row)} onOpenChange={open => !open && onClose()}>
      <DialogContent className="save-template-dialog new-project-dialog flow-modal">
        <DialogHeader className="flow-modal-head">
          <DialogTitle>Edit template contents</DialogTitle>
          <DialogDescription>
            Drop parts this template should no longer keep. Respondent data is never kept. Projects
            already started from it stay as they are.
          </DialogDescription>
        </DialogHeader>
        <div className="flow-modal-body">
          <p className="new-project-start-label">{row?.name}</p>
          <div className="save-template-parts">
            {parts.map(part => (
              <label key={part.key} className="save-template-part" data-disabled={!part.available}>
                <Checkbox
                  checked={keep.includes(part.key)}
                  disabled={!part.available}
                  onCheckedChange={value =>
                    setKeep(current => toggleKeepKey(current, part.key, value === true))
                  }
                  aria-label={part.label}
                />
                <span className="save-template-part-label">
                  {part.label}
                  {part.detail ? (
                    <span className="save-template-part-detail flow-muted">{part.detail}</span>
                  ) : null}
                </span>
                <span className="save-template-part-count">{partCountLabel(part)}</span>
              </label>
            ))}
          </div>
          {keep.length === 0 ? (
            <p className="flow-muted">Tick at least one thing for the template to keep.</p>
          ) : null}
        </div>
        <div className="new-project-foot flow-modal-foot">
          <span />
          <div className="new-project-foot-actions">
            <Button className="flow-btn" type="button" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={!canSaveTemplate(row?.name || '', keep, busy)}
              onClick={() => onSave(keep, parts)}
            >
              {busy ? 'Saving…' : 'Save contents'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
