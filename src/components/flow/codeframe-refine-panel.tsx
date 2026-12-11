'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import './codeframe-refine-panel.css';

export type RefineCode = {
  id: string;
  label: string;
  net?: string;
  inclusion_criteria?: string;
  exclusion_criteria?: string;
  examples?: string[];
  definition?: string;
};

export type RefineTheme = {
  id: string;
  label: string;
  codes: RefineCode[];
};

type FrameTreeResponse = {
  tree?: RefineTheme[];
  codes?: RefineCode[];
  source_text_column?: string;
};

/**
 * M1 · Codeframe criteria + refine (TEN-303 C79).
 * Themes → Edit code frame. AI Expand stays inside one theme.
 */
export function CodeframeRefinePanel({
  open,
  onOpenChange,
  datasetId,
  codeColumn,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId?: string;
  codeColumn: string;
  title?: string;
}) {
  const [tree, setTree] = useState<RefineTheme[]>([]);
  const [sourceColumn, setSourceColumn] = useState('');
  const [selected, setSelected] = useState<{ theme: string; codeId: string } | null>(null);
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draftInclude, setDraftInclude] = useState('');
  const [draftExclude, setDraftExclude] = useState('');
  const [dragCode, setDragCode] = useState<{ theme: string; codeId: string } | null>(null);

  const applyTree = useCallback((body: FrameTreeResponse) => {
    const next = Array.isArray(body.tree) ? body.tree : [];
    setTree(next);
    setSourceColumn(String(body.source_text_column || ''));
    const firstTheme = next[0];
    const firstCode = firstTheme?.codes?.[0];
    if (firstTheme && firstCode) {
      setSelected({ theme: firstTheme.label, codeId: firstCode.id });
    } else {
      setSelected(null);
    }
  }, []);

  const load = useCallback(() => {
    if (!datasetId || !codeColumn) {
      setTree([]);
      return;
    }
    setError('');
    void flowJson<FrameTreeResponse>(
      `/datasets/${datasetId}/open-end/frame-tree?code_column=${encodeURIComponent(codeColumn)}`
    )
      .then(applyTree)
      .catch(err => {
        setTree([]);
        setError(err instanceof Error ? err.message : 'The code frame did not load.');
      });
  }, [datasetId, codeColumn, applyTree]);

  useEffect(() => {
    if (!open) return;
    setInstruction('');
    setEditing(false);
    setBusy(false);
    load();
  }, [open, load]);

  const selectedCode: RefineCode | null = (() => {
    if (!selected) return null;
    const theme = tree.find(item => item.label === selected.theme);
    return theme?.codes.find(code => code.id === selected.codeId) || null;
  })();

  async function runAction(body: Record<string, unknown>): Promise<boolean> {
    if (!datasetId || !codeColumn || busy) return false;
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<FrameTreeResponse>(
        `/datasets/${datasetId}/open-end/frame-refine`,
        {
          method: 'POST',
          body: JSON.stringify({ code_column: codeColumn, ...body }),
        }
      );
      applyTree(result);
      if (body.action === 'expand' && typeof body.theme_id === 'string') {
        const theme = (result.tree || []).find(item => item.label === body.theme_id);
        const last = theme?.codes?.[theme.codes.length - 1];
        if (theme && last) setSelected({ theme: theme.label, codeId: last.id });
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That change did not apply.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function onDropCode(targetTheme: string, targetCodeId: string) {
    if (!dragCode || busy) return;
    const nextTree = tree.map(theme => ({
      ...theme,
      codes: [...theme.codes],
    }));
    const fromTheme = nextTree.find(theme => theme.label === dragCode.theme);
    const toTheme = nextTree.find(theme => theme.label === targetTheme);
    if (!fromTheme || !toTheme) return;
    const movingIndex = fromTheme.codes.findIndex(code => code.id === dragCode.codeId);
    if (movingIndex < 0) return;
    const [moving] = fromTheme.codes.splice(movingIndex, 1);
    if (!moving) return;
    moving.net = targetTheme;
    const insertAt = toTheme.codes.findIndex(code => code.id === targetCodeId);
    if (insertAt < 0) toTheme.codes.push(moving);
    else toTheme.codes.splice(insertAt, 0, moving);
    setDragCode(null);
    void runAction({
      action: 'reorder',
      theme_order: nextTree.map(theme => theme.label),
      code_order: Object.fromEntries(
        nextTree.map(theme => [theme.label, theme.codes.map(c => c.id)])
      ),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="codeframe-refine-dialog max-w-5xl">
        <DialogHeader>
          <DialogTitle>Code frame</DialogTitle>
          <DialogDescription>
            {title
              ? `${title} · inclusion, exclusion and sample answers`
              : 'Inclusion, exclusion and sample answers for every theme and code'}
          </DialogDescription>
        </DialogHeader>
        <div className="codeframe-refine">
          <div className="codeframe-refine-grid">
            <div className="codeframe-refine-tree">
              <div className="codeframe-refine-head">
                <strong>
                  Code frame
                  {sourceColumn ? ` · ${sourceColumn}` : ''}
                </strong>
                <span className="codeframe-refine-muted">{tree.length} themes</span>
              </div>
              <textarea
                className="codeframe-refine-instruction"
                aria-label="Refine the whole code frame"
                placeholder="Tell Tensr how to change the frame… e.g. split price into “too expensive” and “not worth it”"
                value={instruction}
                onChange={event => setInstruction(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && instruction.trim()) {
                    event.preventDefault();
                    void runAction({ action: 'refine', instruction: instruction.trim() });
                    setInstruction('');
                  }
                }}
              />
              {tree.map(theme => (
                <div key={theme.id || theme.label}>
                  <div className="codeframe-refine-theme">
                    <span>
                      <span className="codeframe-refine-handle" aria-hidden>
                        ⋮⋮
                      </span>
                      {theme.label}
                    </span>
                    <div className="codeframe-refine-theme-actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction({ action: 'expand', theme_id: theme.label })}
                      >
                        AI Expand
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction({
                            action: 'modify',
                            theme_id: theme.label,
                            instruction:
                              instruction.trim() || 'Tighten the criteria for this theme',
                          })
                        }
                      >
                        AI Modify
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const next = window.prompt('Rename theme', theme.label);
                          if (!next || !next.trim() || next.trim() === theme.label) return;
                          void runAction({
                            action: 'rename_theme',
                            theme_id: theme.label,
                            label: next.trim(),
                          });
                        }}
                      >
                        Rename
                      </button>
                    </div>
                  </div>
                  {theme.codes.map(code => (
                    <button
                      key={code.id}
                      type="button"
                      className="codeframe-refine-code"
                      data-active={
                        selected?.theme === theme.label && selected.codeId === code.id
                          ? 'true'
                          : 'false'
                      }
                      draggable
                      onDragStart={() => setDragCode({ theme: theme.label, codeId: code.id })}
                      onDragOver={event => event.preventDefault()}
                      onDrop={event => {
                        event.preventDefault();
                        onDropCode(theme.label, code.id);
                      }}
                      onClick={() => {
                        setSelected({ theme: theme.label, codeId: code.id });
                        setEditing(false);
                      }}
                    >
                      <span>
                        <span className="codeframe-refine-handle" aria-hidden>
                          ⋮⋮
                        </span>
                        {code.label}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
              <p className="codeframe-refine-legend">
                Drag ⋮⋮ to move a code between themes · AI Expand adds codes only inside that theme
              </p>
            </div>
            <div className="codeframe-refine-detail">
              {selectedCode ? (
                <>
                  <div className="codeframe-refine-head">
                    <strong>{selectedCode.label}</strong>
                    <span className="codeframe-refine-muted">{selected?.theme}</span>
                  </div>
                  {editing ? (
                    <div className="codeframe-refine-edit">
                      <label>
                        Include when
                        <textarea
                          aria-label="Include when"
                          value={draftInclude}
                          onChange={event => setDraftInclude(event.target.value)}
                        />
                      </label>
                      <label>
                        Exclude when
                        <textarea
                          aria-label="Exclude when"
                          value={draftExclude}
                          onChange={event => setDraftExclude(event.target.value)}
                        />
                      </label>
                      <div className="codeframe-refine-detail-actions">
                        <Button
                          type="button"
                          className="flow-btn primary"
                          disabled={busy}
                          onClick={() => {
                            void runAction({
                              action: 'set_criteria',
                              code_id: selectedCode.id,
                              inclusion_criteria: draftInclude,
                              exclusion_criteria: draftExclude,
                              examples: selectedCode.examples || [],
                            }).then(ok => {
                              if (ok) setEditing(false);
                            });
                          }}
                        >
                          Save criteria
                        </Button>
                        <button type="button" disabled={busy} onClick={() => setEditing(false)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="codeframe-refine-criteria">
                        <div>
                          <strong>Include when</strong>
                          <p className="codeframe-refine-muted">
                            {selectedCode.inclusion_criteria ||
                              selectedCode.definition ||
                              'No inclusion criteria yet.'}
                          </p>
                        </div>
                        <div>
                          <strong>Exclude when</strong>
                          <p className="codeframe-refine-muted">
                            {selectedCode.exclusion_criteria || 'No exclusion criteria yet.'}
                          </p>
                        </div>
                      </div>
                      <strong>Sample answers</strong>
                      {(selectedCode.examples || []).length ? (
                        (selectedCode.examples || []).map(quote => (
                          <div key={quote} className="codeframe-refine-quote">
                            “{quote}”
                          </div>
                        ))
                      ) : (
                        <p className="codeframe-refine-muted">No sample answers yet.</p>
                      )}
                      <div className="codeframe-refine-detail-actions">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDraftInclude(
                              selectedCode.inclusion_criteria || selectedCode.definition || ''
                            );
                            setDraftExclude(selectedCode.exclusion_criteria || '');
                            setEditing(true);
                          }}
                        >
                          Edit criteria
                        </button>
                        <button
                          type="button"
                          disabled={busy || !selected}
                          onClick={() =>
                            selected &&
                            void runAction({
                              action: 'expand',
                              theme_id: selected.theme,
                            })
                          }
                        >
                          Add codes
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <p className="codeframe-refine-muted">
                  Select a code to see inclusion, exclusion and sample answers.
                </p>
              )}
            </div>
          </div>
          {error ? <p className="codeframe-refine-error">{error}</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
