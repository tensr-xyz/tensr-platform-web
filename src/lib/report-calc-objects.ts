/**
 * Live calculation objects on a Report page (TEN-164 C6).
 * Sum / Average / Count / Max / Min / Divide / Any of bound to table cells;
 * refreshLiveText re-reads the live (filtered) book so the number updates.
 */

export type CalcFn =
  | 'any_of'
  | 'none_of'
  | 'average'
  | 'count'
  | 'sum'
  | 'max'
  | 'min'
  | 'divide'
  | 'multiply'
  | 'subtract'
  | 'sd'
  | 'variance';

export type CalcCellRef = { rowKey: string; colKey: string };

export const CALC_OBJECT_OPTIONS: { id: CalcFn; label: string }[] = [
  { id: 'any_of', label: 'Any of' },
  { id: 'average', label: 'Average' },
  { id: 'count', label: 'Count' },
  { id: 'sum', label: 'Sum' },
  { id: 'max', label: 'Max' },
  { id: 'min', label: 'Min' },
  { id: 'divide', label: 'Divide' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'subtract', label: 'Subtract' },
  { id: 'sd', label: 'Standard deviation' },
  { id: 'variance', label: 'Variance' },
  { id: 'none_of', label: 'None of' },
];

export function calcFnLabel(fn: string | null | undefined): string {
  const hit = CALC_OBJECT_OPTIONS.find(item => item.id === fn);
  return hit?.label || 'Calculation';
}

function matchKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase();
}

function asNumber(raw: unknown): number | null {
  if (raw == null || typeof raw === 'boolean') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function cellNumber(
  cell: Record<string, unknown> | null | undefined,
  stat?: string | null
): number | null {
  if (!cell) return null;
  const order = [stat, 'percent', 'mean', 'count', 'entered_value', 'sd'].filter(
    Boolean
  ) as string[];
  const seen = new Set<string>();
  for (const key of order) {
    if (seen.has(key)) continue;
    seen.add(key);
    const n = asNumber(cell[key]);
    if (n != null) return n;
  }
  return null;
}

export function findBookCell(
  book: unknown,
  rowKey: string | null | undefined,
  colKey: string | null | undefined
): Record<string, unknown> | null {
  if (!book || typeof book !== 'object') return null;
  const source = book as Record<string, unknown>;
  const wantRow = matchKey(rowKey);
  const wantCol = matchKey(colKey);
  if (!wantRow || !wantCol) return null;
  const columns = Array.isArray(source.banner_columns) ? source.banner_columns : [];
  let colId = '';
  for (const col of columns) {
    if (!col || typeof col !== 'object') continue;
    const item = col as Record<string, unknown>;
    if (matchKey(item.label) === wantCol || matchKey(item.id) === wantCol) {
      colId = String(item.id || '');
      break;
    }
  }
  if (!colId) return null;
  const rows = Array.isArray(source.rows) ? source.rows : [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    if (matchKey(item.label) !== wantRow && matchKey(item.id) !== wantRow) continue;
    const cells = Array.isArray(item.cells) ? item.cells : [];
    for (const cell of cells) {
      if (!cell || typeof cell !== 'object') continue;
      const entry = cell as Record<string, unknown>;
      if (String(entry.banner_id || '') === colId) return entry;
    }
  }
  return null;
}

export function evaluateCalcFn(
  fn: string,
  values: Array<number | null | undefined>
): number | null {
  const key = String(fn || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const numbers = values.map(asNumber).filter((n): n is number => n != null);
  if (key === 'count') return numbers.length;
  if (key === 'any_of' || key === 'any') return numbers.some(n => n !== 0) ? 1 : 0;
  if (key === 'none_of' || key === 'none') return numbers.some(n => n !== 0) ? 0 : 1;
  if (!numbers.length) return null;
  if (key === 'sum') return numbers.reduce((a, b) => a + b, 0);
  if (key === 'average') return numbers.reduce((a, b) => a + b, 0) / numbers.length;
  if (key === 'max') return Math.max(...numbers);
  if (key === 'min') return Math.min(...numbers);
  if (key === 'multiply') return numbers.reduce((a, b) => a * b, 1);
  if (key === 'divide') {
    if (numbers.length < 2 || numbers[1] === 0) return null;
    return numbers[0]! / numbers[1]!;
  }
  if (key === 'subtract') {
    if (numbers.length < 2) return null;
    return numbers[0]! - numbers[1]!;
  }
  if (key === 'sd' || key === 'stdev' || key === 'standard_deviation') {
    if (numbers.length < 2) return null;
    const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
    const variance = numbers.reduce((a, b) => a + (b - mean) ** 2, 0) / numbers.length;
    return Math.sqrt(variance);
  }
  if (key === 'variance') {
    if (numbers.length < 2) return null;
    const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
    return numbers.reduce((a, b) => a + (b - mean) ** 2, 0) / numbers.length;
  }
  return null;
}

export function formatCalcResult(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
  return String(Number(value.toFixed(1)));
}

/** Encode cell refs into the binding template field (JSON array). */
export function encodeCalcCells(cells: CalcCellRef[]): string {
  return JSON.stringify(
    cells.map(cell => ({
      row_key: cell.rowKey,
      col_key: cell.colKey,
    }))
  );
}

export function decodeCalcCells(raw: string | null | undefined): CalcCellRef[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(item => {
        if (!item || typeof item !== 'object') return null;
        const rowKey = String(
          (item as { row_key?: string; rowKey?: string }).row_key ||
            (item as { rowKey?: string }).rowKey ||
            ''
        ).trim();
        const colKey = String(
          (item as { col_key?: string; colKey?: string }).col_key ||
            (item as { colKey?: string }).colKey ||
            ''
        ).trim();
        if (!rowKey || !colKey) return null;
        return { rowKey, colKey };
      })
      .filter((item): item is CalcCellRef => Boolean(item));
  } catch {
    return [];
  }
}

export function resolveCalcOnBook(
  book: unknown,
  options: { fn: string; cells: CalcCellRef[]; stat?: string | null }
): string {
  const values = options.cells.map(cell =>
    cellNumber(findBookCell(book, cell.rowKey, cell.colKey), options.stat)
  );
  return formatCalcResult(evaluateCalcFn(options.fn, values));
}

/** Binding payload for a live calculation text object on a Report page. */
export function calcBindingPayload(options: {
  fn: CalcFn | string;
  cells: CalcCellRef[];
  sourceObjectId?: string | null;
  runId?: string | null;
  pinId?: string | null;
  tableSpecId?: string | null;
  prefix?: string;
  suffix?: string;
}): Record<string, unknown> {
  return {
    kind: 'calc',
    stat: String(options.fn || 'sum')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_'),
    template: encodeCalcCells(options.cells),
    source_object_id: options.sourceObjectId || null,
    run_id: options.runId || null,
    pin_id: options.pinId || null,
    table_spec_id: options.tableSpecId || null,
    prefix: options.prefix || '',
    suffix: options.suffix || '',
  };
}

/** Read every numeric cell of a book as calc refs (row label × column label). */
export function calcCellsFromBook(book: unknown, limit = 3): CalcCellRef[] {
  if (!book || typeof book !== 'object') return [];
  const source = book as Record<string, unknown>;
  const columns = (Array.isArray(source.banner_columns) ? source.banner_columns : [])
    .filter((col): col is Record<string, unknown> => Boolean(col) && typeof col === 'object')
    .map(col => String(col.label || col.id || '').trim())
    .filter(Boolean);
  const rows = (Array.isArray(source.rows) ? source.rows : []).filter(
    (row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object'
  );
  const out: CalcCellRef[] = [];
  for (const row of rows) {
    const kind = String(row.kind || '');
    if (kind === 'header' || kind === 'base' || kind === 'net') continue;
    const rowKey = String(row.label || row.id || '').trim();
    if (!rowKey) continue;
    for (const colKey of columns) {
      if (matchKey(colKey) === 'total' && columns.length > 1) continue;
      out.push({ rowKey, colKey });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
