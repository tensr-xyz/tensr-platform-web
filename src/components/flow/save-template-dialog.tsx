'use client';

import { useEffect, useState } from 'react';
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
import { formatApiErrorMessage } from '@/lib/api-error';
import { flowJson } from '@/lib/flow-api';
import {
  canSaveTemplate,
  cleanTemplateName,
  defaultKeepKeys,
  defaultTemplateName,
  keptLabels,
  partCountLabel,
  savedTemplateMessage,
  toggleKeepKey,
  type TemplateContents,
  type TemplatePart,
} from '@/lib/project-templates';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string | null;
  projectName?: string | null;
  /** Called once the template is saved, with the name it was saved under. */
  onSaved?: (name: string) => void;
};

/** Save a project's setup as a team template: name it, choose what it keeps, confirm. */
export function SaveTemplateDialog({ open, onOpenChange, projectId, projectName, onSaved }: Props) {
  const [name, setName] = useState('');
  const [parts, setParts] = useState<TemplatePart[] | null>(null);
  const [keep, setKeep] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedNote, setSavedNote] = useState('');

  useEffect(() => {
    if (!open || !projectId) return;
    let cancelled = false;
    setName(defaultTemplateName(projectName));
    setParts(null);
    setKeep([]);
    setError('');
    setSavedNote('');
    void flowJson<TemplateContents>(`/api/projects/${projectId}/template-contents`)
      .then(page => {
        if (cancelled) return;
        const rows = Array.isArray(page.parts) ? page.parts : [];
        setParts(rows);
        setKeep(defaultKeepKeys(rows));
        if (page.project_name) setName(defaultTemplateName(page.project_name));
      })
      .catch(err => {
        if (!cancelled) setError(formatApiErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [open, projectId, projectName]);

  const save = async () => {
    if (!projectId || !canSaveTemplate(name, keep, busy)) return;
    setBusy(true);
    setError('');
    try {
      const label = cleanTemplateName(name);
      const page = await flowJson<{ template?: { name?: string } }>(
        `/api/projects/${projectId}/save-as-template`,
        { method: 'POST', body: JSON.stringify({ name: label, keep }) }
      );
      const saved = page.template?.name || label;
      setSavedNote(savedTemplateMessage(saved, keptLabels(parts, keep)));
      onSaved?.(saved);
    } catch (err) {
      setError(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const done = Boolean(savedNote);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="save-template-dialog new-project-dialog flow-modal">
        <DialogHeader className="flow-modal-head">
          <DialogTitle>Save as template</DialogTitle>
          <DialogDescription>
            Name the template and choose what it keeps. Respondent data is never kept.
          </DialogDescription>
        </DialogHeader>
        <div className="flow-modal-body">
          {done ? (
            <p className="save-template-done" role="status">
              {savedNote}
            </p>
          ) : (
            <>
              <label className="new-project-field">
                <span>Template name</span>
                <Input
                  autoFocus
                  value={name}
                  aria-label="Template name"
                  onChange={event => setName(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') void save();
                  }}
                />
              </label>
              <div className="new-project-start">
                <p className="new-project-start-label">Keep</p>
                {parts === null && !error ? (
                  <p className="flow-muted">Looking at what this project has…</p>
                ) : (
                  <div className="save-template-parts">
                    {(parts || []).map(part => (
                      <label
                        key={part.key}
                        className="save-template-part"
                        data-disabled={!part.available}
                      >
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
                            <span className="save-template-part-detail flow-muted">
                              {part.detail}
                            </span>
                          ) : null}
                        </span>
                        <span className="save-template-part-count">{partCountLabel(part)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              {parts !== null && keep.length === 0 ? (
                <p className="flow-muted">Tick at least one thing for the template to keep.</p>
              ) : null}
            </>
          )}
          {error ? <p className="flow-error">{error}</p> : null}
        </div>
        <div className="new-project-foot flow-modal-foot">
          <span />
          <div className="new-project-foot-actions">
            {done ? (
              <Button
                className="flow-btn primary"
                type="button"
                onClick={() => onOpenChange(false)}
              >
                Done
              </Button>
            ) : (
              <>
                <Button
                  className="flow-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  className="flow-btn primary"
                  type="button"
                  disabled={!canSaveTemplate(name, keep, busy)}
                  onClick={() => void save()}
                >
                  {busy ? 'Saving…' : 'Save template'}
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
