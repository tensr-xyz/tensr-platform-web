'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { flowJson } from '@/lib/flow-api';
import {
  TOOL_TABS,
  type ToolGrid,
  type ToolOperation,
  gridToCsv,
  gridToText,
  pickPrompt,
  pickedPosition,
  selectableLabels,
  tablePickerLabel,
  ticked,
  togglePicked,
  toolReady,
  toolRequestBody,
  toolTab,
} from '@/lib/table-tools';

export type ToolTable = { id: string; label: string; number?: number | null };

function saveText(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Tables screen overlay: combine, merge, select from, or stack saved tables (TEN-164 artboard). */
export function TableToolsDialog({
  datasetId,
  tables,
  open,
  onOpenChange,
  onSaved,
}: {
  datasetId?: string;
  tables: ToolTable[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fired after Save as new table so the Tables list can reload. */
  onSaved?: (result: { specId: string; tableNumber?: number; title: string }) => void;
}) {
  const [operation, setOperation] = useState<ToolOperation>('combine');
  const [picked, setPicked] = useState<string[]>([]);
  const [grid, setGrid] = useState<ToolGrid | null>(null);
  const [fullGrid, setFullGrid] = useState<ToolGrid | null>(null);
  const [rowsOff, setRowsOff] = useState<string[]>([]);
  const [columnsOff, setColumnsOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failedNotes, setFailedNotes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState('');
  const runId = useRef(0);

  useEffect(() => {
    if (!open) return;
    setPicked([]);
    setGrid(null);
    setFullGrid(null);
    setRowsOff([]);
    setColumnsOff([]);
    setError('');
    setFailedNotes([]);
  }, [open]);

  const tab = toolTab(operation);
  const pickable = useMemo(() => uniqueTables(tables), [tables]);
  const ready = toolReady(operation, picked.length);
  const labels = useMemo(() => selectableLabels(fullGrid), [fullGrid]);

  function reset(next: ToolOperation) {
    setOperation(next);
    setPicked(current => (toolTab(next).single ? current.slice(0, 1) : current));
    setGrid(null);
    setFullGrid(null);
    setRowsOff([]);
    setColumnsOff([]);
    setError('');
    setFailedNotes([]);
  }

  async function run(
    specIds: string[],
    options: { rowLabels?: string[]; columnLabels?: string[]; save?: boolean } = {},
    keepFull = false
  ) {
    if (!datasetId || !toolReady(operation, specIds.length)) return;
    const mine = ++runId.current;
    setBusy(true);
    setError('');
    setFailedNotes([]);
    setToast('');
    try {
      const result = await flowJson<ToolGrid>(`/datasets/${datasetId}/tables/tools`, {
        method: 'POST',
        body: toolRequestBody(operation, specIds, options),
      });
      if (mine !== runId.current) return;
      if (result.ok === false) {
        setGrid(null);
        setError(result.error || 'Could not build this table.');
        setFailedNotes(result.notes || []);
        return;
      }
      setGrid(result);
      if (!keepFull) setFullGrid(operation === 'select' ? result : null);
      if (options.save && result.saved && result.spec_id) {
        const n = Number(result.table_number);
        const title = String(result.title || 'Saved table');
        const note =
          Number.isFinite(n) && n > 0
            ? `Saved as T${Math.floor(n)} · ${title}`
            : `Saved as ${title}`;
        setToast(note);
        onSaved?.({
          specId: result.spec_id,
          tableNumber: Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined,
          title,
        });
      }
    } catch (err) {
      if (mine !== runId.current) return;
      setGrid(null);
      setError(err instanceof Error ? err.message : 'Could not build this table.');
    } finally {
      if (mine === runId.current) setBusy(false);
    }
  }

  function pick(id: string) {
    const next = togglePicked(picked, id, tab.single);
    setPicked(next);
    setGrid(null);
    setFullGrid(null);
    setRowsOff([]);
    setColumnsOff([]);
    setError('');
    setFailedNotes([]);
    // Select and stack show their result as soon as a table is picked.
    if (tab.single && next.length) void run(next);
  }

  function toggleLabel(kind: 'row' | 'column', label: string) {
    const rows = kind === 'row' ? toggled(rowsOff, label) : rowsOff;
    const columns = kind === 'column' ? toggled(columnsOff, label) : columnsOff;
    setRowsOff(rows);
    setColumnsOff(columns);
    void run(
      picked,
      { rowLabels: ticked(labels.rows, rows), columnLabels: ticked(labels.columns, columns) },
      true
    );
  }

  const rows = grid?.rows || [];
  const columns = grid?.columns || [];
  const prompt = pickPrompt(operation, picked.length);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="tools-dialog flow-modal" aria-describedby="table-tools-copy">
        <div className="tidy-dialog-head flow-modal-head">
          <DialogTitle className="tidy-dialog-title">Table tools</DialogTitle>
          <span className="tidy-dialog-count">
            {pickable.length} {pickable.length === 1 ? 'table' : 'tables'}
          </span>
        </div>
        <div className="flow-modal-body tools-dialog-body">
          <div className="tidy-dialog-modes" role="group" aria-label="What to do">
            {TOOL_TABS.map(item => (
              <Button
                key={item.value}
                type="button"
                className="tidy-dialog-mode"
                data-active={operation === item.value}
                aria-pressed={operation === item.value}
                onClick={() => reset(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <DialogDescription id="table-tools-copy" className="tidy-dialog-copy">
            {tab.hint}
          </DialogDescription>

          <ul className="tools-dialog-pick" aria-label="Tables">
            {pickable.map(table => {
              const position = pickedPosition(picked, table.id);
              return (
                <li key={table.id}>
                  <label>
                    <Checkbox
                      checked={Boolean(position)}
                      onCheckedChange={() => pick(table.id)}
                      aria-label={table.label}
                    />
                    <span className="tools-dialog-pick-label">{tablePickerLabel(table)}</span>
                    <span className="tools-dialog-pick-n">{tab.single ? '' : position}</span>
                  </label>
                </li>
              );
            })}
            {!pickable.length ? <li className="tidy-dialog-empty">No saved tables yet.</li> : null}
          </ul>

          {operation === 'select' && labels.columns.length ? (
            <div className="tools-dialog-select">
              <fieldset>
                <legend>Rows</legend>
                {labels.rows.map(label => (
                  <label key={`r-${label}`}>
                    <Checkbox
                      checked={!rowsOff.includes(label)}
                      onCheckedChange={() => toggleLabel('row', label)}
                      aria-label={label}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Columns</legend>
                {labels.columns.map(label => (
                  <label key={`c-${label}`}>
                    <Checkbox
                      checked={!columnsOff.includes(label)}
                      onCheckedChange={() => toggleLabel('column', label)}
                      aria-label={label}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </fieldset>
            </div>
          ) : null}

          {grid && rows.length ? (
            <div className="tools-dialog-grid" aria-busy={busy}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{grid.title || 'Table'}</th>
                    {columns.map((label, index) => (
                      <th key={`${label}-${index}`} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={`${row.label}-${index}`} data-kind={row.kind}>
                      <th scope="row">{row.label}</th>
                      {row.values.map((value, at) => (
                        <td key={at}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {(grid?.notes || []).map(note => (
            <p key={note} className="tools-dialog-note">
              {note}
            </p>
          ))}
          {toast ? (
            <p className="tools-dialog-note" role="status">
              {toast}
            </p>
          ) : null}
          {!grid && !error && !busy && prompt ? (
            <p className="tools-dialog-note">{prompt}</p>
          ) : null}
          {error ? <p className="tidy-dialog-error">{error}</p> : null}
          {error
            ? failedNotes.map(note => (
                <p key={note} className="tools-dialog-note" data-warn="true">
                  {note}
                </p>
              ))
            : null}
        </div>

        <div className="tidy-dialog-foot flow-modal-foot">
          <Button
            type="button"
            className="tidy-dialog-secondary"
            disabled={!grid || !rows.length}
            onClick={() => {
              if (!grid) return;
              void navigator.clipboard?.writeText(gridToText(grid)).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy as text'}
          </Button>
          <Button
            type="button"
            className="tidy-dialog-secondary"
            disabled={!grid || !rows.length}
            onClick={() => {
              if (grid) saveText(`${grid.title || 'table'}.csv`, gridToCsv(grid), 'text/csv');
            }}
          >
            Download CSV
          </Button>
          {!tab.single ? (
            <Button
              type="button"
              className="tidy-dialog-secondary"
              disabled={busy || !ready}
              onClick={() => void run(picked)}
            >
              {busy && !grid ? 'Working…' : 'Preview'}
            </Button>
          ) : null}
          <Button
            type="button"
            className="tidy-dialog-primary"
            disabled={busy || !ready}
            onClick={() =>
              void run(
                picked,
                {
                  save: true,
                  ...(operation === 'select'
                    ? {
                        rowLabels: ticked(labels.rows, rowsOff),
                        columnLabels: ticked(labels.columns, columnsOff),
                      }
                    : {}),
                },
                operation === 'select'
              )
            }
          >
            {busy ? 'Saving…' : 'Save as new table'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** One row per saved table, even if the list hands over the same table twice. */
function uniqueTables(tables: ToolTable[]): ToolTable[] {
  const seen = new Set<string>();
  return tables.filter(table => {
    if (!table.id || seen.has(table.id)) return false;
    seen.add(table.id);
    return true;
  });
}

function toggled(list: string[], label: string): string[] {
  return list.includes(label) ? list.filter(item => item !== label) : [...list, label];
}
