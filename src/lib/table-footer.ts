/**
 * Q018 client-facing table footers (TEN-147 C6).
 * Mirrors app/table_footer.py so Tables and Report share the same lines.
 */

export type FooterSmallBase = { label: string; n: number; threshold?: number };

export type TableFooterExtras = {
  smallestBase: FooterSmallBase | null;
  smallBaseColumns: FooterSmallBase[];
  smallBaseThreshold: number | null;
  columnsCompared: string[];
  questionWording: string;
  customNote: string;
};

export function formatFooterCount(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Math.round(number).toLocaleString('en-GB');
}

export function clientMethodsNotes(notes: unknown): string[] {
  if (!Array.isArray(notes)) return [];
  const out: string[] = [];
  for (const raw of notes) {
    if (typeof raw !== 'string') continue;
    const line = raw.trim();
    // Client footers never compare Tensr to Displayr (TEN-147 C6).
    if (!line || line.toLowerCase().includes('displayr')) continue;
    if (!out.includes(line)) out.push(line);
  }
  return out;
}

function bannerLabel(column: Record<string, unknown>): string {
  return String(column.label || column.name || column.id || '').trim();
}

function bannerColumnBase(column: Record<string, unknown>): number | null {
  const bases =
    column.bases && typeof column.bases === 'object'
      ? (column.bases as Record<string, unknown>)
      : {};
  const columnBase =
    bases.column && typeof bases.column === 'object'
      ? (bases.column as Record<string, unknown>)
      : {};
  for (const key of ['unweighted_n', 'n', 'weighted_n'] as const) {
    const raw = columnBase[key] ?? (key === 'unweighted_n' ? column.unweighted_n : undefined);
    const number = Number(raw);
    if (Number.isFinite(number)) return Math.round(number);
  }
  return null;
}

export function columnBasesFromBook(book: Record<string, unknown>): Array<[string, number]> {
  const found: Array<[string, number]> = [];
  for (const raw of (book.banner_columns as unknown[]) || []) {
    if (!raw || typeof raw !== 'object') continue;
    const column = raw as Record<string, unknown>;
    if (String(column.id || '').toLowerCase() === 'total') continue;
    if (['net', 'summary'].includes(String(column.kind || ''))) continue;
    const label = bannerLabel(column);
    const count = bannerColumnBase(column);
    // Empty leaves (n=0 / missing) are not a "smallest" or "low" base for clients.
    if (!label || count == null || count <= 0) continue;
    found.push([label, count]);
  }
  return found;
}

function thresholdOf(book: Record<string, unknown>, explicit?: number | null): number {
  if (explicit != null && Number.isFinite(explicit)) return Math.max(1, Math.round(explicit));
  const rules =
    book.base_rules && typeof book.base_rules === 'object'
      ? (book.base_rules as Record<string, unknown>)
      : {};
  const spec =
    book.spec && typeof book.spec === 'object' ? (book.spec as Record<string, unknown>) : {};
  const raw = rules.min_base ?? spec.low_base_threshold ?? 30;
  const number = Number(raw);
  return Number.isFinite(number) ? Math.max(1, Math.round(number)) : 30;
}

function columnsComparedFromBook(book: Record<string, unknown>): string[] {
  const banners = ((book.banner_columns as unknown[]) || []).filter(
    (raw): raw is Record<string, unknown> =>
      !!raw &&
      typeof raw === 'object' &&
      String((raw as Record<string, unknown>).id || '').toLowerCase() !== 'total' &&
      !['net', 'summary'].includes(String((raw as Record<string, unknown>).kind || ''))
  );
  const byId = new Map(banners.map(column => [String(column.id || ''), bannerLabel(column)]));
  const labels: string[] = [];
  const seen = new Set<string>();
  const add = (label: string) => {
    const text = String(label || '').trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    labels.push(text);
  };
  const testsRaw = book.tests;
  const items: unknown[] = Array.isArray(testsRaw)
    ? testsRaw
    : testsRaw &&
        typeof testsRaw === 'object' &&
        Array.isArray((testsRaw as { items?: unknown }).items)
      ? (testsRaw as { items: unknown[] }).items
      : [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const test = raw as Record<string, unknown>;
    for (const key of ['left', 'right'] as const) {
      const token = String(test[key] || '');
      if (token.toLowerCase() === 'total') continue;
      add(byId.get(token) || token);
    }
  }
  if (labels.length) return labels;
  const display = String(book.significance_display || '')
    .trim()
    .toLowerCase();
  if (!display || display === 'none' || display === 'off') return [];
  for (const column of banners) add(bannerLabel(column));
  return labels;
}

function questionWordingFromBook(book: Record<string, unknown>): string {
  const stamped = String(book.question_wording || '').trim();
  if (stamped) return stamped;
  const footer =
    book.footer && typeof book.footer === 'object'
      ? (book.footer as Record<string, unknown>)
      : null;
  const fromFooter = String(footer?.question_wording || '').trim();
  if (fromFooter) return fromFooter;
  const meta =
    book.column_metadata && typeof book.column_metadata === 'object'
      ? (book.column_metadata as Record<string, Record<string, unknown>>)
      : {};
  const stubColumns: string[] = [];
  for (const raw of (book.stubs as unknown[]) || []) {
    if (raw && typeof raw === 'object' && (raw as { column?: unknown }).column) {
      stubColumns.push(String((raw as { column: unknown }).column));
    }
  }
  const spec =
    book.spec && typeof book.spec === 'object' ? (book.spec as Record<string, unknown>) : {};
  for (const raw of (spec.stubs as unknown[]) || []) {
    if (raw && typeof raw === 'object' && (raw as { column?: unknown }).column) {
      stubColumns.push(String((raw as { column: unknown }).column));
    }
  }
  for (const column of stubColumns) {
    const info = meta[column];
    if (!info || typeof info !== 'object') continue;
    for (const key of ['question', 'question_text'] as const) {
      const text = String(info[key] || '').trim();
      if (text) return text;
    }
    const label = String(info.label || '').trim();
    if (label && (label.includes('?') || label.split(/\s+/).length >= 4)) return label;
  }
  return '';
}

function customNoteFromBook(book: Record<string, unknown>, explicit?: string | null): string {
  if (explicit != null) return String(explicit).trim();
  for (const key of ['custom_note', 'table_note', 'note'] as const) {
    const text = String(book[key] || '').trim();
    if (text) return text;
  }
  const footer =
    book.footer && typeof book.footer === 'object'
      ? (book.footer as Record<string, unknown>)
      : null;
  return String(footer?.custom_note || '').trim();
}

/** Structured Q018 parts; prefers engine-stamped `footer` when present. */
export function tableFooterExtras(
  book: Record<string, unknown> | null | undefined,
  options?: { customNote?: string | null; lowBaseThreshold?: number | null }
): TableFooterExtras {
  if (!book || typeof book !== 'object') {
    return {
      smallestBase: null,
      smallBaseColumns: [],
      smallBaseThreshold: null,
      columnsCompared: [],
      questionWording: '',
      customNote: String(options?.customNote || '').trim(),
    };
  }
  const stamped =
    book.footer && typeof book.footer === 'object'
      ? (book.footer as Record<string, unknown>)
      : null;
  if (stamped) {
    const smallestRaw =
      stamped.smallest_base && typeof stamped.smallest_base === 'object'
        ? (stamped.smallest_base as Record<string, unknown>)
        : null;
    const smallest =
      smallestRaw && smallestRaw.label != null && smallestRaw.n != null
        ? { label: String(smallestRaw.label), n: Number(smallestRaw.n) }
        : null;
    const flagged = Array.isArray(stamped.small_base_columns)
      ? stamped.small_base_columns
          .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
          .map(item => ({
            label: String(item.label || ''),
            n: Number(item.n),
            threshold: item.threshold != null ? Number(item.threshold) : undefined,
          }))
          .filter(item => item.label && Number.isFinite(item.n))
      : [];
    return {
      smallestBase: smallest && Number.isFinite(smallest.n) ? smallest : null,
      smallBaseColumns: flagged,
      smallBaseThreshold:
        stamped.small_base_threshold != null
          ? Number(stamped.small_base_threshold)
          : (flagged[0]?.threshold ?? null),
      columnsCompared: Array.isArray(stamped.columns_compared)
        ? stamped.columns_compared.map(item => String(item || '').trim()).filter(Boolean)
        : [],
      questionWording: String(stamped.question_wording || book.question_wording || '').trim(),
      customNote: customNoteFromBook(book, options?.customNote),
    };
  }
  const bases = columnBasesFromBook(book);
  const mark = thresholdOf(book, options?.lowBaseThreshold);
  const smallest =
    bases.length > 0
      ? (() => {
          const [label, n] = [...bases].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];
          return { label, n };
        })()
      : null;
  const flagged = bases
    .filter(([, n]) => n < mark)
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([label, n]) => ({ label, n, threshold: mark }));
  return {
    smallestBase: smallest,
    smallBaseColumns: flagged,
    smallBaseThreshold: flagged.length ? mark : null,
    columnsCompared: columnsComparedFromBook(book),
    questionWording: questionWordingFromBook(book),
    customNote: customNoteFromBook(book, options?.customNote),
  };
}

export function tableFooterNoteLines(
  extras: TableFooterExtras,
  options?: { stampedNotes?: unknown }
): string[] {
  if (Array.isArray(options?.stampedNotes) && options.stampedNotes.length) {
    return options.stampedNotes
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map(item => item.trim());
  }
  const lines: string[] = [];
  if (extras.smallestBase) {
    lines.push(
      `Smallest base: ${extras.smallestBase.label} (n = ${formatFooterCount(extras.smallestBase.n)})`
    );
  }
  if (extras.smallBaseColumns.length) {
    const names = extras.smallBaseColumns.map(item => item.label).join(', ');
    const mark = extras.smallBaseThreshold ?? extras.smallBaseColumns[0]?.threshold ?? 30;
    lines.push(`Low base: ${names} (under ${formatFooterCount(mark)}).`);
  }
  if (extras.columnsCompared.length) {
    lines.push(`Columns compared: ${extras.columnsCompared.join(', ')}.`);
  }
  if (extras.questionWording) lines.push(`Question: ${extras.questionWording}`);
  if (extras.customNote) lines.push(extras.customNote);
  return lines;
}
