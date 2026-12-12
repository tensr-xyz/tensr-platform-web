/** Table tools (Tables screen): combine, merge, select, stack by year, and the calculation grid. */

export type ToolOperation = 'combine' | 'merge' | 'select' | 'stack_by_year';

export type ToolTab = {
  value: ToolOperation;
  label: string;
  hint: string;
  /** Tables the job needs before it can run. */
  minTables: number;
  /** The job reads one table only. */
  single: boolean;
};

export const TOOL_TABS: ToolTab[] = [
  {
    value: 'combine',
    label: 'Combine',
    hint: 'Stack two or more tables into one, with a heading for each. Pick the tables in the order you want them.',
    minTables: 2,
    single: false,
  },
  {
    value: 'merge',
    label: 'Merge by labels',
    hint: 'Put tables side by side, lining up rows that have the same label.',
    minTables: 2,
    single: false,
  },
  {
    value: 'select',
    label: 'Select rows and columns',
    hint: 'Make a new table from some rows and columns of one table. Untick what you do not want.',
    minTables: 1,
    single: true,
  },
  {
    value: 'stack_by_year',
    label: 'Stack by year',
    hint: 'For a table with one row per month, quarter or date: one row per period and one column per year.',
    minTables: 1,
    single: true,
  },
];

export function toolTab(operation: ToolOperation): ToolTab {
  return TOOL_TABS.find(tab => tab.value === operation) || TOOL_TABS[0]!;
}

export type ToolGridRow = { label: string; kind: string; values: string[] };

export type ToolGrid = {
  ok?: boolean;
  error?: string;
  title?: string;
  columns?: string[];
  rows?: ToolGridRow[];
  notes?: string[];
  saved?: boolean;
  spec_id?: string;
  table_number?: number;
};

/** Add a table to the end of the pick list, or take it out. Order is the order picked. */
export function togglePicked(picked: string[], id: string, single = false): string[] {
  if (picked.includes(id)) return picked.filter(item => item !== id);
  return single ? [id] : [...picked, id];
}

/** Number shown beside a picked table, or empty when it is not picked. */
export function pickedPosition(picked: string[], id: string): string {
  const at = picked.indexOf(id);
  return at < 0 ? '' : String(at + 1);
}

export function toolReady(operation: ToolOperation, pickedCount: number): boolean {
  return pickedCount >= toolTab(operation).minTables;
}

export function pickPrompt(operation: ToolOperation, pickedCount: number): string {
  const tab = toolTab(operation);
  const missing = tab.minTables - pickedCount;
  if (missing <= 0) return '';
  if (tab.single) return 'Pick a table.';
  return missing === 1 && pickedCount > 0
    ? 'Pick one more table.'
    : `Pick at least ${tab.minTables} tables.`;
}

export function toolRequestBody(
  operation: ToolOperation,
  specIds: string[],
  options: {
    rowLabels?: string[];
    columnLabels?: string[];
    columnLabel?: string;
    save?: boolean;
    title?: string;
  } = {}
): string {
  const body: Record<string, unknown> = { operation, spec_ids: specIds };
  if (operation === 'select') {
    if (options.rowLabels) body.row_labels = options.rowLabels;
    if (options.columnLabels) body.column_labels = options.columnLabels;
  }
  if (operation === 'stack_by_year' && options.columnLabel) body.column_label = options.columnLabel;
  if (options.save) {
    body.save = true;
    if (options.title) body.title = options.title;
  }
  return JSON.stringify(body);
}

/** Label shown in Table tools / Calculation grid pickers: "T3 · Awareness". */
export function tablePickerLabel(table: {
  id?: string;
  label?: string;
  number?: number | null;
}): string {
  const name = String(table.label || table.id || 'Table').trim() || 'Table';
  const n = Number(table.number);
  if (Number.isFinite(n) && n > 0) return `T${Math.floor(n)} · ${name}`;
  return name;
}

function quoteCsv(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function gridLines(grid: ToolGrid): string[][] {
  const lines = [[grid.title || '', ...(grid.columns || [])]];
  for (const row of grid.rows || []) lines.push([row.label, ...row.values]);
  return lines;
}

export function gridToText(grid: ToolGrid): string {
  return gridLines(grid)
    .map(line => line.join('\t'))
    .join('\n');
}

export function gridToCsv(grid: ToolGrid): string {
  return gridLines(grid)
    .map(line => line.map(quoteCsv).join(','))
    .join('\r\n');
}

/** Row and column labels for the Select picker, taken from a table's full grid. */
export function selectableLabels(grid: ToolGrid | null): { rows: string[]; columns: string[] } {
  if (!grid?.ok) return { rows: [], columns: [] };
  return {
    rows: (grid.rows || []).filter(row => row.kind !== 'header').map(row => row.label),
    columns: grid.columns || [],
  };
}

/** Labels still ticked, or undefined when every one is ticked (nothing to filter). */
export function ticked(all: string[], off: string[]): string[] | undefined {
  const keep = all.filter(label => !off.includes(label));
  return keep.length === all.length ? undefined : keep;
}

// --- calculation grid ------------------------------------------------------

export const CALC_ROWS = 12;
export const CALC_COLUMNS = 8;

export type CalcCellResult = { value?: number | string | null; error?: string | null };

export type CalcGridResponse = {
  ok?: boolean;
  error?: string;
  title?: string;
  inputs?: Record<string, string | number | null>;
  results?: Record<string, CalcCellResult>;
  message?: string | null;
  functions?: string[];
};

export function calcColumnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function calcRef(row: number, column: number): string {
  return `${calcColumnLetters(column)}${row + 1}`;
}

export type CalcSelection = { r1: number; c1: number; r2: number; c2: number };

export function normalizeSelection(
  a: { row: number; column: number },
  b: { row: number; column: number }
): CalcSelection {
  return {
    r1: Math.min(a.row, b.row),
    c1: Math.min(a.column, b.column),
    r2: Math.max(a.row, b.row),
    c2: Math.max(a.column, b.column),
  };
}

export type CalcFill = { source: string; target: string };

/** One fill per column (down) or per row (right): the first cell of the run is the source. */
export function fillRequests(selection: CalcSelection, direction: 'down' | 'right'): CalcFill[] {
  const out: CalcFill[] = [];
  if (direction === 'down') {
    if (selection.r2 <= selection.r1) return out;
    for (let c = selection.c1; c <= selection.c2; c += 1) {
      out.push({
        source: calcRef(selection.r1, c),
        target: `${calcRef(selection.r1 + 1, c)}:${calcRef(selection.r2, c)}`,
      });
    }
    return out;
  }
  if (selection.c2 <= selection.c1) return out;
  for (let r = selection.r1; r <= selection.r2; r += 1) {
    out.push({
      source: calcRef(r, selection.c1),
      target: `${calcRef(r, selection.c1 + 1)}:${calcRef(r, selection.c2)}`,
    });
  }
  return out;
}

/** A computed value for the grid cell: numbers trimmed to 2 places, errors in words. */
export function calcDisplay(result: CalcCellResult | undefined, raw: string): string {
  if (!result) return raw;
  if (result.error) return 'Not a number';
  const value = result.value;
  if (value == null) return '';
  if (typeof value === 'number') return String(Math.round(value * 100) / 100);
  return String(value);
}

export function isFormula(raw: string): boolean {
  return raw.trim().startsWith('=');
}

/** Problems worth listing under the grid, one line per cell, with the cell's place. */
export function calcProblems(
  results: Record<string, CalcCellResult> | undefined,
  inputs: Record<string, string | number | null>
): string[] {
  const out: string[] = [];
  for (const [ref, result] of Object.entries(results || {})) {
    if (result.error && isFormula(String(inputs[ref] ?? ''))) out.push(`${ref}: ${result.error}`);
  }
  return out.slice(0, 5);
}

export function calcText(
  inputs: Record<string, string | number | null>,
  results: Record<string, CalcCellResult> | undefined,
  rows = CALC_ROWS,
  columns = CALC_COLUMNS
): string {
  let lastRow = -1;
  let lastColumn = -1;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      if (String(inputs[calcRef(r, c)] ?? '') !== '') {
        lastRow = Math.max(lastRow, r);
        lastColumn = Math.max(lastColumn, c);
      }
    }
  }
  const lines: string[] = [];
  for (let r = 0; r <= lastRow; r += 1) {
    const cells: string[] = [];
    for (let c = 0; c <= lastColumn; c += 1) {
      const ref = calcRef(r, c);
      cells.push(calcDisplay(results?.[ref], String(inputs[ref] ?? '')));
    }
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}
