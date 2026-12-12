import type { TableCheckReport } from '@/lib/dataset-data-ops';

/** Paper 10b · Check someone else's tables. Pure helpers for the report screen. */

export type CheckedTable = TableCheckReport['tables'][number];
export type CheckedCell = CheckedTable['cells'][number];

/** Files the check reads: workbook or CSV exports, a PowerPoint/PDF deck, a Word report. */
export const TABLE_CHECK_ACCEPT = '.xlsx,.xlsm,.xls,.csv,.tsv,.pptx,.pdf,.docx';
export const TABLE_CHECK_FILE_HELP =
  'An Excel or CSV table export from Displayr, Q, SPSS or WinCross, a PowerPoint or PDF deck, or a Word report.';

const CAUSE_SHORT: Record<string, string> = {
  weight_not_applied: 'weight not applied',
  weight_applied_unexpectedly: 'weighted where the data is unweighted',
  wrong_base: 'base differs',
  missing_counted: 'missing answers counted in',
  net_built_wrong: 'NET adds shares instead of counting people once',
  sig_settings: 'significance settings differ',
  row_percent_shown: 'shares are of the row, not the column',
  total_percent_shown: 'shares are of the whole table, not the column',
  rounding: 'rounding only',
  cant_tell: 'not matched to this data',
  differs: 'values differ',
};

const CAUSE_HEADLINE: Record<string, string> = {
  weight_not_applied: 'the weight was not applied',
  weight_applied_unexpectedly: 'the weight was applied to an unweighted table',
  wrong_base: 'the base is different',
  missing_counted: 'missing answers were counted in the base',
  net_built_wrong: 'the NET was built by adding shares',
  sig_settings: 'the significance settings differ',
  row_percent_shown: 'the shares are worked out across the row, not down the column',
  total_percent_shown: 'the shares are worked out on everyone in the table, not on each column',
  rounding: 'rounding',
  cant_tell: 'these cells could not be matched to this data',
  differs: 'no usual cause explains the gap',
};

/** The headline of the likely-cause box: a clause that follows “Likely cause:”. */
export function tableCauseHeadline(table: CheckedTable): string {
  return CAUSE_HEADLINE[tableTopCause(table)] || CAUSE_HEADLINE.differs;
}

export function causeShortLabel(cause: string): string {
  return CAUSE_SHORT[cause] || CAUSE_SHORT.differs;
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-GB');
}

export function formatShare(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export type TableCheckCard = {
  key: 'match' | 'differ' | 'cant_tell' | 'read';
  value: string;
  label: string;
  tone: 'good' | 'warn' | 'plain';
};

/** Tables with at least one cell that differs or cannot be matched. */
export function tablesNeedingALook(report: TableCheckReport): number[] {
  const out: number[] = [];
  report.tables.forEach((table, index) => {
    if (table.summary.differs > 0 || table.summary.cant_tell > 0) out.push(index);
  });
  return out;
}

export function tableCheckCards(report: TableCheckReport): TableCheckCard[] {
  const differing = report.tables.filter(table => table.summary.differs > 0).length;
  const unclear = report.summary.cant_tell;
  const quoted = report.summary.commentary_checked ?? 0;
  const flagged = report.summary.commentary_flagged ?? 0;
  return [
    {
      key: 'match',
      value: formatCount(report.summary.matched),
      label: 'cells match',
      tone: 'good',
    },
    {
      key: 'differ',
      value: formatCount(report.summary.differs),
      label:
        differing === 1 ? 'cells differ · in 1 table' : `cells differ · in ${differing} tables`,
      tone: report.summary.differs > 0 ? 'warn' : 'plain',
    },
    {
      key: 'cant_tell',
      value: formatCount(unclear),
      label: unclear > 0 ? "can't tell · not matched to this data" : "can't tell",
      tone: unclear > 0 ? 'warn' : 'plain',
    },
    {
      key: 'read',
      value: formatCount(report.n_tables),
      label: quoted
        ? `${report.n_tables === 1 ? 'table' : 'tables'} read · ${formatCount(quoted)} quoted ${
            quoted === 1 ? 'number' : 'numbers'
          }${flagged ? `, ${formatCount(flagged)} off` : ''}`
        : report.n_tables === 1
          ? 'table read'
          : 'tables read',
      tone: 'plain',
    },
  ];
}

/** The most common reason cells in this table differ. */
export function tableTopCause(table: CheckedTable): string {
  const counts = new Map<string, number>();
  for (const cell of table.cells || []) {
    if (cell.status !== 'differs' && cell.status !== 'cant_tell') continue;
    counts.set(cell.cause, (counts.get(cell.cause) || 0) + 1);
  }
  let best = '';
  let bestCount = 0;
  counts.forEach((count, cause) => {
    if (count > bestCount) {
      best = cause;
      bestCount = count;
    }
  });
  return best || (table.summary.differs > 0 ? 'differs' : 'cant_tell');
}

export function tableListLine(table: CheckedTable): string {
  const n = table.summary.differs + table.summary.cant_tell;
  const cells = n === 1 ? '1 cell' : `${formatCount(n)} cells`;
  const reason = table.reason ? table.reason : causeShortLabel(tableTopCause(table));
  return `${cells} · ${reason}`;
}

export function tableHeading(table: CheckedTable): string {
  const place = (table.location || '').trim();
  if (place && place !== table.title) return `${place} · ${table.title}`;
  return table.title;
}

export type CheckGridCell = {
  theirs: number | null;
  ours: number | null;
  raw: string;
  status: CheckedCell['status'];
};

export type CheckGrid = {
  banners: string[];
  /** A Base row is a count of people, whatever the table shows. */
  rows: Array<{
    label: string;
    statistic: CheckGrid['statistic'];
    cells: Array<CheckGridCell | null>;
  }>;
  statistic: 'percent' | 'mean' | 'count';
};

function pick(
  value: { percent?: number | null; mean?: number | null; count?: number | null } | null,
  statistic: CheckGrid['statistic']
): number | null {
  if (!value) return null;
  const found =
    statistic === 'mean' ? value.mean : statistic === 'count' ? value.count : value.percent;
  return found === undefined ? null : found;
}

/** A row that gives the base (how many people a column is out of), not a share. */
export function isBaseRowLabel(label: string): boolean {
  const text = label.trim().toLowerCase();
  if (/^(base|unweighted|effective|weighted base)(?![a-z])/.test(text)) return true;
  return text.length <= 30 && /\bbase\b|^n$|^sample size\b/.test(text);
}

/** Their numbers against ours, stub rows down and banner columns across, in the order the file had them. */
export function tableCheckGrid(table: CheckedTable): CheckGrid {
  const statistic: CheckGrid['statistic'] =
    table.statistic === 'column_mean' ? 'mean' : table.statistic === 'count' ? 'count' : 'percent';
  const banners: string[] = [];
  const stubs: string[] = [];
  const byKey = new Map<string, CheckedCell>();
  for (const cell of table.cells || []) {
    if (!banners.includes(cell.banner_label)) banners.push(cell.banner_label);
    if (!stubs.includes(cell.stub_label)) stubs.push(cell.stub_label);
    byKey.set(`${cell.stub_label}\u0000${cell.banner_label}`, cell);
  }
  return {
    banners,
    statistic,
    rows: stubs.map(label => {
      const rowStatistic: CheckGrid['statistic'] = isBaseRowLabel(label) ? 'count' : statistic;
      return {
        label,
        statistic: rowStatistic,
        cells: banners.map(banner => {
          const cell = byKey.get(`${label}\u0000${banner}`);
          if (!cell) return null;
          return {
            theirs: pick(cell.uploaded, rowStatistic),
            ours: pick(cell.expected, rowStatistic),
            raw: cell.uploaded?.raw ?? '',
            status: cell.status,
          };
        }),
      };
    }),
  };
}

export function formatGridValue(value: number | null, statistic: CheckGrid['statistic']): string {
  if (value === null) return '—';
  if (statistic === 'percent') return formatShare(value, 0);
  if (statistic === 'mean') return value.toFixed(2);
  return formatCount(Math.round(value));
}

/** Why the table is off, in plain words, from what the cells show. */
export function tableCauseExplanation(table: CheckedTable, report: TableCheckReport): string {
  const cause = tableTopCause(table);
  const others = new Set(
    report.tables
      .filter(item => item !== table && item.weight_text)
      .map(item => String(item.weight_text).trim())
      .filter(Boolean)
  );
  const otherWeights = Array.from(others);
  const sharedWeight =
    otherWeights.length === 1 && otherWeights[0].toLowerCase() !== 'unweighted'
      ? ` Every other table in the file uses “${otherWeights[0]}”.`
      : '';
  switch (cause) {
    case 'weight_not_applied':
      return `Their numbers match ours exactly when unweighted.${sharedWeight}`;
    case 'weight_applied_unexpectedly':
      return 'Their numbers match ours only when the weight is applied, but the table says it is unweighted.';
    case 'net_built_wrong':
      return 'The NET is larger than the share of people who gave any of its answers, so it looks like the answers were added up instead of counted once per person.';
    case 'wrong_base':
      return 'The base in this table is not the base we get from the data, so every share moves with it.';
    case 'missing_counted':
      return 'Their numbers match ours only when missing answers are counted in the base.';
    case 'row_percent_shown':
      return 'Their numbers match our row shares, so each one is a share of its row where a column share was expected.';
    case 'total_percent_shown':
      return 'Their numbers match our shares of the whole table, so each one is out of everyone in the table, not out of its column.';
    case 'sig_settings':
      return 'The values agree, but the significance letters were produced with different test settings.';
    case 'cant_tell':
      return (
        table.reason || 'These cells could not be matched to a question and answer in this data.'
      );
    default:
      return 'These numbers do not match what the data gives, and none of the usual causes (weight, base, NET, rounding) explains the gap.';
  }
}

/** A table with no usable recompute (no matching question) has nothing to put in its place. */
export function canUseCorrected(table: CheckedTable): boolean {
  return Boolean(table.corrected?.rows?.length);
}

export function fixAllLabel(n: number): string {
  return n === 1 ? 'Fix 1 table' : `Fix all ${formatCount(n)} tables`;
}

export function checkTitleLine(
  filename: string | undefined,
  datasetName: string | undefined
): string {
  const file = (filename || 'tables').trim();
  return datasetName ? `Check: ${file} against ${datasetName}` : `Check: ${file}`;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(',');
}

/** Every checked cell, with where it is and what the likely cause is. */
export function tableCheckReportCsv(report: TableCheckReport): string {
  const lines = [
    csvRow([
      'Where',
      'Table',
      'Row',
      'Column',
      'Their number',
      'Our number',
      'Result',
      'Likely cause',
    ]),
  ];
  const result: Record<string, string> = {
    matched: 'Matches',
    rounding: 'Matches',
    differs: 'Differs',
    cant_tell: "Can't tell",
  };
  for (const table of report.tables) {
    if (!table.cells?.length) {
      lines.push(
        csvRow([table.location || '', table.title, '', '', '', '', table.ok ? 'Matches' : '', ''])
      );
      continue;
    }
    const tableStatistic = tableCheckGrid(table).statistic;
    for (const cell of table.cells) {
      const statistic = isBaseRowLabel(cell.stub_label) ? 'count' : tableStatistic;
      const mine = pick(cell.expected, statistic);
      const theirs = pick(cell.uploaded, statistic);
      lines.push(
        csvRow([
          table.location || table.sheet_name || '',
          table.title,
          cell.stub_label,
          cell.banner_label,
          cell.uploaded?.raw ?? formatGridValue(theirs, statistic),
          formatGridValue(mine, statistic),
          result[cell.status] || '',
          cell.status === 'differs' || cell.status === 'cant_tell'
            ? causeShortLabel(cell.cause)
            : '',
        ])
      );
    }
  }
  for (const item of report.commentary || []) {
    lines.push(
      csvRow([
        item.location,
        'Numbers in the text',
        item.text || '',
        '',
        item.raw || '',
        item.nearest !== undefined && item.nearest !== null ? formatShare(item.nearest, 0) : '',
        item.status === 'matched' ? 'Matches' : 'Differs',
        item.status === 'matched' ? '' : item.cause_label,
      ])
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Corrected tables, one block each, as rows a spreadsheet can open. */
export function correctedTablesCsv(tables: CheckedTable[]): string {
  const blocks: string[] = [];
  for (const table of tables) {
    if (!canUseCorrected(table) || !table.corrected) continue;
    const statistic: CheckGrid['statistic'] =
      table.statistic === 'column_mean'
        ? 'mean'
        : table.statistic === 'count'
          ? 'count'
          : 'percent';
    const banners = table.corrected.banner_columns || [];
    const lines = [
      csvRow([tableHeading(table)]),
      csvRow(['', ...banners.map(b => b.label || b.id || '')]),
    ];
    for (const row of table.corrected.rows || []) {
      const cells = row.cells || [];
      lines.push(
        csvRow([
          row.label || '',
          ...banners.map(banner => {
            const cell = cells.find(item => item.banner_id === banner.id) as
              | { percent?: number | null; mean?: number | null; count?: number | null }
              | undefined;
            const value = pick(cell || null, statistic);
            return value === null ? '' : formatGridValue(value, statistic);
          }),
        ])
      );
    }
    blocks.push(lines.join('\n'));
  }
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

export function downloadTextFile(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function fileStem(filename: string | undefined, fallback = 'tables'): string {
  const name = (filename || fallback).split('/').pop() || fallback;
  return name.replace(/\.[^.]+$/, '') || fallback;
}
