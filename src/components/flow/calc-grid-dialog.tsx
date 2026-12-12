'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  CALC_COLUMNS,
  CALC_ROWS,
  type CalcGridResponse,
  type CalcSelection,
  calcColumnLetters,
  calcDisplay,
  calcProblems,
  calcRef,
  calcText,
  fillRequests,
  normalizeSelection,
  tablePickerLabel,
} from '@/lib/table-tools';
import type { ToolTable } from '@/components/flow/table-tools-dialog';

type Inputs = Record<string, string | number | null>;

/** Spreadsheet-like calculation grid with Fill down and Fill right (TEN-164 artboard). */
export function CalcGridDialog({
  datasetId,
  tables,
  open,
  onOpenChange,
  onPlacedOnReport,
}: {
  datasetId?: string;
  tables: ToolTable[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After Add to report places the grid text on the open report document. */
  onPlacedOnReport?: () => void;
}) {
  const [inputs, setInputs] = useState<Inputs>({});
  const [state, setState] = useState<CalcGridResponse | null>(null);
  const [anchor, setAnchor] = useState<{ row: number; column: number }>({ row: 0, column: 0 });
  const [focus, setFocus] = useState<{ row: number; column: number }>({ row: 0, column: 0 });
  const [edit, setEdit] = useState<{ ref: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const runId = useRef(0);

  useEffect(() => {
    if (!open) return;
    setInputs({});
    setState(null);
    setAnchor({ row: 0, column: 0 });
    setFocus({ row: 0, column: 0 });
    setEdit(null);
    setError('');
  }, [open]);

  async function evaluate(next: Inputs, fill?: { source: string; target: string }) {
    if (!datasetId) return next;
    const mine = ++runId.current;
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<CalcGridResponse>(`/datasets/${datasetId}/tables/calc-grid`, {
        method: 'POST',
        body: JSON.stringify({ inputs: next, fill }),
      });
      if (mine !== runId.current) return next;
      setState(result);
      if (result.message) setError(result.message);
      if (result.inputs) {
        setInputs(result.inputs);
        return result.inputs;
      }
    } catch (err) {
      if (mine === runId.current) {
        setError(err instanceof Error ? err.message : 'Could not work this out.');
      }
    } finally {
      if (mine === runId.current) setBusy(false);
    }
    return next;
  }

  async function startFrom(specId: string) {
    if (!datasetId || !specId) return;
    setBusy(true);
    setError('');
    try {
      const result = await flowJson<CalcGridResponse>(`/datasets/${datasetId}/tables/calc-grid`, {
        method: 'POST',
        body: JSON.stringify({ from_spec_id: specId }),
      });
      if (result.ok === false) {
        setError(result.error || 'This table could not be built.');
        return;
      }
      setState(result);
      setInputs(result.inputs || {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This table could not be built.');
    } finally {
      setBusy(false);
    }
  }

  function commit(ref: string, raw: string) {
    if (String(inputs[ref] ?? '') === raw) return;
    const next = { ...inputs };
    if (raw === '') delete next[ref];
    else next[ref] = raw;
    setInputs(next);
    void evaluate(next);
  }

  const selection: CalcSelection = normalizeSelection(anchor, focus);

  async function fill(direction: 'down' | 'right') {
    const requests = fillRequests(selection, direction);
    if (!requests.length) return;
    let current = inputs;
    for (const request of requests) {
      current = await evaluate(current, request);
    }
  }

  const canFillDown = fillRequests(selection, 'down').length > 0;
  const canFillRight = fillRequests(selection, 'right').length > 0;
  const results = state?.results;
  const problems = calcProblems(results, inputs);
  const focusRef = calcRef(focus.row, focus.column);
  const focusRaw = String(inputs[focusRef] ?? '');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="tools-dialog calc-dialog flow-modal"
        aria-describedby="calc-grid-copy"
      >
        <div className="tidy-dialog-head flow-modal-head">
          <DialogTitle className="tidy-dialog-title">Calculation grid</DialogTitle>
          {tables.length ? (
            <label className="calc-dialog-start">
              <span>Start from</span>
              <ChoiceSelect
                value=""
                aria-label="Start from a table"
                onValueChange={next => void startFrom(next)}
                options={[
                  { value: '', label: 'An empty grid' },
                  ...tables.map(table => ({
                    value: table.id,
                    label: tablePickerLabel(table),
                  })),
                ]}
              />
            </label>
          ) : null}
        </div>
        <div className="flow-modal-body tools-dialog-body">
          <DialogDescription id="calc-grid-copy" className="tidy-dialog-copy">
            Type numbers or formulas that start with =. Select cells down a column or across a row,
            then use Fill down or Fill right to copy the first cell along.
          </DialogDescription>

          <div className="calc-dialog-bar">
            <span className="calc-dialog-ref" aria-label="Selected cell">
              {focusRef}
            </span>
            <Input
              className="calc-dialog-formula"
              aria-label="Formula or value"
              value={edit && edit.ref === focusRef ? edit.text : focusRaw}
              onChange={event => setEdit({ ref: focusRef, text: event.target.value })}
              onBlur={() => {
                if (!edit) return;
                const pending = edit;
                setEdit(null);
                commit(pending.ref, pending.text);
              }}
              onKeyDown={event => {
                if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
                if (event.key === 'Escape') setEdit(null);
              }}
            />
            <ChoiceSelect
              className="calc-dialog-functions"
              aria-label="Add a function"
              value=""
              searchable={false}
              options={[
                { value: '', label: 'Function' },
                ...(state?.functions || []).map(name => ({ value: name, label: name })),
              ]}
              onValueChange={name => {
                if (!name) return;
                const compact = name.replace(/\s+/g, '');
                const many = selection.r1 !== selection.r2 || selection.c1 !== selection.c2;
                const range = many
                  ? `${calcRef(selection.r1, selection.c1)}:${calcRef(selection.r2, selection.c2)}`
                  : '';
                const text = `=${compact}(${range})`;
                // A selected run of cells fills the brackets and the answer goes in the next
                // empty cell beside or below it; otherwise the person finishes the formula.
                const beside =
                  selection.c2 + 1 < CALC_COLUMNS ? calcRef(selection.r1, selection.c2 + 1) : '';
                const below =
                  selection.r2 + 1 < CALC_ROWS ? calcRef(selection.r2 + 1, selection.c1) : '';
                const spot = [beside, below].find(ref => ref && String(inputs[ref] ?? '') === '');
                if (many && spot) commit(spot, text);
                else setEdit({ ref: focusRef, text: many ? `=${compact}()` : text });
              }}
            />
          </div>

          <div className="calc-dialog-grid" aria-busy={busy}>
            <table role="grid" aria-label="Calculation grid">
              <thead>
                <tr>
                  <th scope="col" className="calc-dialog-corner" />
                  {Array.from({ length: CALC_COLUMNS }, (_, c) => (
                    <th key={c} scope="col">
                      {calcColumnLetters(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: CALC_ROWS }, (_, r) => (
                  <tr key={r}>
                    <th scope="row">{r + 1}</th>
                    {Array.from({ length: CALC_COLUMNS }, (_, c) => {
                      const ref = calcRef(r, c);
                      const raw = String(inputs[ref] ?? '');
                      const selected =
                        r >= selection.r1 &&
                        r <= selection.r2 &&
                        c >= selection.c1 &&
                        c <= selection.c2;
                      const isFocus = r === focus.row && c === focus.column;
                      const shown = calcDisplay(results?.[ref], raw);
                      const bad = Boolean(results?.[ref]?.error);
                      return (
                        <td
                          key={ref}
                          role="gridcell"
                          tabIndex={isFocus ? 0 : -1}
                          aria-selected={selected}
                          data-selected={selected || undefined}
                          data-focus={isFocus || undefined}
                          data-bad={bad || undefined}
                          onMouseDown={event => {
                            if (event.shiftKey) setFocus({ row: r, column: c });
                            else {
                              setAnchor({ row: r, column: c });
                              setFocus({ row: r, column: c });
                            }
                          }}
                          onKeyDown={event => {
                            const move = (dr: number, dc: number) => {
                              const row = Math.max(0, Math.min(CALC_ROWS - 1, r + dr));
                              const column = Math.max(0, Math.min(CALC_COLUMNS - 1, c + dc));
                              setAnchor({ row, column });
                              setFocus({ row, column });
                              event.preventDefault();
                            };
                            if (event.key === 'ArrowDown') move(1, 0);
                            else if (event.key === 'ArrowUp') move(-1, 0);
                            else if (event.key === 'ArrowLeft') move(0, -1);
                            else if (event.key === 'ArrowRight') move(0, 1);
                            else if (event.key === 'Delete' || event.key === 'Backspace') {
                              commit(ref, '');
                              event.preventDefault();
                            } else if (event.key === 'Enter') {
                              document
                                .querySelector<HTMLInputElement>('.calc-dialog-formula')
                                ?.focus();
                              event.preventDefault();
                            }
                          }}
                        >
                          {shown}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {problems.map(problem => (
            <p key={problem} className="tools-dialog-note" data-warn="true">
              {problem}
            </p>
          ))}
          {error ? <p className="tidy-dialog-error">{error}</p> : null}
        </div>

        <div className="tidy-dialog-foot flow-modal-foot">
          <Button
            type="button"
            className="tidy-dialog-secondary"
            disabled={busy || !canFillRight}
            onClick={() => void fill('right')}
          >
            Fill right
          </Button>
          <Button
            type="button"
            className="tidy-dialog-secondary"
            disabled={busy || !canFillDown}
            onClick={() => void fill('down')}
          >
            Fill down
          </Button>
          <Button
            type="button"
            className="tidy-dialog-secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(calcText(inputs, results)).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy as text'}
          </Button>
          <Button
            type="button"
            className="tidy-dialog-primary"
            disabled={!Object.keys(inputs).length}
            onClick={() => {
              // Place the grid on the Report page the person is working from: stash
              // the text so Report → Insert → Calculation grid (or a reload) can show it,
              // and navigate to Report with the payload.
              try {
                const text = calcText(inputs, results);
                if (typeof window !== 'undefined') {
                  window.sessionStorage.setItem(
                    'tensr.calcGrid.placeOnReport',
                    JSON.stringify({ text, at: Date.now() })
                  );
                }
              } catch {
                /* ignore storage failures — still close so the person can paste */
              }
              onPlacedOnReport?.();
            }}
          >
            Add to report
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
