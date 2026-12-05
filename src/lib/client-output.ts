/**
 * What a client page shows for an Output widget (TEN-173): the titled table or chart, its base
 * and a short note. Never the analyst's report: no provenance, plan, R check or raw names.
 */
import { baseCount } from '@/components/flow/report-output-runs';
import { runDocument } from '@/components/flow/run-document';
import type { AnalysisReport, AnalysisReportChart } from '@/lib/analysis-report-types';
import { resolveReportBlocks } from '@/lib/report-blocks';
import { viewerBaseLabel } from '@/lib/public-share';

export type ClientOutputTable = { columns: string[]; rows: string[][] };

export type ClientOutputView = {
  /** The heading a reader sees. */
  title: string;
  table: ClientOutputTable | null;
  chart: AnalysisReportChart | null;
  /** "Base: 412 respondents", or empty when the base is not known. */
  base: string;
  /** One short sentence about the figures, or empty. */
  note: string;
};

/** Notes that are about how the number was checked, not about what it says. */
const INTERNAL_NOTE =
  /provenance|traceab|verified|r check|r syntax|spss|syntax|stored run|plan\b|approach|ai generated|rows? (?:were|was) (?:used|excluded)/i;

const MAX_NOTE_LENGTH = 180;

function storedReport(run: Record<string, unknown>): AnalysisReport | null {
  const report = run.report;
  if (!report || typeof report !== 'object') return null;
  const record = report as AnalysisReport;
  if (!record.meta || !Array.isArray(record.tables)) return null;
  return record;
}

function cleanNote(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The first notes that read as a note to a client, joined, and never longer than a sentence or two. */
export function clientNote(notes: string[]): string {
  const kept: string[] = [];
  let length = 0;
  for (const raw of notes) {
    const note = cleanNote(String(raw || ''));
    if (!note || INTERNAL_NOTE.test(note)) continue;
    if (kept.includes(note)) continue;
    if (length + note.length > MAX_NOTE_LENGTH) break;
    kept.push(note);
    length += note.length + 1;
  }
  return kept.join(' ');
}

/** "Base: 1,204 respondents" from the viewer's own picks, else from the run's stored base. */
export function clientBaseLabel(run: Record<string, unknown>): string {
  const viewer = viewerBaseLabel(run);
  if (viewer) return viewer;
  const base = baseCount(run);
  if (base == null || !Number.isFinite(base) || base <= 0) return '';
  return `Base: ${Math.round(base).toLocaleString('en-GB')} respondents`;
}

/**
 * The table (else chart) of an output as a client reads it. `label` is the owner's name for the
 * widget; it wins over the analysis title because it is already in question labels.
 */
export function clientOutputView(
  run: Record<string, unknown>,
  label: string
): ClientOutputView | null {
  const report = storedReport(run);
  const blocks = report ? resolveReportBlocks(report) : [];
  const tableBlock = blocks.find(
    (block): block is Extract<typeof block, { type: 'table' }> =>
      block.type === 'table' && !block.table.superseded && block.table.rows.length > 0
  );
  const chartBlock = blocks.find(
    (block): block is Extract<typeof block, { type: 'chart' }> => block.type === 'chart'
  );

  let table: ClientOutputTable | null = null;
  let tableTitle = '';
  let notes: string[] = [];
  if (tableBlock) {
    table = {
      columns: tableBlock.table.columns.map(cell => String(cell ?? '')),
      rows: tableBlock.table.rows.map(row => row.map(cell => (cell == null ? '' : String(cell)))),
    };
    tableTitle = tableBlock.table.title || '';
    notes = tableBlock.table.notes || [];
  } else {
    const document = runDocument(run);
    const first = document.tables[0];
    if (first) {
      table = { columns: first.columns, rows: first.rows };
      tableTitle = first.title;
      notes = first.note ? [first.note] : [];
    }
  }
  const chart = table ? null : (chartBlock?.chart ?? null);
  if (!table && !chart) return null;

  const chartTitle = chart && 'title' in chart ? String(chart.title || '') : '';
  const title =
    cleanNote(label) ||
    cleanNote(tableTitle) ||
    cleanNote(chartTitle) ||
    cleanNote(report?.meta.title || '');
  return { title, table, chart, base: clientBaseLabel(run), note: clientNote(notes) };
}
