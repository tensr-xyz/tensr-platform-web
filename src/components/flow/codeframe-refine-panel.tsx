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
import { Textarea } from '@/components/ui/textarea';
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

type IterationInfo = {
  index?: number;
  summary?: string;
  changed_code_ids?: string[];
  sample_size?: number;
  sample_total?: number;
  counts?: Record<string, number>;
};

type FrameTreeResponse = {
  tree?: RefineTheme[];
  codes?: RefineCode[];
  source_text_column?: string;
  iteration?: IterationInfo | null;
  iteration_count?: number;
  history_label?: string;
  can_step_back?: boolean;
  can_step_forward?: boolean;
  changed_code_ids?: string[];
  counts?: Record<string, number>;
  finalised_index?: number | null;
};

/**
 * M1 · Codeframe criteria + refine (C79) + iteration bar (C80).
 * Themes → Edit code frame.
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
  const [emptyHint, setEmptyHint] = useState('');
  const [selected, setSelected] = useState<{ theme: string; codeId: string } | null>(null);
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryBody, setRetryBody] = useState<Record<string, unknown> | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftInclude, setDraftInclude] = useState('');
  const [draftExclude, setDraftExclude] = useState('');
  const [dragCode, setDragCode] = useState<{ theme: string; codeId: string } | null>(null);
  const [iteration, setIteration] = useState<IterationInfo | null>(null);
  const [iterationCount, setIterationCount] = useState(0);
  const [historyLabel, setHistoryLabel] = useState('');
  const [canStepBack, setCanStepBack] = useState(false);
  const [canStepForward, setCanStepForward] = useState(false);
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState<Record<string, number>>({});

  const applyTree = useCallback((body: FrameTreeResponse & { empty?: boolean; hint?: string }) => {
    const next = Array.isArray(body.tree) ? body.tree : [];
    setTree(next);
    setSourceColumn(String(body.source_text_column || ''));
    setEmptyHint(
      body.empty
        ? String(
            body.hint ||
              'No saved codeframe yet. Type an instruction listing the codes and press Enter.'
          )
        : ''
    );
    const iter = body.iteration || null;
    setIteration(iter);
    setIterationCount(Number(body.iteration_count || 0));
    setHistoryLabel(String(body.history_label || ''));
    setCanStepBack(Boolean(body.can_step_back));
    setCanStepForward(Boolean(body.can_step_forward));
    const changed = body.changed_code_ids || iter?.changed_code_ids || [];
    setChangedIds(new Set(changed.map(String)));
    setCounts({ ...(body.counts || iter?.counts || {}) });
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
    void flowJson<FrameTreeResponse & { empty?: boolean; hint?: string }>(
      `/datasets/${datasetId}/open-end/frame-tree?code_column=${encodeURIComponent(codeColumn)}`
    )
      .then(applyTree)
      .catch(err => {
        setTree([]);
        setEmptyHint('');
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
    setRetryBody(null);
    try {
      const result = await flowJson<FrameTreeResponse & { empty?: boolean; hint?: string }>(
        `/datasets/${datasetId}/open-end/frame-refine`,
        {
          method: 'POST',
          body: JSON.stringify({
            code_column: codeColumn,
            ...(sourceColumn ? { source_text_column: sourceColumn } : {}),
            ...body,
          }),
        }
      );
      applyTree(result);
      if (body.action === 'refine') setInstruction('');
      if (body.action === 'expand' && typeof body.theme_id === 'string') {
        const theme = (result.tree || []).find(item => item.label === body.theme_id);
        const last = theme?.codes?.[theme.codes.length - 1];
        if (theme && last) setSelected({ theme: theme.label, codeId: last.id });
      }
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'That change did not apply.';
      setError(message);
      if (message.toLowerCase().startsWith('model call failed:')) {
        setRetryBody(body);
      }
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

  const iterIndex = Number(iteration?.index || 0);
  const sampleSize = Number(iteration?.sample_size || 0);
  const sampleTotal = Number(iteration?.sample_total || 0);
  const draftLabel =
    sampleTotal > 0 ? ` · drafted from ${sampleSize || sampleTotal} of ${sampleTotal}` : '';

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
                  {draftLabel}
                </strong>
                <span className="codeframe-refine-muted">
                  {iterationCount ? `Iteration ${iterIndex || 1}` : `${tree.length} themes`}
                </span>
              </div>
              <Textarea
                className="codeframe-refine-instruction"
                aria-label="Refine the whole code frame"
                placeholder={
                  tree.length
                    ? 'Tell Tensr how to change the frame… e.g. split price into “too expensive” and “not worth it”'
                    : 'Draft the first frame… e.g. Atmosphere / seating; Speed / queue; Taste / consistency'
                }
                value={instruction}
                onChange={event => setInstruction(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && instruction.trim()) {
                    event.preventDefault();
                    void runAction({ action: 'refine', instruction: instruction.trim() });
                  }
                }}
              />
              {emptyHint && !tree.length ? (
                <p className="codeframe-refine-muted" data-testid="codeframe-empty-hint">
                  {emptyHint}
                </p>
              ) : null}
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
                      <Button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction({ action: 'expand', theme_id: theme.label })}
                      >
                        AI Expand
                      </Button>
                      <Button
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
                      </Button>
                      <Button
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
                      </Button>
                    </div>
                  </div>
                  {theme.codes.map(code => {
                    const changed = changedIds.has(code.id);
                    const count = counts[code.id];
                    return (
                      <Button
                        key={code.id}
                        type="button"
                        className="codeframe-refine-code"
                        data-active={
                          selected?.theme === theme.label && selected.codeId === code.id
                            ? 'true'
                            : 'false'
                        }
                        data-changed={changed ? 'true' : 'false'}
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
                          {changed ? (
                            <span
                              className="codeframe-refine-dot"
                              title="Changed in this iteration"
                            />
                          ) : null}
                          {code.label}
                          {changed ? (
                            <span className="codeframe-refine-new">
                              new in {iterIndex || iterationCount}
                            </span>
                          ) : null}
                        </span>
                        {typeof count === 'number' ? (
                          <span className="codeframe-refine-count">{count}</span>
                        ) : null}
                      </Button>
                    );
                  })}
                </div>
              ))}
              <p className="codeframe-refine-legend">
                ● changed in this iteration · drag ⋮⋮ to move a code between themes · AI Expand adds
                codes only inside that theme
              </p>
            </div>
            <div className="codeframe-refine-detail">
              {selectedCode ? (
                <>
                  <div className="codeframe-refine-head">
                    <strong>{selectedCode.label}</strong>
                    <span className="codeframe-refine-muted">
                      {typeof counts[selectedCode.id] === 'number'
                        ? `${counts[selectedCode.id]} answers`
                        : selected?.theme}
                    </span>
                  </div>
                  {editing ? (
                    <div className="codeframe-refine-edit">
                      <label>
                        Include when
                        <Textarea
                          aria-label="Include when"
                          value={draftInclude}
                          onChange={event => setDraftInclude(event.target.value)}
                        />
                      </label>
                      <label>
                        Exclude when
                        <Textarea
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
                        <Button type="button" disabled={busy} onClick={() => setEditing(false)}>
                          Cancel
                        </Button>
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
                        <Button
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
                        </Button>
                        <Button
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
                        </Button>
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
          <div className="codeframe-refine-iter" role="toolbar" aria-label="Codeframe iterations">
            <div className="codeframe-refine-iter-nav">
              <Button
                type="button"
                aria-label="Previous iteration"
                disabled={busy || !canStepBack}
                onClick={() => void runAction({ action: 'step_back' })}
              >
                ‹
              </Button>
              <span className="codeframe-refine-iter-label">
                Iteration {iterIndex || 1}
                {iterationCount ? ` of ${iterationCount}` : ''}
              </span>
              <Button
                type="button"
                aria-label="Next iteration"
                disabled={busy || !canStepForward}
                onClick={() => void runAction({ action: 'step_forward' })}
              >
                ›
              </Button>
              {historyLabel ? <span className="codeframe-refine-muted">{historyLabel}</span> : null}
            </div>
            <div className="codeframe-refine-iter-actions">
              <Button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: 'rotate_sample' })}
              >
                Rotate sample
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: 'auto_enhance' })}
              >
                Auto-enhance
              </Button>
              <Button
                type="button"
                className="flow-btn primary codeframe-refine-finalise"
                disabled={busy || !iterIndex}
                onClick={() => void runAction({ action: 'finalise' })}
              >
                Finalise iteration {iterIndex || 1}
              </Button>
            </div>
          </div>
          {error ? (
            <div className="codeframe-refine-error-row" data-testid="codeframe-model-error">
              <p className="codeframe-refine-error">{error}</p>
              {retryBody ? (
                <Button
                  type="button"
                  className="flow-btn"
                  disabled={busy}
                  onClick={() => void runAction(retryBody)}
                >
                  Retry
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
