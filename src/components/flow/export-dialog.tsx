'use client';
import { Loader } from '@/components/molecules/loading';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem, Switch } from '@/components/ui/rest';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { tableToStyledHtml } from '@/utils/apa-clipboard';
import {
  loadOutputStyle,
  loadResultDecimals,
  saveProjectOutputStyle,
  saveResultDecimals,
} from '@/lib/output-preferences';
import {
  OUTPUT_STYLES,
  OUTPUT_STYLE_ORDER,
  getOutputStyle,
  referenceSection,
  reportedWriteUp,
  resolveOutputStyleId,
  restyleProseP,
  styleChartSvg,
  tableCaption,
  type OutputStyleId,
} from '@/lib/output-styles';
import { downloadExport } from '@/components/flow/survey-screens';
import {
  exportDatasetFormat,
  exportDatasetSavAndSps,
  exportDatasetScripts,
} from '@/lib/dataset-data-export';
import { exportFormatWaitsForReportPages } from '@/lib/report-export-source';
import { flowJson } from '@/lib/flow-api';
import { fetchDatasetMetadata, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import { fetchDatasetSchemaCounts } from '@/lib/dataset-schema-fetch';
import { columnKind } from '@/lib/column-kind';
import { isInternalColumn, questionnaireOutline, type FlowColumn } from '@/lib/flow-columns';
import { valueLabel, type ColumnValues } from '@/components/flow/filters-panel-logic';
import {
  applyDeckUpdate,
  backupDeckName,
  buildFreshDeckBase64,
  deckUpdateGroups,
  deckUpdateHeadline,
  isPptxFile,
  reviewDeckUpdate,
  slideCountLabel,
  type DeckUpdateReview,
} from '@/lib/deck-update';
import {
  applyGoogleSlidesUpdate,
  createGoogleSlides,
  googleSlidesUpdateGroups,
  googleSlidesUpdateHeadline,
  presentationIdFromInput,
  reviewGoogleSlidesUpdate,
  type GoogleSlidesRecord,
  type GoogleSlidesReview,
} from '@/lib/google-slides';
import {
  estimateOfficeDeckSeconds,
  exportOfficeDeckAndDownload,
  groupReportExportPages,
  isAppendixExportPage,
  isSummaryExportPage,
  pagesFromReportDocument,
  reportFilterExportField,
  reportPageGroupKey,
  type ReportExportPage,
} from '@/lib/office-deck-job';
import { reportFilterParam } from '@/lib/report-filter';
import { useReportFilter } from '@/stores/report-filter-store';
import {
  reportFileRequest,
  reportFileSource,
  reportPagesPlan,
  type ReportFileFormat,
} from '@/lib/report-export-source';
import {
  documentStyled,
  styledTable,
  documentCsv,
  documentMarkdown,
  type RunDocument,
  type RunTable,
} from '@/components/flow/run-document';

export type ExportKind = 'chart' | 'table' | 'report';

/** Body for /reports/pipeline/export. project_id loads the study brief as a context page. */
export function pipelineExportPayload(args: {
  runIds: string[];
  style?: string;
  includeMethods?: boolean;
  liveLink?: string;
  projectId?: string;
  /** Measure-cell override; omit or null to follow the style default (matches the Decimals control). */
  decimals?: number | null;
}): string {
  const body: Record<string, unknown> = {
    run_ids: args.runIds,
    style: args.style || 'apa7',
    // One academic result → compact file (Table N + sentence + refs). Multi-run keeps Methods.
    include_methods:
      args.includeMethods === true
        ? true
        : args.includeMethods === false
          ? false
          : args.runIds.length > 1,
    live_link: args.liveLink || '',
    project_id: args.projectId || '',
  };
  if (typeof args.decimals === 'number' && Number.isFinite(args.decimals)) {
    body.decimals = Math.max(0, Math.min(6, Math.round(args.decimals)));
  }
  return JSON.stringify(body);
}

/** The style picker's options: the five academic styles, then the house templates. */
function styleOptions(houseTemplates: boolean): { value: string; label: string }[] {
  const academicOptions = OUTPUT_STYLE_ORDER.map(id => ({
    value: id,
    label: OUTPUT_STYLES[id].label,
  }));
  return houseTemplates
    ? [
        ...academicOptions,
        { value: 'client', label: 'Client template' },
        { value: 'plain', label: 'Plain' },
      ]
    : academicOptions;
}

function downloadText(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Rasterise SVG to a PNG blob for clipboard paste into Word / PowerPoint / Excel. */
export function svgToPngBlob(svg: string, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.width * scale || 640 * scale;
        canvas.height = image.height * scale || 360 * scale;
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Could not draw the chart image.'));
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(file => {
          URL.revokeObjectURL(url);
          if (!file) {
            reject(new Error('Could not build a PNG for the clipboard.'));
            return;
          }
          resolve(file);
        }, 'image/png');
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the chart SVG.'));
    };
    image.src = url;
  });
}

/** Cells of the first HTML table, for a clipboard picture of a copied table. */
export function tableCellsFromHtml(html: string): string[][] {
  if (typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const table = doc.querySelector('table');
  if (!table) return [];
  return Array.from(table.querySelectorAll('tr')).map(row =>
    Array.from(row.querySelectorAll('th,td')).map(cell => String(cell.textContent || '').trim())
  );
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A PNG of the table grid. Used when the browser cannot draw the table on a canvas. */
export function tableCellsToPngBytes(rows: string[][]): Uint8Array {
  const cols = Math.max(...rows.map(row => row.length), 1);
  const cellW = 8;
  const cellH = 8;
  const width = cols * cellW;
  const height = Math.max(rows.length, 1) * cellH;
  const raw = new Uint8Array((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    const row = rows[Math.floor(y / cellH)] || [];
    for (let x = 0; x < width; x += 1) {
      const cell = row[Math.floor(x / cellW)] || '';
      const ink = cell.length > 0 && (x % cellW === 1 || y % cellH === 1) ? 0x22 : 0xff;
      const at = rowStart + 1 + x * 3;
      raw[at] = ink;
      raw[at + 1] = ink;
      raw[at + 2] = ink;
    }
  }
  const stored: number[] = [0x78, 0x01];
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const slice = raw.subarray(offset, Math.min(offset + 65535, raw.length));
    const last = offset + slice.length >= raw.length;
    stored.push(
      last ? 1 : 0,
      slice.length & 0xff,
      slice.length >> 8,
      ~slice.length & 0xff,
      (~slice.length >> 8) & 0xff
    );
    for (const byte of slice) stored.push(byte);
  }
  let a = 1;
  let b = 0;
  for (const byte of raw) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  stored.push((b >> 8) & 0xff, b & 0xff, (a >> 8) & 0xff, a & 0xff);
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', Uint8Array.from(stored)),
    pngChunk('IEND', new Uint8Array()),
  ];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) {
    png.set(part, cursor);
    cursor += part.length;
  }
  return png;
}

/** PNG of a copied table so Word, Excel and PowerPoint can paste HTML and an image. */
export async function tableHtmlToPngBlob(html: string): Promise<Blob | null> {
  const rows = tableCellsFromHtml(html);
  if (!rows.length) return null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (context && typeof canvas.toBlob === 'function') {
      const pad = 8;
      const rowH = 22;
      const colW = 120;
      const cols = Math.max(...rows.map(row => row.length), 1);
      canvas.width = cols * colW + pad * 2;
      canvas.height = rows.length * rowH + pad * 2;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.font = '12px sans-serif';
      context.fillStyle = '#111111';
      rows.forEach((row, rowIndex) => {
        row.forEach((cell, colIndex) => {
          context.fillText(cell, pad + colIndex * colW, pad + (rowIndex + 1) * rowH - 6);
        });
      });
      const drawn = await new Promise<Blob | null>(resolve => {
        canvas.toBlob(file => resolve(file), 'image/png');
      });
      if (drawn) return drawn;
    }
  }
  const bytes = tableCellsToPngBytes(rows);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'image/png' });
}

/** Clipboard payload for Office paste: HTML table plus optional PNG image (TEN-138 C8). */
export async function clipboardItemsForOfficePaste(args: {
  html: string;
  plain: string;
  png?: Blob | null;
}): Promise<ClipboardItem> {
  const parts: Record<string, Blob> = {
    'text/html': new Blob([args.html], { type: 'text/html' }),
    'text/plain': new Blob([args.plain], { type: 'text/plain' }),
  };
  if (args.png) {
    parts['image/png'] = args.png;
  }
  if (typeof ClipboardItem === 'undefined') {
    // jsdom / older browsers: return a stand-in the caller can still inspect.
    return {
      types: Object.keys(parts),
      getType: async (type: string) => parts[type],
    } as unknown as ClipboardItem;
  }
  return new ClipboardItem(parts);
}

function downloadSvg(svg: string, filename: string, scale: number) {
  void svgToPngBlob(svg, scale).then(file => {
    const png = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = png;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(png);
  });
}

/** The open file as SPSS, plus the syntax that reads it. */
export async function savAndSyntax(datasetId: string, stem: string) {
  await exportDatasetSavAndSps(datasetId, stem);
}

/**
 * The PowerPoint button: how many of the Report's pages will be built. With no
 * Report pages it counts the findings and tables listed instead, and says nothing
 * until the Report has been read, so it never shows "0 of 0".
 */
export function deckButtonLabel(counts: {
  loading: boolean;
  selectedPages: number;
  totalPages: number;
  chosenTables: number;
  totalTables: number;
}): string {
  if (counts.totalPages > 0) {
    return `Export .pptx · ${counts.selectedPages} of ${counts.totalPages} ${
      counts.totalPages === 1 ? 'page' : 'pages'
    }`;
  }
  if (counts.loading || counts.totalTables === 0) return 'Export .pptx';
  return `Export .pptx · ${counts.chosenTables} of ${counts.totalTables} ${
    counts.totalTables === 1 ? 'item' : 'items'
  }`;
}

/** Format cards on Report → Export (Paper 6i + TEN-138 editions). */
export type ReportExportFormatId =
  | 'docx'
  | 'pptx'
  | 'gslides'
  | 'xlsx'
  | 'pdf'
  | 'print_book'
  | 'narrative'
  | 'portrait'
  | 'md'
  | 'csv'
  | 'sav'
  | 'dta'
  | 'scripts';

export function reportExportFormatMeta(): {
  id: ReportExportFormatId;
  ext: string;
  label: string;
  note: string;
}[] {
  return [
    {
      id: 'docx',
      ext: '.DOCX',
      label: 'Word',
      note: 'Manuscript or topline, tables stay editable',
    },
    {
      id: 'pptx',
      ext: '.PPTX',
      label: 'PowerPoint',
      note: 'One slide per finding, chart or table',
    },
    {
      id: 'gslides',
      ext: 'SLIDES',
      label: 'Google Slides',
      note: 'Same pages as a Google presentation; update keeps the link',
    },
    {
      id: 'xlsx',
      ext: '.XLSX',
      label: 'Excel banner book',
      note: 'Every table, sig letters, real numbers',
    },
    {
      id: 'pdf',
      ext: '.PDF',
      label: 'PDF',
      note: 'Fixed layout, ready to send',
    },
    {
      id: 'print_book',
      ext: '.PDF',
      label: 'Print table book',
      note: 'Cover, headers and footers, A4 margins',
    },
    {
      id: 'narrative',
      ext: '.PDF',
      label: 'Narrative PDF',
      note: 'Cover, prose, figures with base and weight',
    },
    {
      id: 'portrait',
      ext: '.PDF',
      label: 'Portrait reading',
      note: 'Same findings, laid out to read',
    },
    {
      id: 'md',
      ext: '.MD',
      label: 'Markdown',
      note: 'Read as text',
    },
    {
      id: 'csv',
      ext: '.CSV',
      label: 'CSV',
      note: 'Respondent data with labels',
    },
    {
      id: 'sav',
      ext: '.SAV + .SPS',
      label: 'Data for SPSS',
      note: 'Dataset with an .sps weight file',
    },
    {
      id: 'dta',
      ext: '.DTA',
      label: 'Data for Stata',
      note: 'Open file as Stata',
    },
    {
      id: 'scripts',
      ext: '.ZIP',
      label: 'R, Python and SPSS scripts',
      note: 'The steps that made this version',
    },
  ];
}

/** Spec ids from Report pages (exec → insights → appendix), in page order. */
export function tableSpecIdsFromReportDocument(
  document: { pages?: unknown } | null | undefined
): string[] {
  const pages = Array.isArray(document?.pages) ? document.pages : [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    if (!page || typeof page !== 'object') continue;
    const objects = Array.isArray((page as { objects?: unknown }).objects)
      ? ((page as { objects: unknown[] }).objects as Record<string, unknown>[])
      : [];
    for (const obj of objects) {
      if (!obj || typeof obj !== 'object') continue;
      const specId = String(obj.table_spec_id || obj.tableSpecId || '').trim();
      if (!specId || seen.has(specId)) continue;
      seen.add(specId);
      ids.push(specId);
    }
  }
  return ids;
}

/**
 * PowerPoint from the Report: prefer tables linked on Report pages, else every
 * saved table. Always send the stored report document so page order is kept.
 * When the gateway queues a background job, poll until the file is ready.
 */
export async function deckFromTables(
  datasetId: string,
  stem: string,
  opts?: {
    pageIds?: string[];
    onProgress?: (message: string) => void;
    /** Report → Filter picks so the deck matches the on-screen subset (TEN-152). */
    reportFilter?: unknown;
  }
) {
  const body = await deckBodyFromReport(datasetId, opts?.pageIds, opts?.reportFilter);
  await exportOfficeDeckAndDownload(datasetId, stem, body, { onProgress: opts?.onProgress });
}

/** Request body for /export/deck built from the stored Report (page order kept) or saved tables. */
export async function deckBodyFromReport(
  datasetId: string,
  pageIdsIn?: string[],
  reportFilter?: unknown
): Promise<Record<string, unknown>> {
  let reportDocument: Record<string, unknown> | null = null;
  try {
    const stored = await flowJson<{
      document?: Record<string, unknown> | null;
      has_document?: boolean;
    }>(`/datasets/${datasetId}/report/document`);
    if (stored.has_document && stored.document && Array.isArray(stored.document.pages)) {
      reportDocument = stored.document;
    }
  } catch {
    /* Fall back to saved tables when the document route fails. */
  }
  const pageIds = (pageIdsIn || []).map(id => String(id || '').trim()).filter(Boolean);
  if (reportDocument && pageIds.length) {
    const pages = Array.isArray(reportDocument.pages) ? reportDocument.pages : [];
    const wanted = new Set(pageIds);
    reportDocument = {
      ...reportDocument,
      pages: pages.filter(
        page =>
          page &&
          typeof page === 'object' &&
          wanted.has(String((page as { id?: string }).id || '').trim())
      ),
    };
  }
  const fromReport = tableSpecIdsFromReportDocument(reportDocument);
  let ids = fromReport;
  if (!ids.length) {
    const page = await flowJson<{ specs?: { spec_id?: string; id?: string }[] }>(
      `/datasets/${datasetId}/tables`
    );
    ids = (page.specs || []).map(spec => spec.spec_id || spec.id || '').filter(Boolean);
  }
  if (!ids.length) {
    throw new Error(
      'Add Report pages with tables, or save a table in Tables, before building a deck.'
    );
  }
  return {
    spec_ids: ids,
    ...(reportDocument ? { report_document: reportDocument } : {}),
    // A deck of the Report is the Report's pages as they stand, not a rebuild from tables.
    ...(reportDocument && Array.isArray(reportDocument.pages) && reportDocument.pages.length
      ? { exact_document: true }
      : {}),
    ...(pageIds.length ? { page_ids: pageIds } : {}),
    ...reportFilterExportField(reportFilter),
  };
}

/** Body for /export/deck/batch — one PowerPoint per group value. */
export function deckBatchPayload(args: {
  specIds: string[];
  groupColumn: string;
  values: string[];
  name?: string;
  /** Rewrite each slide's commentary for its group (on by default). */
  commentary?: boolean;
}): string {
  return JSON.stringify({
    spec_ids: args.specIds,
    group_column: args.groupColumn,
    values: args.values,
    name: args.name || 'deck',
    options: { headline: args.commentary !== false },
  });
}

/** A group with fewer people than this starts unticked and is marked small base. */
export const SMALL_GROUP_BASE = 50;

export function isSmallGroup(count: number | undefined): boolean {
  return typeof count === 'number' && count < SMALL_GROUP_BASE;
}

/** Ticked groups for a new column: everything except small bases. */
export function defaultPickedGroups(
  values: string[],
  counts?: Record<string, number>
): Record<string, boolean> {
  return Object.fromEntries(values.map(value => [value, !isSmallGroup(counts?.[value])]));
}

export function makeCopiesLabel(count: number): string {
  return count === 1 ? 'Make 1 copy' : `Make ${count} copies`;
}

/** One PowerPoint per selected group value (zip when there are several). */
export async function deckBatchFromTables(
  datasetId: string,
  stem: string,
  groupColumn: string,
  values: string[],
  commentary = true
) {
  if (!groupColumn.trim()) throw new Error('Choose a column to make one copy per group.');
  if (!values.length) throw new Error('Choose at least one group value.');
  const page = await flowJson<{ specs?: { spec_id?: string; id?: string }[] }>(
    `/datasets/${datasetId}/tables`
  );
  const ids = (page.specs || []).map(spec => spec.spec_id || spec.id || '').filter(Boolean);
  if (!ids.length) {
    throw new Error('Save a table in Tables first. Each copy uses the same saved tables.');
  }
  await downloadExport(`/datasets/${datasetId}/export/deck/batch`, `${stem}.pptx`, {
    method: 'POST',
    body: deckBatchPayload({
      specIds: ids,
      groupColumn,
      values,
      name: stem,
      commentary,
    }),
  });
}

/** Spec ids linked on Report pages, using the same page ids as the export picker. */
export function tableSpecIdsFromReportPages(
  document: { pages?: unknown } | null | undefined,
  pageIds?: string[]
): string[] {
  const pages = pagesFromReportDocument(document);
  const wanted = pageIds?.length
    ? new Set(pageIds.map(id => String(id || '').trim()).filter(Boolean))
    : null;
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    if (wanted && !wanted.has(page.id)) continue;
    const specId = String(page.tableSpecId || '').trim();
    if (!specId || seen.has(specId)) continue;
    seen.add(specId);
    ids.push(specId);
  }
  return ids;
}

/** Unique non-empty spec ids, preserving first-seen order. */
export function uniqueSpecIds(ids: Array<string | null | undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = String(raw || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** Safe download stem from a project or book label — never an audience dialog pick. */
export function bannerBookFileStem(label?: string | null, fallback = 'banner-book'): string {
  const cleaned = String(label || '')
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

/**
 * Overview Banner book card: always every saved table, stem from the project.
 * Ignores which rows Overview opened or which audience the wave dialog last used.
 */
export function overviewBannerBookArgs(args: {
  datasetId: string;
  projectId?: string;
  projectName?: string;
  /** Respondent picks from Report → Filter (TEN-152). */
  reportFilter?: unknown;
}): {
  datasetId: string;
  stem: string;
  opts: { projectId?: string; everySaved: true; reportFilter?: unknown };
} {
  return {
    datasetId: args.datasetId,
    stem: bannerBookFileStem(args.projectName),
    opts: {
      ...(args.projectId ? { projectId: args.projectId } : {}),
      everySaved: true,
      ...(args.reportFilter != null && args.reportFilter !== ''
        ? { reportFilter: args.reportFilter }
        : {}),
    },
  };
}

/**
 * Origins written by automated deck / overview builds. Banner-book "every
 * saved table" skips these so working intermediates never balloon the export.
 * Report pages still pass explicit ids.
 */
export const AUTOMATED_TABLE_ORIGINS = new Set(['client_deck', 'audience_overview']);

export type SavedTableListRow = {
  spec_id?: string;
  id?: string;
  /** The file the table was saved on (project lists span every file). */
  dataset_id?: string | null;
  origin?: string | null;
  label?: string | null;
  table_number?: number | null;
  /** What the table counts (questions, weight/filter) and how wide it is. */
  definition?: TableDefinition | null;
};

/** Mirrors the API's `definition_signature`: same stubs and scope, banner columns and stats. */
export type TableDefinition = {
  stub_key?: string;
  scope_key?: string;
  banners?: string[];
  statistics?: string[];
};

/** True for Tables-tab / import saves; false for deck or overview working copies. */
export function isUserSavedTableRow(row: SavedTableListRow | null | undefined): boolean {
  const origin = String(row?.origin || '').trim();
  return !AUTOMATED_TABLE_ORIGINS.has(origin);
}

/** Keep user-saved / imported rows; drop automated deck working copies. */
export function filterUserSavedTableRows(
  rows: SavedTableListRow[] | null | undefined
): SavedTableListRow[] {
  return (rows || []).filter(row => isUserSavedTableRow(row));
}

/**
 * Spec ids known to be automated deck / overview working copies on the list.
 * Kept for callers that need the scratch set; membership itself no longer
 * unions Report pages (deck builds write every insight into the Report, and
 * unmatched report ids were re-admitting those scratch tables).
 */
export function automatedTableSpecIds(listRows?: SavedTableListRow[] | null): Set<string> {
  const out = new Set<string>();
  for (const row of listRows || []) {
    if (isUserSavedTableRow(row)) continue;
    const id = String(row.spec_id || row.id || '').trim();
    if (id) out.add(id);
  }
  return out;
}

function tableLabelKey(row: SavedTableListRow): string {
  return String(row.label || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function tableRowId(row: SavedTableListRow): string {
  return String(row.spec_id || row.id || '').trim();
}

/**
 * Banner-book membership, same rule on the Overview card count and Download
 * (the API applies it again on save). A book holds every table the report
 * shows: tables the user saved, plus deck / overview tables listed as key
 * findings or linked on Report pages. A rebuilt deck writes a second copy of
 * each table, so automated tables collapse to one current version per title:
 * the one linked on a Report page, else the highest T number. A saved table is
 * never dropped for an automated copy with the same title.
 */
export function bannerBookMembershipIds(args: {
  listRows?: SavedTableListRow[] | null;
  /** Stored Report document; its linked tables win when a title has copies. */
  reportDocument?: { pages?: unknown } | null;
  reportSpecIds?: Array<string | null | undefined>;
}): string[] {
  const linked = new Set(
    uniqueSpecIds([
      ...tableSpecIdsFromReportPages(args.reportDocument),
      ...(args.reportSpecIds || []),
    ])
  );
  const rows = (args.listRows || []).filter(row => tableRowId(row));
  const savedTitles = new Set(
    rows
      .filter(row => isUserSavedTableRow(row))
      .map(tableLabelKey)
      .filter(Boolean)
  );
  const rank = (row: SavedTableListRow): [number, number] => [
    linked.has(tableRowId(row)) ? 1 : 0,
    Number(row.table_number) || 0,
  ];
  const current = new Map<string, SavedTableListRow | null>();
  for (const row of rows) {
    if (isUserSavedTableRow(row)) continue;
    const key = tableLabelKey(row);
    if (!key) continue;
    if (savedTitles.has(key)) {
      current.set(key, null);
      continue;
    }
    const prior = current.get(key);
    if (prior === null) continue;
    if (prior === undefined) {
      current.set(key, row);
      continue;
    }
    const [linkedNow, numberNow] = rank(row);
    const [linkedPrior, numberPrior] = rank(prior);
    if (linkedNow > linkedPrior || (linkedNow === linkedPrior && numberNow > numberPrior)) {
      current.set(key, row);
    }
  }
  const keepAutomated = new Set(
    [...current.values()].filter((row): row is SavedTableListRow => Boolean(row)).map(tableRowId)
  );
  const kept = rows.filter(row => {
    if (isUserSavedTableRow(row)) return true;
    const key = tableLabelKey(row);
    return !key || keepAutomated.has(tableRowId(row));
  });
  const replaced = supersededTableIds(kept, linked);
  return uniqueSpecIds(kept.filter(row => !replaced.has(tableRowId(row))).map(tableRowId));
}

function isSubset(small: string[] | undefined, big: string[] | undefined): boolean {
  const wide = new Set(big || []);
  return (small || []).every(item => wide.has(item));
}

function sameMembers(a: string[] | undefined, b: string[] | undefined): boolean {
  return isSubset(a, b) && isSubset(b, a);
}

/**
 * Ids of tables replaced by a newer, wider copy of the same table (the API's
 * `_superseded_ids`): same questions and scope, and the other table holds every
 * banner column and cell stat this one has. Equal copies keep the Report-linked
 * one, then the higher T. A saved table is never dropped for an automated one.
 */
export function supersededTableIds(rows: SavedTableListRow[], linked: Set<string>): Set<string> {
  const entries = rows
    .map((row, index) => ({ row, index, def: row.definition }))
    .filter((item): item is { row: SavedTableListRow; index: number; def: TableDefinition } =>
      Boolean(item.def && item.def.stub_key)
    );
  const rank = (item: { row: SavedTableListRow; index: number }): [number, number, number] => [
    linked.has(tableRowId(item.row)) ? 1 : 0,
    Number(item.row.table_number) || 0,
    -item.index,
  ];
  const later = (a: [number, number, number], b: [number, number, number]): boolean => {
    for (let i = 0; i < 3; i += 1) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  };
  const out = new Set<string>();
  for (const a of entries) {
    const aAuto = !isUserSavedTableRow(a.row);
    for (const b of entries) {
      if (a === b || tableRowId(a.row) === tableRowId(b.row)) continue;
      if (a.def.stub_key !== b.def.stub_key || a.def.scope_key !== b.def.scope_key) continue;
      if (!aAuto && !isUserSavedTableRow(b.row)) continue;
      if (
        !isSubset(a.def.banners, b.def.banners) ||
        !isSubset(a.def.statistics, b.def.statistics)
      ) {
        continue;
      }
      const wider =
        !sameMembers(a.def.banners, b.def.banners) ||
        !sameMembers(a.def.statistics, b.def.statistics);
      if (wider || later(rank(b), rank(a))) {
        out.add(tableRowId(a.row));
        break;
      }
    }
  }
  return out;
}

/** Merge table lists so origin markers from either source still exclude scratch. */
export function mergeSavedTableListRows(
  ...pages: Array<SavedTableListRow[] | null | undefined>
): SavedTableListRow[] {
  const byId = new Map<string, SavedTableListRow>();
  for (const page of pages) {
    for (const row of page || []) {
      const id = String(row.spec_id || row.id || '').trim();
      if (!id) continue;
      const prior = byId.get(id);
      if (!prior) {
        byId.set(id, row);
        continue;
      }
      // Prefer a row that carries an origin marker when merging dataset + project.
      if (!String(prior.origin || '').trim() && String(row.origin || '').trim()) {
        byId.set(id, row);
      }
    }
  }
  return [...byId.values()];
}

/** A table in the book with the file it was saved on. */
export type BannerBookTableRef = { spec_id: string; dataset_id: string };

/**
 * Every table of a banner book (`bannerBookMembershipIds`), each with its file.
 * The Overview card counts the tables of every file in the project, so the list
 * is the dataset's tables plus the project's (all files). Either list may fail;
 * the other still counts. The stored Report document makes Report-linked copies
 * the ones kept.
 */
export async function everySavedTableRefs(
  datasetId: string,
  projectId?: string,
  known?: { reportDocument?: { pages?: unknown } | null }
): Promise<BannerBookTableRef[]> {
  if (!datasetId) return [];
  const fetchRows = async (path: string): Promise<SavedTableListRow[]> => {
    try {
      const page = await flowJson<{ specs?: SavedTableListRow[] }>(path);
      return page.specs || [];
    } catch {
      /* Keep whatever the other list returned. */
      return [];
    }
  };
  const datasetRows = (await fetchRows(`/datasets/${datasetId}/tables`)).map(row => ({
    ...row,
    dataset_id: row.dataset_id || datasetId,
  }));
  const projectRows = projectId ? await fetchRows(`/api/projects/${projectId}/tables`) : [];
  let reportDocument = known?.reportDocument ?? null;
  if (!reportDocument) {
    try {
      const stored = await flowJson<{
        document?: Record<string, unknown> | null;
        has_document?: boolean;
      }>(`/datasets/${datasetId}/report/document`);
      if (stored.has_document && stored.document) reportDocument = stored.document;
    } catch {
      /* No stored Report: membership is the table list alone. */
    }
  }
  const listRows = mergeSavedTableListRows(datasetRows, projectRows);
  const ownerById = new Map(
    listRows.map(row => [tableRowId(row), String(row.dataset_id || datasetId)])
  );
  return bannerBookMembershipIds({ listRows, reportDocument }).map(specId => ({
    spec_id: specId,
    dataset_id: ownerById.get(specId) || datasetId,
  }));
}

/** Every table id for a banner book (`everySavedTableRefs` without the files). */
export async function everySavedTableSpecIds(
  datasetId: string,
  projectId?: string,
  known?: { reportDocument?: { pages?: unknown } | null }
): Promise<string[]> {
  return (await everySavedTableRefs(datasetId, projectId, known)).map(ref => ref.spec_id);
}

export type ExcelLayout = 'sheet_per_table' | 'sheet_per_section' | 'one_sheet' | 'scorecard';

/** Excel table looks the banner-book writer recognises (Q002 / Paper TEN-138). */
export type ExcelTableStyleId =
  | ''
  | 'TableStyleMedium2'
  | 'TableStyleMedium7'
  | 'TableStyleMedium9'
  | 'TableStyleLight1'
  | 'TableStyleLight9'
  | 'TableStyleDark2';

/** Excel choices on Report → Export (contents, layout, scorecard, style, rows, letters). */
export type ExcelExportOptions = {
  contents: boolean;
  layout: ExcelLayout;
  hideNetSumRows: boolean;
  significanceLetters: boolean;
  repeatHeadings: boolean;
  tableStyle: ExcelTableStyleId;
};

export const DEFAULT_EXCEL_OPTIONS: ExcelExportOptions = {
  contents: true,
  layout: 'sheet_per_table',
  hideNetSumRows: false,
  significanceLetters: true,
  repeatHeadings: true,
  tableStyle: 'TableStyleMedium2',
};

export const EXCEL_LAYOUT_CHOICES: { id: ExcelLayout; label: string }[] = [
  { id: 'sheet_per_table', label: 'Sheet per table' },
  { id: 'sheet_per_section', label: 'Sheet per section' },
  { id: 'one_sheet', label: 'One sheet' },
  { id: 'scorecard', label: 'Scorecard' },
];

export const EXCEL_TABLE_STYLE_CHOICES: { value: ExcelTableStyleId; label: string }[] = [
  { value: 'TableStyleMedium2', label: 'Medium 2' },
  { value: 'TableStyleMedium7', label: 'Medium 7' },
  { value: 'TableStyleMedium9', label: 'Medium 9' },
  { value: 'TableStyleLight1', label: 'Light 1' },
  { value: 'TableStyleLight9', label: 'Light 9' },
  { value: 'TableStyleDark2', label: 'Dark 2' },
  { value: '', label: 'None' },
];

/** Report page groups as Excel sections: the page's own section, else its picker group. */
export function excelSectionsFromReportDocument(
  document: { pages?: unknown } | null | undefined,
  pageIds?: string[]
): { title: string; spec_ids: string[] }[] {
  const wanted = pageIds?.length
    ? new Set(pageIds.map(id => String(id || '').trim()).filter(Boolean))
    : null;
  const order: string[] = [];
  const bySection = new Map<string, string[]>();
  for (const page of pagesFromReportDocument(document)) {
    if (wanted && !wanted.has(page.id)) continue;
    const specId = String(page.tableSpecId || page.runId || '').trim();
    if (!specId) continue;
    const key = reportPageGroupKey(page.section, page.title);
    const title =
      page.section.trim() ||
      (key === 'summary'
        ? 'Summary'
        : key === 'insights'
          ? 'Insights'
          : key === 'appendix'
            ? 'Appendix'
            : 'Other pages');
    const ids = bySection.get(title);
    if (ids) {
      if (!ids.includes(specId)) ids.push(specId);
    } else {
      bySection.set(title, [specId]);
      order.push(title);
    }
  }
  return order.map(title => ({ title, spec_ids: bySection.get(title) || [] }));
}

/** True when the ticked Report pages already hold a table or chart. */
export async function reportHasTablePages(datasetId: string, pageIds: string[]): Promise<boolean> {
  if (!datasetId) return false;
  try {
    const stored = await flowJson<{
      document?: { pages?: { id?: string; objects?: { kind?: string }[] }[] } | null;
    }>(`/datasets/${datasetId}/report/document`);
    const pages = stored.document?.pages || [];
    const wanted = new Set(pageIds.map(id => String(id || '').trim()).filter(Boolean));
    return pages.some(page => {
      const id = String(page.id || '').trim();
      if (wanted.size && id && !wanted.has(id)) return false;
      return (page.objects || []).some(obj => obj.kind === 'table' || obj.kind === 'chart');
    });
  } catch {
    return false;
  }
}

/** Body field for the banner-book export route. */
export function excelOptionsPayload(
  options: ExcelExportOptions,
  sections: { title: string; spec_ids: string[] }[] = []
): Record<string, unknown> {
  return {
    contents: options.contents,
    layout: options.layout,
    hide_net_sum_rows: options.hideNetSumRows,
    significance_letters: options.significanceLetters,
    repeat_headings: options.repeatHeadings,
    table_style: options.tableStyle || '',
    ...(options.layout === 'sheet_per_section' ? { sections } : {}),
  };
}

/** Banner book Office file: prefer Report page tables (selected pages), else every saved table. */
export async function bannerBookFromTables(
  datasetId: string,
  stem: string,
  opts?: {
    pageIds?: string[];
    specIds?: string[];
    projectId?: string;
    /** Skip the picked pages and take every table in the book (Overview card). */
    everySaved?: boolean;
    /** Excel layout choices from the Export dialog. */
    excel?: ExcelExportOptions;
    /** Report → Filter picks so the workbook matches the on-screen subset (TEN-152). */
    reportFilter?: unknown;
    onProgress?: (message: string) => void;
    download?: boolean;
    /** Office format — Excel by default; Word and PowerPoint for TEN-156 C6. */
    format?: 'xlsx' | 'docx' | 'pptx';
  }
): Promise<{ exportId: string; filename: string; downloadUrl: string }> {
  if (!datasetId) throw new Error('Open a file first.');
  let specIds = uniqueSpecIds(opts?.specIds || []);
  const pageIds = (opts?.pageIds || []).map(id => String(id || '').trim()).filter(Boolean);
  const fromReportPages = pageIds.length > 0 && !opts?.everySaved;
  let reportDocument: Record<string, unknown> | null = null;
  if (!specIds.length && !opts?.everySaved) {
    try {
      const stored = await flowJson<{
        document?: Record<string, unknown> | null;
        has_document?: boolean;
      }>(`/datasets/${datasetId}/report/document`);
      if (stored.has_document && stored.document && Array.isArray(stored.document.pages)) {
        reportDocument = stored.document;
      }
    } catch {
      /* Fall back to saved tables when the document route fails. */
    }
    // Use picker page ids (pagesFromReportDocument) so missing raw page.id
    // values still match the checkboxes in the Export dialog.
    specIds = tableSpecIdsFromReportPages(reportDocument, pageIds.length ? pageIds : undefined);
    // Report → Export with ticked pages must not fall back to every saved table
    // (TEN-138): pages may link a run without a table_spec_id; the export route
    // still builds those from the report document.
    if (!specIds.length && !fromReportPages) {
      specIds = tableSpecIdsFromReportDocument(reportDocument);
    }
  }
  let specRefs: BannerBookTableRef[] = [];
  if (!specIds.length && !fromReportPages) {
    specRefs = await everySavedTableRefs(datasetId, opts?.projectId);
    specIds = specRefs.map(ref => ref.spec_id);
  }
  if (!specIds.length && !fromReportPages) {
    throw new Error(
      'Add Report pages with tables, or save a table in Tables, before building a banner book.'
    );
  }
  if (fromReportPages && !reportDocument) {
    throw new Error('The Report pages could not be loaded. Open Report, then try Export again.');
  }
  const saved = await flowJson<{ book?: { id?: string } }>(`/datasets/${datasetId}/banner-books`, {
    method: 'POST',
    body: JSON.stringify({
      name: 'Banner book',
      spec_ids: specIds,
      ...(specRefs.length ? { spec_refs: specRefs } : {}),
      ...(fromReportPages ? { exact_specs: true } : {}),
    }),
  });
  const bookId = saved.book?.id;
  if (!bookId) throw new Error('The banner book did not build. Try again.');
  const { exportBannerBookAndDownload } = await import('@/lib/banner-book-job');
  const format = opts?.format || 'xlsx';
  return exportBannerBookAndDownload(
    datasetId,
    bookId,
    stem,
    {
      target_dataset_id: datasetId,
      mapping: {},
      ...reportFilterExportField(opts?.reportFilter),
      ...(fromReportPages
        ? {
            exact_pages: true,
            page_ids: pageIds,
            report_document: reportDocument,
          }
        : {}),
      ...(opts?.excel && format === 'xlsx'
        ? {
            excel_options: excelOptionsPayload(
              opts.excel,
              excelSectionsFromReportDocument(reportDocument, pageIds.length ? pageIds : undefined)
            ),
          }
        : {}),
    },
    { onProgress: opts?.onProgress, download: opts?.download, format }
  );
}

/** One output's tables as an .xlsx (Paper 6g / 6h Excel download). */
export async function workbookFromRunDocument(
  document: RunDocument,
  stem: string,
  opts?: { datasetId?: string }
) {
  const { downloadReportXlsx } = await import('@/lib/report-export');
  const tables = document.tables.map((table, index) => ({
    id: `table_${index + 1}`,
    title: table.title || `Table ${index + 1}`,
    columns: table.columns,
    rows: table.rows,
  }));
  if (!tables.length) {
    throw new Error('This output has no table to put in Excel.');
  }
  await downloadReportXlsx(
    {
      meta: {
        title: stem || document.title || 'Table',
        subtitle: '',
        analysis_key: document.op || 'table',
        generated_at: new Date().toISOString(),
        rows_dataset: 0,
      },
      summary: document.summary || '',
      metrics: [],
      tables,
      trust: { notes: [], warnings: [] },
    },
    { datasetId: opts?.datasetId }
  );
}

export function ExportDialog({
  kind,
  title,
  document,
  svg: rawSvg,
  runIds,
  onClose,
  datasetId,
  projectId,
  initialStyle,
  styleProjectId,
  datasetPending = false,
}: {
  kind: ExportKind;
  title: string;
  document: RunDocument;
  svg?: string;
  runIds: string[];
  onClose: () => void;
  datasetId?: string;
  projectId?: string;
  /** The style this result is already shown in. Falls back to the project's style. */
  initialStyle?: OutputStyleId;
  /** Project whose style is read and saved, when the export must not load that project's brief. */
  styleProjectId?: string;
  /** The file that holds the Report is still being found: the dialog is open and waits inside. */
  datasetPending?: boolean;
}) {
  // The file's columns are usually already held by the screen behind the dialog.
  const queryClient = useOptionalQueryClient();
  // Report → Filter: Export PPTX / Excel must use the same respondents as the report.
  const activeReportFilter = useReportFilter(datasetId);
  const reportFilterPicks = reportFilterParam(activeReportFilter || []);
  const [error, setError] = useState('');
  const [note, setNote] = useState(document.summary);
  const [caption, setCaption] = useState(title);
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState('');
  const [choice, setChoice] = useState(kind === 'chart' && rawSvg ? 'copy-image' : 'copy-table');
  const [academic, setAcademic] = useState<OutputStyleId>(
    () => initialStyle ?? loadOutputStyle(styleProjectId ?? projectId)
  );
  const [projectStyle, setProjectStyle] = useState<OutputStyleId>(() =>
    loadOutputStyle(styleProjectId ?? projectId)
  );
  const [template, setTemplate] = useState<'apa' | 'client' | 'plain'>('apa');
  const [decimals, setDecimals] = useState<number | null>(() => {
    const saved = loadResultDecimals(runIds[0]);
    return saved === undefined ? null : saved;
  });
  const [grayscale, setGrayscale] = useState(false);
  const setResultDecimals = (value: number | null) => {
    setDecimals(value);
    for (const id of runIds) saveResultDecimals(id, value);
  };
  // The style the file is written in: an academic style, or the client or plain house template.
  const style: string = template === 'apa' ? academic : template;
  const st = template === 'apa' ? getOutputStyle(academic) : null;
  const svg = rawSvg && st ? styleChartSvg(rawSvg, st, { grayscale }) : rawSvg;
  const pickStyle = (value: string) => {
    const id = resolveOutputStyleId(value);
    if (id) {
      setAcademic(id);
      setTemplate('apa');
      setItalics(OUTPUT_STYLES[id].italicSymbols);
    } else {
      setTemplate(value === 'client' ? 'client' : 'plain');
    }
  };
  const [number, setNumber] = useState('1');
  const [italics, setItalics] = useState(true);
  const [withNote, setWithNote] = useState(kind === 'chart' || Boolean(document.summary));
  // Single-result academic Word/PDF stays compact unless the person turns Methods on (TEN-251 C4).
  const [methodsOn, setMethodsOn] = useState(kind === 'report');
  const [liveOn, setLiveOn] = useState(false);
  const [reportFormat, setReportFormat] = useState('docx');
  const [excel, setExcel] = useState<ExcelExportOptions>(DEFAULT_EXCEL_OPTIONS);
  const [included, setIncluded] = useState<Record<number, boolean>>({});
  const [perGroup, setPerGroup] = useState(false);
  const [groupColumn, setGroupColumn] = useState('');
  const [groupOptions, setGroupOptions] = useState<{ value: string; label: string }[]>([]);
  const [groupValues, setGroupValues] = useState<ColumnValues | null>(null);
  const [pickedGroups, setPickedGroups] = useState<Record<string, boolean>>({});
  const [reportPages, setReportPages] = useState<ReportExportPage[]>([]);
  const [pickedPages, setPickedPages] = useState<Record<string, boolean>>({});
  // 'loading' until the Report's pages have been read, so a slow read is not shown as an empty Report.
  const [pagesState, setPagesState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [fileStats, setFileStats] = useState<{ rows: number; questions: number } | null>(null);
  // PowerPoint: build a new deck, or update one the person already has.
  const [deckMode, setDeckMode] = useState<'new' | 'update'>('new');
  const [updateFile, setUpdateFile] = useState<File | null>(null);
  const [updateReview, setUpdateReview] = useState<DeckUpdateReview | null>(null);
  const [updateFresh, setUpdateFresh] = useState<{ base64: string; deckSpecId: string } | null>(
    null
  );
  const [saveBackup, setSaveBackup] = useState(true);
  const [showAllRedrawn, setShowAllRedrawn] = useState(false);
  const deckFileInput = useRef<HTMLInputElement | null>(null);
  // Google Slides (TEN-154 C12): create, or update the same link.
  const [slidesMode, setSlidesMode] = useState<'new' | 'update'>('new');
  const [slidesLink, setSlidesLink] = useState('');
  const [slidesReview, setSlidesReview] = useState<GoogleSlidesReview | null>(null);
  const [slidesRecord, setSlidesRecord] = useState<GoogleSlidesRecord | null>(null);
  const [slidesCreatedUrl, setSlidesCreatedUrl] = useState('');
  const stem = caption.replace(/[^\w.-]+/g, '-').slice(0, 40) || 'analysis';
  const current = { ...document, title: caption, summary: note };
  const reportGroups = useMemo(() => groupReportExportPages(reportPages), [reportPages]);
  const selectedPageCount = reportPages.filter(page => pickedPages[page.id] !== false).length;
  const totalPageCount = reportPages.length;

  useEffect(() => {
    const plan = reportPagesPlan({ kind, datasetId, datasetPending });
    if (plan === 'wait') {
      // Still finding the Report's file: wait here, and do not call it empty.
      setPagesState('loading');
      return;
    }
    if (plan === 'none' || !datasetId) {
      setReportPages([]);
      setPickedPages({});
      setFileStats(null);
      setPagesState('empty');
      return;
    }
    let live = true;
    setPagesState('loading');
    void flowJson<{
      document?: { pages?: unknown[] } | null;
      has_document?: boolean;
    }>(`/datasets/${datasetId}/report/document`)
      .then(body => {
        if (!live) return;
        if (!body.has_document || !body.document?.pages?.length) {
          setReportPages([]);
          setPickedPages({});
          setPagesState('empty');
          return;
        }
        const pages = pagesFromReportDocument(body.document);
        setReportPages(pages);
        setPagesState(pages.length ? 'ready' : 'empty');
        setPickedPages(Object.fromEntries(pages.map(page => [page.id, true])));
        // Research report: exec summary on when the Report has a summary page.
        const hasSummary = pages.some(page => isSummaryExportPage(page));
        setWithNote(hasSummary);
        setMethodsOn(pages.some(page => isAppendixExportPage(page)));
        setExpandedGroups(
          Object.fromEntries(
            groupReportExportPages(pages).map(group => [group.key, group.defaultExpanded])
          )
        );
      })
      .catch(() => {
        if (live) {
          setReportPages([]);
          setPickedPages({});
          setPagesState('error');
        }
      });
    void Promise.all([
      fetchDatasetSchemaCounts(datasetId),
      fetchDatasetMetadata<{
        columns?: {
          name?: string;
          label?: string;
          measure?: string;
          role?: string;
          linked_set?: string;
        }[];
        variable_sets?: unknown[];
        multiple_response_sets?: unknown[];
        weight_variable?: string;
      }>(queryClient, datasetId).catch(
        (): {
          columns?: {
            name?: string;
            label?: string;
            measure?: string;
            role?: string;
            linked_set?: string;
          }[];
          variable_sets?: unknown[];
          multiple_response_sets?: unknown[];
          weight_variable?: string;
        } => ({})
      ),
    ]).then(([schema, meta]) => {
      if (!live) return;
      const rows = Number(schema.n_rows || 0);
      const sets = (
        Array.isArray(meta.variable_sets)
          ? meta.variable_sets
          : Array.isArray(meta.multiple_response_sets)
            ? meta.multiple_response_sets
            : []
      ) as {
        id?: string;
        name?: string;
        label?: string;
        kind?: string;
        structure?: string;
        columns?: string[];
        text_columns?: { column?: string }[];
      }[];
      const flowColumns: FlowColumn[] = (meta.columns || [])
        .map(column => {
          const name = String(column.name || '').trim();
          if (!name || isInternalColumn(name, column)) return null;
          return {
            name,
            label: String(column.label || name),
            measure: String(column.measure || ''),
            role: String(column.role || ''),
            linked_set: String(column.linked_set || ''),
          } as FlowColumn;
        })
        .filter((column): column is FlowColumn => Boolean(column));
      // Same outline the Details tab uses — not raw set+single column counts.
      const outline = questionnaireOutline(flowColumns, sets, {
        weightName: String(meta.weight_variable || ''),
      });
      setFileStats({ rows, questions: outline.length });
    });
    return () => {
      live = false;
    };
  }, [datasetId, kind, datasetPending]);

  useEffect(() => {
    if (!datasetId || kind !== 'report' || reportFormat !== 'pptx' || !perGroup) return;
    let live = true;
    void fetchDatasetMetadata<{
      columns?: {
        name?: string;
        label?: string;
        measure?: string;
        column_kind?: string | null;
        role?: string | null;
        producing_operation?: string | null;
      }[];
    }>(queryClient, datasetId)
      .then(body => {
        if (!live) return;
        const next = (body.columns || [])
          .filter(col => {
            const name = String(col.name || '');
            if (!name || isInternalColumn(name, col) || columnKind(col) === 'id') return false;
            const measure = String(col.measure || '').toLowerCase();
            return measure !== 'numeric' && measure !== 'text' && measure !== 'datetime';
          })
          .map(col => ({
            value: String(col.name || ''),
            label: String(col.label || col.name || '').trim() || String(col.name || ''),
          }));
        setGroupOptions(next);
        if (!groupColumn && next[0]) setGroupColumn(next[0].value);
      })
      .catch(() => {
        if (live) setGroupOptions([]);
      });
    return () => {
      live = false;
    };
  }, [datasetId, kind, reportFormat, perGroup, groupColumn]);

  useEffect(() => {
    if (!datasetId || !perGroup || !groupColumn) {
      setGroupValues(null);
      return;
    }
    let live = true;
    void flowJson<ColumnValues>(
      `/datasets/${datasetId}/columns/${encodeURIComponent(groupColumn)}/values`
    )
      .then(body => {
        if (!live) return;
        setGroupValues(body);
        setPickedGroups(defaultPickedGroups(body.values || [], body.counts));
      })
      .catch(() => {
        if (live) setGroupValues(null);
      });
    return () => {
      live = false;
    };
  }, [datasetId, perGroup, groupColumn]);

  const save = (name: string, action: () => Promise<void> | void) => {
    setBusy(name);
    setError('');
    void Promise.resolve(action())
      .then(() =>
        setSaved(
          name.startsWith('Copy') ? 'Copied. Paste it where you need it.' : `${name} downloaded.`
        )
      )
      .catch(err => setError(err instanceof Error ? err.message : 'Could not export'))
      .finally(() => setBusy(''));
  };

  const exportBody = (ids: string[]) => {
    const path = typeof window === 'undefined' ? '' : window.location.pathname;
    const project = path.match(/\/flow\/p\/[^/]+/);
    const link =
      liveOn && project && typeof window !== 'undefined'
        ? `${window.location.origin}${project[0]}/report`
        : '';
    return pipelineExportPayload({
      runIds: ids,
      style,
      includeMethods: methodsOn,
      liveLink: link,
      projectId,
      decimals,
    });
  };

  const serverFor = (format: 'pdf' | 'docx' | 'html', filename: string, ids: string[]) => {
    if (!ids.length) throw new Error('Pin a saved analysis before exporting this format.');
    return downloadExport(`/datasets/reports/pipeline/export?format=${format}`, filename, {
      method: 'POST',
      body: exportBody(ids),
    });
  };

  const server = (format: 'pdf' | 'docx' | 'html', filename: string) => {
    if (!runIds.length) throw new Error('Save the analysis before exporting this format.');
    return downloadExport(`/datasets/reports/pipeline/export?format=${format}`, filename, {
      method: 'POST',
      body: exportBody(runIds),
    });
  };

  if (kind === 'report') {
    const chosen = current.tables.filter((_, index) => included[index] !== false);
    const reportDoc = { ...current, tables: chosen };
    const chosenRuns = runIds.filter((_, index) => included[index] !== false);
    const selectedPageIds = reportPages
      .filter(page => pickedPages[page.id] !== false)
      .map(page => page.id);
    const allPagesSelected =
      totalPageCount > 0 && selectedPageCount === totalPageCount && selectedPageCount > 0;
    const formats: {
      id: ReportExportFormatId;
      ext: string;
      label: string;
      note: string;
      soon?: boolean;
      run?: () => Promise<void> | void;
    }[] = reportExportFormatMeta().map(meta => {
      if (
        meta.id === 'docx' ||
        meta.id === 'pdf' ||
        meta.id === 'print_book' ||
        meta.id === 'narrative' ||
        meta.id === 'portrait'
      ) {
        const source = reportFileSource({ datasetId, pinnedRunCount: chosenRuns.length });
        const format: ReportFileFormat =
          meta.id === 'docx'
            ? 'docx'
            : meta.id === 'print_book' || meta.id === 'narrative' || meta.id === 'portrait'
              ? meta.id
              : 'pdf';
        const ext = format === 'docx' ? 'Word' : format === 'pdf' ? 'PDF' : meta.label;
        const fileExt = format === 'docx' ? 'docx' : 'pdf';
        return {
          ...meta,
          soon: source === 'none',
          note:
            source === 'none' ? `Open a file or pin a saved analysis to export ${ext}` : meta.note,
          run: async () => {
            if (source === 'pins') {
              if (format !== 'docx' && format !== 'pdf') {
                throw new Error(`Open a file to export ${meta.label}.`);
              }
              return serverFor(format, `${stem}.${fileExt}`, chosenRuns);
            }
            // A title-only Report has no tables. Word then exports the banner book, with methods.
            if (
              format === 'docx' &&
              datasetId &&
              !(await reportHasTablePages(datasetId, totalPageCount > 0 ? selectedPageIds : []))
            ) {
              return bannerBookFromTables(datasetId, stem, {
                pageIds: selectedPageIds,
                projectId,
                everySaved: true,
                format: 'docx',
                reportFilter: reportFilterPicks || undefined,
                onProgress: message => setBusy(message),
              });
            }
            const request = reportFileRequest({
              datasetId: datasetId || '',
              format,
              pageIds: totalPageCount > 0 ? selectedPageIds : [],
              name: title,
              edition: format === 'pdf' ? undefined : format === 'docx' ? undefined : format,
              paper: format === 'print_book' ? 'a4' : undefined,
              header: format === 'print_book' ? title : undefined,
              footer: format === 'print_book' ? 'Table book' : undefined,
              logoLabel: format === 'print_book' ? 'Tensr' : undefined,
            });
            return downloadExport(request.path, `${stem}.${fileExt}`, request.init);
          },
        };
      }
      if (meta.id === 'pptx') {
        return {
          ...meta,
          note: datasetId
            ? perGroup
              ? 'One PowerPoint per group value'
              : reportFilterPicks
                ? 'The pages on the filtered respondents'
                : meta.note
            : 'Open a file to build a deck',
          soon: !datasetId,
          run: async () => {
            if (perGroup) {
              const values = Object.entries(pickedGroups)
                .filter(([, on]) => on)
                .map(([value]) => value);
              return deckBatchFromTables(datasetId || '', stem, groupColumn, values);
            }
            // A title-only Report has no tables. The banner book is the PowerPoint of the saved tables.
            if (datasetId && !(await reportHasTablePages(datasetId, selectedPageIds))) {
              return bannerBookFromTables(datasetId, stem, {
                projectId,
                everySaved: true,
                format: 'pptx',
                reportFilter: reportFilterPicks || undefined,
                onProgress: message => setBusy(message),
              });
            }
            return deckFromTables(datasetId || '', stem, {
              pageIds: selectedPageIds,
              reportFilter: reportFilterPicks || undefined,
              onProgress: message => setBusy(message),
            });
          },
        };
      }
      if (meta.id === 'gslides') {
        return {
          ...meta,
          note: datasetId ? meta.note : 'Open a file to export Google Slides',
          soon: !datasetId,
          run: async () => {
            const created = await createGoogleSlides({
              datasetId: datasetId || '',
              title: title || stem,
            });
            const url = String(created.url || '').trim();
            if (!url) throw new Error('Google Slides did not return a link. Try again.');
            setSlidesCreatedUrl(url);
            setSlidesRecord(created.record || null);
            if (created.presentation_id && created.record) {
              setSlidesLink(created.presentation_id);
            }
            if (typeof window !== 'undefined') {
              window.open(url, '_blank', 'noopener,noreferrer');
            }
            setSaved(`Google Slides ready: ${url}`);
          },
        };
      }
      if (meta.id === 'xlsx') {
        return {
          ...meta,
          note: datasetId
            ? reportFilterPicks
              ? 'Every table on the filtered respondents'
              : meta.note
            : 'Open a file to build a banner book',
          soon: !datasetId,
          run: () =>
            bannerBookFromTables(datasetId || '', stem, {
              pageIds: selectedPageIds,
              projectId,
              excel,
              reportFilter: reportFilterPicks || undefined,
              onProgress: message => setBusy(message),
            }),
        };
      }
      if (meta.id === 'md') {
        return {
          ...meta,
          soon: !chosen.length,
          note: chosen.length ? meta.note : 'Include at least one table or finding',
          run: () => downloadText(`${stem}.md`, documentMarkdown(reportDoc), 'text/markdown'),
        };
      }
      if (meta.id === 'csv') {
        return {
          ...meta,
          soon: !datasetId,
          note: datasetId ? meta.note : 'Open a file to export the dataset',
          run: () => exportDatasetFormat(datasetId || '', stem, 'csv', { headers: 'labels' }),
        };
      }
      if (meta.id === 'dta') {
        return {
          ...meta,
          soon: !datasetId,
          note: datasetId ? meta.note : 'Open a file to export the dataset',
          run: () => exportDatasetFormat(datasetId || '', stem, 'dta'),
        };
      }
      if (meta.id === 'scripts') {
        return {
          ...meta,
          soon: !datasetId,
          note: datasetId ? meta.note : 'Open a file to export the dataset',
          run: () => exportDatasetScripts(datasetId || '', stem),
        };
      }
      return {
        ...meta,
        soon: !datasetId,
        note: datasetId ? meta.note : 'Open a file to export the dataset',
        run: () => savAndSyntax(datasetId || '', stem),
      };
    });
    const format = formats.find(item => item.id === reportFormat) || formats[0];
    const formatWaitsForPages = exportFormatWaitsForReportPages(format.id);
    const updating = reportFormat === 'pptx' && deckMode === 'update' && Boolean(datasetId);
    const updatingSlides =
      reportFormat === 'gslides' && slidesMode === 'update' && Boolean(datasetId);
    const reviewReady = Boolean(updateFile && updateFresh && updateReview?.ok);
    const slidesReviewReady = Boolean(
      presentationIdFromInput(slidesLink) && slidesReview?.ok !== false && slidesReview
    );
    const checkDeck = (file: File) => {
      setUpdateFile(file);
      setUpdateReview(null);
      setUpdateFresh(null);
      setShowAllRedrawn(false);
      setError('');
      setSaved('');
      if (!isPptxFile(file)) {
        setError('Choose a PowerPoint deck (.pptx) that you exported from this report.');
        return;
      }
      setBusy('Checking your deck');
      void (async () => {
        const body = await deckBodyFromReport(datasetId || '');
        const fresh = await buildFreshDeckBase64(datasetId || '', stem, body, message =>
          setBusy(message)
        );
        setUpdateFresh(fresh);
        setBusy('Checking your deck');
        const review = await reviewDeckUpdate({
          datasetId: datasetId || '',
          file,
          freshBase64: fresh.base64,
          deckSpecId: fresh.deckSpecId,
        });
        if (review.ok === false) {
          throw new Error(review.refuse || 'That deck cannot be updated from this report.');
        }
        setUpdateReview(review);
      })()
        .catch(err => {
          setUpdateFresh(null);
          setError(err instanceof Error ? err.message : 'Could not check that deck');
        })
        .finally(() => setBusy(''));
    };
    const runDeckUpdate = () => {
      if (!updateFile || !updateFresh) return;
      setBusy('Updating your deck');
      setError('');
      void applyDeckUpdate({
        datasetId: datasetId || '',
        file: updateFile,
        freshBase64: updateFresh.base64,
        deckSpecId: updateFresh.deckSpecId,
        saveBackup,
      })
        .then(done =>
          setSaved(
            done.backupFilename
              ? `Updated deck downloaded. Original saved as ${done.backupFilename}.`
              : 'Updated deck downloaded.'
          )
        )
        .catch(err => setError(err instanceof Error ? err.message : 'Could not update that deck'))
        .finally(() => setBusy(''));
    };
    const checkSlidesLink = () => {
      setSlidesReview(null);
      setError('');
      setSaved('');
      const id = presentationIdFromInput(slidesLink);
      if (!id) {
        setError('Paste a Google Slides link exported from this report.');
        return;
      }
      setBusy('Checking your Google Slides');
      void reviewGoogleSlidesUpdate({
        datasetId: datasetId || '',
        presentationIdOrUrl: slidesLink,
        existingRecord: slidesRecord,
        title: title || stem,
      })
        .then(result => {
          if (result.review?.ok === false) {
            throw new Error(
              result.review.refuse || 'That Google Slides deck cannot be updated from this report.'
            );
          }
          setSlidesReview(result.review || { ok: true });
          if (result.record) setSlidesRecord(result.record);
        })
        .catch(err =>
          setError(err instanceof Error ? err.message : 'Could not check that Google Slides link')
        )
        .finally(() => setBusy(''));
    };
    const runSlidesUpdate = () => {
      if (!slidesReviewReady) return;
      setBusy('Updating Google Slides');
      setError('');
      void applyGoogleSlidesUpdate({
        datasetId: datasetId || '',
        presentationIdOrUrl: slidesLink,
        existingRecord: slidesRecord,
        title: title || stem,
        makeBackup: saveBackup,
      })
        .then(done => {
          if (done.record) setSlidesRecord(done.record);
          setSaved(
            done.backup_title
              ? `Same Google Slides link updated. Backup: ${done.backup_title}.`
              : 'Same Google Slides link updated.'
          );
        })
        .catch(err =>
          setError(err instanceof Error ? err.message : 'Could not update that Google Slides deck')
        )
        .finally(() => setBusy(''));
    };
    const updateGroups = deckUpdateGroups(updateReview);
    const slidesGroups = googleSlidesUpdateGroups(slidesReview);
    const headerBits = [
      title,
      fileStats?.rows
        ? `${fileStats.rows.toLocaleString('en-GB')} respondent${fileStats.rows === 1 ? '' : 's'}`
        : '',
      fileStats?.questions
        ? `${fileStats.questions.toLocaleString('en-GB')} question${
            fileStats.questions === 1 ? '' : 's'
          }`
        : totalPageCount
          ? `${totalPageCount} page${totalPageCount === 1 ? '' : 's'}`
          : '',
    ].filter(Boolean);
    const estimatedSeconds =
      format.id === 'pptx' ? estimateOfficeDeckSeconds(selectedPageCount || totalPageCount) : 0;
    const setGroupChecked = (pageIds: string[], on: boolean) => {
      setPickedPages(currentMap => {
        const next = { ...currentMap };
        for (const id of pageIds) next[id] = on;
        return next;
      });
    };
    const setSummaryToggle = (on: boolean) => {
      setWithNote(on);
      const ids = reportPages.filter(page => isSummaryExportPage(page)).map(page => page.id);
      if (ids.length) setGroupChecked(ids, on);
    };
    const setAppendixToggle = (on: boolean) => {
      setMethodsOn(on);
      const ids = reportPages.filter(page => isAppendixExportPage(page)).map(page => page.id);
      if (ids.length) setGroupChecked(ids, on);
    };
    return (
      <Dialog open onOpenChange={open => !open && onClose()}>
        <DialogContent className="export-dialog xr flow-modal">
          <DialogHeader className="xp-head flow-modal-head">
            <p className="xp-eyebrow">{headerBits.join(' · ')}</p>
            <DialogTitle>Export report</DialogTitle>
            <DialogDescription className="sr-only">
              Choose a format and what to include.
            </DialogDescription>
          </DialogHeader>
          <div className="xr-body">
            <div className="xr-left">
              <span className="xp-label">Format</span>
              <div className="xr-formats">
                {formats.map(item => (
                  <Button
                    key={item.id}
                    className="xr-format"
                    type="button"
                    data-active={item.id === format.id || undefined}
                    disabled={item.soon}
                    onClick={() => setReportFormat(item.id)}
                  >
                    <span className="xr-format-top">
                      <span className="xp-ext">{item.ext}</span>
                      <i />
                    </span>
                    <strong>{item.label}</strong>
                    <span>{item.note}</span>
                  </Button>
                ))}
              </div>
              {reportFormat === 'pptx' && datasetId ? (
                <div className="xr-deck-mode" data-testid="export-deck-mode">
                  <span className="xp-label">Deck</span>
                  <div className="xp-segment">
                    <Button
                      type="button"
                      data-active={deckMode === 'new'}
                      onClick={() => setDeckMode('new')}
                    >
                      New deck
                    </Button>
                    <Button
                      type="button"
                      data-active={deckMode === 'update'}
                      onClick={() => setDeckMode('update')}
                    >
                      Update a deck you already have
                    </Button>
                  </div>
                  {updating ? (
                    <p className="xr-deck-note">
                      Your file is not changed. You get an updated copy, with new figures where you
                      have not edited the slide.
                    </p>
                  ) : null}
                </div>
              ) : null}
              {reportFormat === 'gslides' && datasetId ? (
                <div className="xr-deck-mode" data-testid="export-gslides-mode">
                  <span className="xp-label">Google Slides</span>
                  <div className="xp-segment">
                    <Button
                      type="button"
                      data-active={slidesMode === 'new'}
                      onClick={() => setSlidesMode('new')}
                    >
                      New presentation
                    </Button>
                    <Button
                      type="button"
                      data-active={slidesMode === 'update'}
                      onClick={() => setSlidesMode('update')}
                    >
                      Update the same link
                    </Button>
                  </div>
                  {updatingSlides ? (
                    <p className="xr-deck-note">
                      Paste a link from a Tensr Google Slides export. The same presentation id is
                      updated; Drive keeps a &quot;(before update)&quot; copy. Live Google sign-in
                      is TEN-286 — this path uses recorded HTTP until then.
                    </p>
                  ) : slidesCreatedUrl ? (
                    <p className="xr-deck-note" data-testid="export-gslides-created-url">
                      Opened {slidesCreatedUrl}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {updatingSlides ? (
                <>
                  <label className="xp-field" data-testid="export-gslides-link">
                    <span>Google Slides link</span>
                    <Input
                      value={slidesLink}
                      onChange={event => {
                        setSlidesLink(event.target.value);
                        setSlidesReview(null);
                      }}
                      placeholder="https://docs.google.com/presentation/d/…"
                      aria-label="Google Slides link"
                    />
                  </label>
                  <div className="xr-toggles">
                    <label className="xp-toggle">
                      <span>
                        <strong>Also keep a Drive backup</strong>
                        <span className="flow-muted"> Named with (before update)</span>
                      </span>
                      <Switch
                        checked={saveBackup}
                        onCheckedChange={setSaveBackup}
                        aria-label="Also keep a Drive backup"
                      />
                    </label>
                  </div>
                  {slidesReview ? (
                    <div className="xr-review" data-testid="export-gslides-review">
                      <p className="xr-review-head">{googleSlidesUpdateHeadline(slidesReview)}</p>
                      {slidesGroups.map(group => (
                        <div key={group.key} className="xr-review-group">
                          <strong>{group.label}</strong>
                          <ul>
                            {group.rows.map(row => (
                              <li key={row.id}>
                                {row.title}
                                {row.note ? (
                                  <span className="flow-muted"> — {row.note}</span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
              {updating ? (
                <>
                  <Input
                    ref={deckFileInput}
                    type="file"
                    accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    className="hidden"
                    data-testid="export-deck-file"
                    onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) checkDeck(file);
                    }}
                  />
                  <span className="xp-label">Deck to update</span>
                  {updateFile ? (
                    <div className="xr-deck-file">
                      <span className="xr-deck-file-icon">PPT</span>
                      <span className="xr-deck-file-name">
                        <strong>{updateFile.name}</strong>
                        {updateReview?.counts?.slides_in_deck != null ? (
                          <span>
                            {slideCountLabel(updateReview.counts.slides_in_deck)} · exported from
                            this report
                          </span>
                        ) : null}
                      </span>
                      <Button
                        type="button"
                        className="flow-btn"
                        disabled={busy !== ''}
                        onClick={() => deckFileInput.current?.click()}
                      >
                        Change
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      className="xr-deck-pick"
                      onClick={() => deckFileInput.current?.click()}
                    >
                      <strong>Choose a PowerPoint deck</strong>
                      <span>The .pptx you exported from this report earlier</span>
                    </Button>
                  )}
                  <div className="xr-toggles">
                    <label className="xp-toggle">
                      <span>
                        <strong>Also save a copy of the original</strong>
                        <span className="flow-muted">
                          {' '}
                          {updateFile
                            ? `Named ${backupDeckName(updateFile.name)}`
                            : 'Named with (before update) after its name'}
                        </span>
                      </span>
                      <Switch
                        checked={saveBackup}
                        onCheckedChange={setSaveBackup}
                        aria-label="Also save a copy of the original"
                      />
                    </label>
                  </div>
                </>
              ) : updatingSlides ? null : (
                <>
                  {reportFormat === 'xlsx' ? (
                    <>
                      <span className="xp-label">Layout</span>
                      <div className="xp-segment" data-testid="export-excel-layout">
                        {EXCEL_LAYOUT_CHOICES.map(item => (
                          <Button
                            key={item.id}
                            type="button"
                            data-active={excel.layout === item.id}
                            onClick={() => setExcel(current => ({ ...current, layout: item.id }))}
                          >
                            {item.label}
                          </Button>
                        ))}
                      </div>
                      {excel.layout === 'scorecard' ? (
                        <p className="xr-deck-note" data-testid="export-excel-scorecard-hint">
                          Scorecard puts every cell on one sheet with a stable key so a client
                          workbook can link with formulas.
                        </p>
                      ) : null}
                      <label className="xp-field" data-testid="export-excel-table-style">
                        <span>Table style</span>
                        <ChoiceSelect
                          aria-label="Excel table style"
                          className="flow-input"
                          value={excel.tableStyle}
                          onValueChange={value =>
                            setExcel(current => ({
                              ...current,
                              tableStyle: value as ExcelTableStyleId,
                            }))
                          }
                          options={EXCEL_TABLE_STYLE_CHOICES}
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <span className="xp-label">Template</span>
                      <div className="xp-segment">
                        {(['apa', 'client', 'plain'] as const).map(item => (
                          <Button
                            key={item}
                            type="button"
                            data-active={template === item}
                            onClick={() => setTemplate(item)}
                          >
                            {item === 'apa'
                              ? 'Research report'
                              : item === 'client'
                                ? 'Client'
                                : 'Plain'}
                          </Button>
                        ))}
                      </div>
                      {template === 'apa' ? (
                        <label className="xp-field">
                          <span>Citation style</span>
                          <ChoiceSelect
                            aria-label="Citation style"
                            className="flow-input"
                            value={academic}
                            onValueChange={pickStyle}
                            options={styleOptions(false)}
                          />
                        </label>
                      ) : null}
                    </>
                  )}
                  <div className="xr-toggles">
                    {reportFormat === 'xlsx' ? (
                      <>
                        <label className="xp-toggle">
                          <span>
                            <strong>Contents sheet with links</strong>
                          </span>
                          <Switch
                            checked={excel.contents}
                            onCheckedChange={on =>
                              setExcel(current => ({ ...current, contents: on }))
                            }
                            aria-label="Contents sheet with links"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Significance letters</strong>
                          </span>
                          <Switch
                            checked={excel.significanceLetters}
                            onCheckedChange={on =>
                              setExcel(current => ({ ...current, significanceLetters: on }))
                            }
                            aria-label="Significance letters"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Leave out NET and total rows</strong>
                          </span>
                          <Switch
                            checked={excel.hideNetSumRows}
                            onCheckedChange={on =>
                              setExcel(current => ({ ...current, hideNetSumRows: on }))
                            }
                            aria-label="Leave out NET and total rows"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Repeat headings on every page</strong>
                          </span>
                          <Switch
                            checked={excel.repeatHeadings}
                            onCheckedChange={on =>
                              setExcel(current => ({ ...current, repeatHeadings: on }))
                            }
                            aria-label="Repeat headings on every page"
                          />
                        </label>
                      </>
                    ) : reportFormat === 'pptx' ? (
                      <>
                        <label className="xp-toggle">
                          <span>
                            <strong>Executive summary slide</strong>
                          </span>
                          <Switch
                            checked={withNote}
                            onCheckedChange={setSummaryToggle}
                            aria-label="Executive summary slide"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Question appendix, one slide per question</strong>
                          </span>
                          <Switch
                            checked={methodsOn}
                            onCheckedChange={setAppendixToggle}
                            aria-label="Question appendix"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Show unweighted base on every slide</strong>
                          </span>
                          <Switch
                            checked={liveOn}
                            onCheckedChange={setLiveOn}
                            aria-label="Show unweighted base"
                          />
                        </label>
                        {datasetId ? (
                          <label className="xp-toggle">
                            <span>
                              <strong>One copy per group</strong>
                              <span className="flow-muted">
                                {' '}
                                Separate PowerPoint for each value (country, region, …)
                              </span>
                            </span>
                            <Switch
                              checked={perGroup}
                              onCheckedChange={setPerGroup}
                              aria-label="One copy per group"
                            />
                          </label>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <label className="xp-toggle">
                          <span>
                            <strong>Results paragraphs in APA style</strong>
                          </span>
                          <Switch
                            checked={withNote}
                            onCheckedChange={setWithNote}
                            aria-label="Results paragraphs"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Include methods appendix</strong>
                          </span>
                          <Switch
                            checked={methodsOn}
                            onCheckedChange={setMethodsOn}
                            aria-label="Methods appendix"
                          />
                        </label>
                        <label className="xp-toggle">
                          <span>
                            <strong>Keep live link back to Tensr in captions</strong>
                          </span>
                          <Switch
                            checked={liveOn}
                            onCheckedChange={setLiveOn}
                            aria-label="Live link"
                          />
                        </label>
                      </>
                    )}
                  </div>
                  {datasetId && reportFormat === 'pptx' && perGroup ? (
                    <div className="xr-per-group" data-testid="export-per-group">
                      <span className="xp-label">Group by</span>
                      <ChoiceSelect
                        aria-label="Group by"
                        className="flow-input"
                        value={groupColumn}
                        onValueChange={setGroupColumn}
                        options={groupOptions}
                        placeholder="Choose a column"
                      />
                      <span className="xp-label">Values</span>
                      <div className="xr-include xr-include-scroll">
                        {(groupValues?.values || []).length === 0 ? (
                          <p className="flow-muted">
                            {groupColumn ? 'Fetching values…' : 'Choose a column first.'}
                          </p>
                        ) : (
                          (groupValues?.values || []).map(value => (
                            <label key={value} className="xr-item">
                              <Checkbox
                                checked={pickedGroups[value] !== false}
                                onCheckedChange={on =>
                                  setPickedGroups(currentMap => ({
                                    ...currentMap,
                                    [value]: on === true,
                                  }))
                                }
                              />
                              <span className="xr-item-name">
                                {valueLabel(value, groupValues?.value_labels)}
                              </span>
                              {typeof groupValues?.counts?.[value] === 'number' ? (
                                <span
                                  className={
                                    isSmallGroup(groupValues.counts[value])
                                      ? 'xr-item-count xr-item-small'
                                      : 'xr-item-count'
                                  }
                                >
                                  n={groupValues.counts[value]}
                                  {isSmallGroup(groupValues.counts[value]) ? ' · small base' : ''}
                                </span>
                              ) : null}
                            </label>
                          ))
                        )}
                      </div>
                      <span className="xp-label">Each copy</span>
                      <ul className="xr-copy-rules">
                        <li>Filters every table and chart to that group</li>
                        <li>Puts the group name in the title</li>
                        <li>Rewrites commentary for that group</li>
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
            </div>
            {updating ? (
              <div className="xr-right xr-review" data-testid="export-deck-review">
                <span className="xp-label">What will change</span>
                {updateReview?.ok ? (
                  <>
                    <p className="xr-review-head">{deckUpdateHeadline(updateReview)}</p>
                    {updateGroups.map(group => {
                      const cap =
                        group.key === 'redrawn' && !showAllRedrawn ? 3 : group.rows.length;
                      const shown = group.rows.slice(0, cap);
                      const hidden = group.rows.length - shown.length;
                      return (
                        <section key={group.key} className="xr-review-group" data-group={group.key}>
                          <header>
                            <strong>{group.label}</strong>
                            <span>{slideCountLabel(group.rows.length)}</span>
                          </header>
                          <ul>
                            {shown.map(row => (
                              <li key={row.id}>
                                {row.number ? <em>Slide {row.number}</em> : null}
                                <span>
                                  {row.title}
                                  {row.note ? <small>{row.note}</small> : null}
                                </span>
                              </li>
                            ))}
                            {hidden > 0 ? (
                              <li>
                                <Button
                                  type="button"
                                  className="xr-more"
                                  onClick={() => setShowAllRedrawn(true)}
                                >
                                  and {hidden} more
                                </Button>
                              </li>
                            ) : null}
                          </ul>
                        </section>
                      );
                    })}
                    {(updateReview.deleted_titles || []).length > 0 ? (
                      <p className="xr-review-foot">
                        Slides you deleted from your deck stay out:{' '}
                        {(updateReview.deleted_titles || []).filter(Boolean).join(', ') ||
                          slideCountLabel(updateReview.counts?.deleted_kept || 0)}
                        .
                      </p>
                    ) : null}
                    <p className="xr-review-foot">
                      {updateReview.order_note ||
                        'The deck keeps its own slide order and template.'}
                    </p>
                  </>
                ) : busy ? (
                  <p className="flow-muted">{busy}…</p>
                ) : (
                  <p className="flow-muted">
                    Choose the deck you exported earlier to see what would change before anything is
                    written.
                  </p>
                )}
              </div>
            ) : (
              <div className="xr-right">
                <div className="xr-pages-head">
                  <span className="xp-label">Pages to include</span>
                  {reportPages.length > 0 ? (
                    <Button
                      type="button"
                      className="xr-select-all"
                      onClick={() =>
                        setPickedPages(
                          Object.fromEntries(reportPages.map(page => [page.id, !allPagesSelected]))
                        )
                      }
                    >
                      {allPagesSelected ? 'Deselect all' : 'Select all'}
                    </Button>
                  ) : null}
                </div>
                <div className="xr-page-groups" data-testid="export-page-groups">
                  {reportGroups.length > 0 ? (
                    reportGroups.map(group => {
                      const selected = group.pages.filter(
                        page => pickedPages[page.id] !== false
                      ).length;
                      const open =
                        group.key in expandedGroups
                          ? expandedGroups[group.key] === true
                          : group.defaultExpanded;
                      const preview = open
                        ? group.pages
                        : group.pages.slice(0, group.key === 'appendix' ? 2 : 3);
                      const hidden = Math.max(0, group.pages.length - preview.length);
                      return (
                        <div key={group.key} className="xr-page-group">
                          <label className="xr-group-row">
                            <Checkbox
                              checked={selected === group.pages.length && group.pages.length > 0}
                              onCheckedChange={value =>
                                setGroupChecked(
                                  group.pages.map(page => page.id),
                                  value === true
                                )
                              }
                              aria-label={`Include ${group.label}`}
                            />
                            <Button
                              type="button"
                              className="xr-group-toggle"
                              onClick={() =>
                                setExpandedGroups(currentMap => ({
                                  ...currentMap,
                                  [group.key]: !open,
                                }))
                              }
                            >
                              <strong>{group.label}</strong>
                              <span>
                                {selected} of {group.pages.length}
                              </span>
                            </Button>
                          </label>
                          {open || preview.length > 0 ? (
                            <div className="xr-group-pages">
                              {preview.map(page => {
                                const index = group.pages.findIndex(row => row.id === page.id);
                                const number = index >= 0 ? index + 1 : 1;
                                return (
                                  <label key={page.id} className="xr-item">
                                    <Checkbox
                                      checked={pickedPages[page.id] !== false}
                                      onCheckedChange={value =>
                                        setPickedPages(currentMap => ({
                                          ...currentMap,
                                          [page.id]: value === true,
                                        }))
                                      }
                                      aria-label={`Include ${page.title}`}
                                    />
                                    <span>
                                      {group.key === 'appendix'
                                        ? `Q${number} · ${page.title}`
                                        : `${String(number).padStart(2, '0')} · ${page.title}`}
                                    </span>
                                  </label>
                                );
                              })}
                              {!open && hidden > 0 ? (
                                <Button
                                  type="button"
                                  className="xr-more"
                                  onClick={() =>
                                    setExpandedGroups(currentMap => ({
                                      ...currentMap,
                                      [group.key]: true,
                                    }))
                                  }
                                >
                                  {group.key === 'appendix'
                                    ? 'Collapsed by default, expand to pick questions'
                                    : `+ ${hidden} more`}
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : pagesState === 'loading' ? (
                    <Loader centered size="sm" message="Loading report" />
                  ) : pagesState === 'error' ? (
                    <p className="flow-muted">
                      Could not read the Report pages. Close this and try Export again.
                    </p>
                  ) : current.tables.length === 0 ? (
                    <p className="flow-muted">
                      The Report has no pages yet. Build a deck, or pin a finding with Add to
                      report.
                    </p>
                  ) : (
                    current.tables.map((table, index) => (
                      <label key={`${table.title}-${index}`} className="xr-item">
                        <Checkbox
                          checked={included[index] !== false}
                          onCheckedChange={value =>
                            setIncluded(currentMap => ({ ...currentMap, [index]: value === true }))
                          }
                        />
                        <span>
                          T{index + 1} · {table.title}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="xp-foot flow-modal-foot">
            <div className="xp-help">
              {error ? (
                <span className="flow-error">{error}</span>
              ) : saved ? (
                <span>{saved}</span>
              ) : updating ? (
                <span>
                  Figures stay editable charts. Slide order and template stay as you have them.
                </span>
              ) : format.id === 'pptx' ? (
                <span>
                  Figures export as editable charts.
                  {estimatedSeconds ? ` Estimated time about ${estimatedSeconds} seconds.` : ''}
                </span>
              ) : format.id === 'pdf' ? (
                <span>Every ticked page with its charts and tables. Layout is fixed.</span>
              ) : format.id === 'md' ? (
                <span>Plain text, figures as files.</span>
              ) : format.id === 'csv' ? (
                <span>
                  Every included table as plain numbers. Open it in Excel or any stats tool.
                </span>
              ) : format.id === 'sav' ? (
                <span>Downloads the open file as .sav with an .sps weight file.</span>
              ) : format.id === 'xlsx' ? (
                <span>Every table as a sheet, with real numbers and significance letters.</span>
              ) : (
                <span>
                  Every ticked page with its text and tables. Tables stay editable in Word.
                </span>
              )}
            </div>
            <Button className="flow-btn" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="flow-btn primary"
              type="button"
              disabled={
                busy !== '' ||
                (formatWaitsForPages && datasetPending) ||
                (!updating &&
                  !updatingSlides &&
                  (!format.run ||
                    Boolean(format.soon) ||
                    (formatWaitsForPages &&
                      format.id === 'pptx' &&
                      perGroup &&
                      (!groupColumn || !Object.values(pickedGroups).some(Boolean))) ||
                    (formatWaitsForPages &&
                      format.id === 'pptx' &&
                      !perGroup &&
                      totalPageCount > 0 &&
                      selectedPageCount === 0) ||
                    (formatWaitsForPages &&
                      format.id === 'gslides' &&
                      totalPageCount > 0 &&
                      selectedPageCount === 0) ||
                    (formatWaitsForPages &&
                      (format.id === 'docx' || format.id === 'pdf') &&
                      Boolean(datasetId) &&
                      totalPageCount > 0 &&
                      selectedPageCount === 0) ||
                    (formatWaitsForPages &&
                      format.id !== 'pptx' &&
                      format.id !== 'gslides' &&
                      format.id !== 'xlsx' &&
                      !chosen.length &&
                      totalPageCount === 0))) ||
                (updatingSlides && !presentationIdFromInput(slidesLink) && !slidesReviewReady)
              }
              onClick={() => {
                if (updating) {
                  if (reviewReady) runDeckUpdate();
                  else deckFileInput.current?.click();
                  return;
                }
                if (updatingSlides) {
                  if (slidesReviewReady) runSlidesUpdate();
                  else checkSlidesLink();
                  return;
                }
                if (format.run) save(format.label, format.run);
              }}
            >
              {busy
                ? busy === format.label
                  ? 'Working…'
                  : busy
                : updating
                  ? reviewReady
                    ? 'Update deck'
                    : updateFile
                      ? 'Choose another deck'
                      : 'Choose a deck'
                  : updatingSlides
                    ? slidesReviewReady
                      ? 'Update Google Slides'
                      : 'Check link'
                    : format.id === 'pptx' && perGroup
                      ? makeCopiesLabel(Object.values(pickedGroups).filter(Boolean).length)
                      : format.id === 'pptx'
                        ? deckButtonLabel({
                            loading: pagesState === 'loading',
                            selectedPages: selectedPageCount,
                            totalPages: totalPageCount,
                            chosenTables: chosen.length,
                            totalTables: current.tables.length,
                          })
                        : format.id === 'gslides'
                          ? 'Export Google Slides'
                          : format.id === 'sav'
                            ? 'Export SPSS data'
                            : format.id === 'dta'
                              ? 'Export Stata data'
                              : format.id === 'scripts'
                                ? 'Export scripts'
                                : `Export ${format.ext.toLowerCase().split(' ')[0]}`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  type Choice = {
    id: string;
    label: string;
    ext: string;
    note?: string;
    soon?: boolean;
    run?: () => Promise<void> | void;
  };
  // The same result in the chosen style: p values, decimals and headings re-printed, no re-run.
  const styled = st
    ? {
        ...current,
        summary: withNote ? restyleProseP(current.summary, st) : '',
        tables: current.tables.map(item => styledTable(item, st.id, { decimals })),
      }
    : current;
  const reported = st ? reportedWriteUp(st, current, { decimals }) : '';
  const table = styled.tables[0];
  const tableHtml = !table
    ? ''
    : st
      ? tableToStyledHtml(table, st.id, {
          number,
          note: withNote ? [reported, styled.summary].filter(Boolean).join(' ') : '',
        })
      : `<table><caption>${caption}</caption><tr>${table.columns
          .map(column => `<th>${column}</th>`)
          .join('')}</tr>${table.rows
          .map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`)
          .join('')}</table>`;
  const copies: Choice[] = [
    ...(svg ? [{ id: 'copy-image', label: 'Copy as image', ext: '' }] : []),
    {
      id: 'copy-table',
      label: kind === 'chart' ? 'Copy data as table' : 'Copy as table (editable)',
      ext: '',
      note: 'Pastes into Word, PowerPoint, Excel, Google Docs or Slides',
      run: async () => {
        const plain = st
          ? documentStyled({ ...current, summary: withNote ? current.summary : '' }, st.id, {
              decimals,
              sentence: withNote,
            })
          : documentMarkdown(current);
        if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
          let png: Blob | null = null;
          if (svg) {
            try {
              png = await svgToPngBlob(svg, 2);
            } catch {
              png = null;
            }
          }
          if (!png && tableHtml) {
            try {
              png = await tableHtmlToPngBlob(tableHtml);
            } catch {
              png = null;
            }
          }
          await navigator.clipboard.write([
            await clipboardItemsForOfficePaste({ html: tableHtml, plain, png }),
          ]);
        } else {
          await copyText(plain);
        }
      },
    },
  ];
  const downloads: Choice[] = [
    { id: 'docx', label: 'Word', ext: '.docx', run: () => server('docx', `${stem}.docx`) },
    {
      id: 'pptx',
      label: 'PowerPoint',
      ext: '.pptx',
      note: runIds.length ? 'One slide · editable chart' : 'Save the analysis first',
      soon: !runIds.length,
      run: () =>
        downloadExport(`/datasets/reports/pipeline/export?format=pptx`, `${stem}.pptx`, {
          method: 'POST',
          body: JSON.stringify({
            ...JSON.parse(exportBody(runIds)),
            single_slide: true,
          }),
        }),
    },
    {
      id: 'xlsx',
      label: 'Excel',
      ext: '.xlsx',
      note: current.tables.length ? 'Editable numbers' : 'No table on this output',
      soon: !current.tables.length,
      run: () => workbookFromRunDocument(current, stem, { datasetId }),
    },
    { id: 'pdf', label: 'PDF', ext: '.pdf', run: () => server('pdf', `${stem}.pdf`) },
    { id: 'html', label: 'HTML', ext: '.html', run: () => server('html', `${stem}.html`) },
    ...(svg
      ? [
          {
            id: 'png',
            label: 'PNG',
            ext: '.png',
            note: '3x',
            run: () => downloadSvg(svg, `${stem}.png`, 3),
          },
          {
            id: 'svg',
            label: 'SVG',
            ext: '.svg',
            run: () => downloadText(`${stem}.svg`, svg, 'image/svg+xml'),
          },
        ]
      : []),
    {
      id: 'csv',
      label: 'CSV',
      ext: '.csv',
      run: () => downloadText(`${stem}.csv`, documentCsv(styled), 'text/csv'),
    },
    {
      id: 'md',
      label: 'Markdown',
      ext: '.md',
      run: () => downloadText(`${stem}.md`, documentMarkdown(styled), 'text/markdown'),
    },
    {
      id: 'apa',
      label: `${(st ?? OUTPUT_STYLES.apa7).label} text`,
      ext: '.txt',
      run: () =>
        downloadText(
          `${stem}-${(st ?? OUTPUT_STYLES.apa7).id}.txt`,
          documentStyled(
            { ...current, summary: withNote ? current.summary : '' },
            (st ?? OUTPUT_STYLES.apa7).id,
            {
              decimals,
              sentence: withNote,
            }
          ),
          'text/plain'
        ),
    },
  ];
  const all = [...copies, ...downloads];
  const picked = all.find(item => item.id === choice) || copies[copies.length - 1];
  if (picked.id === 'copy-image' && svg && !picked.run) {
    picked.run = async () => {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('This browser cannot copy images. Download the PNG instead.');
      }
      const png = await svgToPngBlob(svg, 2);
      await navigator.clipboard.write([
        await clipboardItemsForOfficePaste({
          html: tableHtml || `<img alt="${caption}" />`,
          plain: caption || 'Chart',
          png,
        }),
      ]);
    };
  }
  const choiceRow = (item: Choice) => (
    <label
      key={item.id}
      className="xp-choice"
      data-active={item.id === picked.id || undefined}
      data-soon={item.soon || undefined}
    >
      <RadioGroupItem value={item.id} disabled={item.soon} />
      <span className="xp-choice-copy">
        <span>{item.label}</span>
        {item.note ? <span>{item.note}</span> : null}
      </span>
      {item.ext ? <span className="xp-ext">{item.ext}</span> : null}
    </label>
  );
  const heading =
    kind === 'chart' ? 'Export chart' : kind === 'table' ? 'Export table' : 'Export report';

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="export-dialog xp">
        <DialogHeader className="xp-head">
          <p className="xp-eyebrow">{title}</p>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription className="sr-only">Choose a format and style.</DialogDescription>
          <span className="xp-live">Live preview of what you will get</span>
        </DialogHeader>
        <div className="xp-body">
          <RadioGroup className="xp-col xp-formats" value={picked.id} onValueChange={setChoice}>
            <span className="xp-label">Copy</span>
            {copies.map(choiceRow)}
            <span className="xp-label">Download</span>
            {downloads.map(choiceRow)}
          </RadioGroup>
          <div className="xp-col xp-style">
            <span className="xp-label">Style</span>
            <ChoiceSelect
              aria-label="Style"
              className="flow-input"
              value={style}
              onValueChange={pickStyle}
              options={styleOptions(true)}
            />
            {st && (styleProjectId ?? projectId) && academic !== projectStyle ? (
              <Button
                className="flow-btn"
                type="button"
                onClick={() => {
                  saveProjectOutputStyle(academic, styleProjectId ?? projectId);
                  setProjectStyle(academic);
                }}
              >
                Use {st.label} for this project
              </Button>
            ) : null}
            <label className="xp-field">
              <span>{kind === 'chart' ? 'Figure' : 'Table'} number</span>
              <Input value={number} onChange={event => setNumber(event.target.value)} />
            </label>
            <label className="xp-field">
              <span>Title · italic, title case</span>
              <Textarea
                aria-label="Export title"
                rows={2}
                value={caption}
                onChange={event => setCaption(event.target.value)}
              />
            </label>
            {kind === 'chart' ? (
              <>
                <label className="xp-field">
                  <span>Note</span>
                  <Textarea
                    aria-label="Export note"
                    rows={3}
                    className="xp-note-field"
                    value={note}
                    onChange={event => setNote(event.target.value)}
                  />
                </label>
                <label className="xp-toggle">
                  <span>
                    <strong>Include caption as editable text</strong>
                    <span>
                      Figure number, title and note paste as text, not as part of the image
                    </span>
                  </span>
                  <Switch
                    checked={withNote}
                    onCheckedChange={setWithNote}
                    aria-label="Caption as text"
                  />
                </label>
              </>
            ) : null}
            {kind === 'chart' ? (
              <div className="xp-field">
                <span>Colour</span>
                <div className="xp-segment">
                  <Button type="button" data-active={grayscale} onClick={() => setGrayscale(true)}>
                    Greyscale
                  </Button>
                  <Button
                    type="button"
                    data-active={!grayscale}
                    onClick={() => setGrayscale(false)}
                  >
                    Colour
                  </Button>
                </div>
              </div>
            ) : (
              <label className="xp-field">
                <span>Decimals</span>
                <ChoiceSelect
                  aria-label="Decimals"
                  className="flow-input"
                  value={decimals === null ? '' : String(decimals)}
                  onValueChange={value => setResultDecimals(value === '' ? null : Number(value))}
                  options={[
                    {
                      value: '',
                      label: `${(st ?? OUTPUT_STYLES.apa7).label} default (${(st ?? OUTPUT_STYLES.apa7).defaultDecimals})`,
                    },
                    ...[0, 1, 2, 3, 4].map(places => ({
                      value: String(places),
                      label: String(places),
                    })),
                  ]}
                />
              </label>
            )}
            <label className="xp-toggle" hidden={kind === 'chart'}>
              <span>
                <strong>Italicise statistics</strong>
                <span>n, M, SD, F, p</span>
              </span>
              <Switch
                checked={italics}
                onCheckedChange={setItalics}
                aria-label="Italicise statistics"
              />
            </label>
            <div className="xp-sentence" hidden={kind === 'chart'}>
              <label className="xp-toggle">
                <span>
                  <strong>Results sentence</strong>
                  <span>{(st ?? OUTPUT_STYLES.apa7).label} write-up for your results section</span>
                </span>
                <Switch
                  checked={withNote}
                  onCheckedChange={setWithNote}
                  aria-label="Results sentence"
                />
              </label>
              {withNote ? (
                <Textarea
                  aria-label="Export note"
                  rows={5}
                  value={note}
                  onChange={event => setNote(event.target.value)}
                />
              ) : null}
              {st && withNote && note && restyleProseP(note, st) !== note ? (
                <Button
                  className="flow-btn"
                  type="button"
                  onClick={() => setNote(restyleProseP(note, st))}
                >
                  Print p values as {st.label}
                </Button>
              ) : null}
            </div>
          </div>
          <div className="xp-col xp-preview">
            <div className="xp-preview-head">
              <span>Preview · {st ? st.label : style === 'client' ? 'client' : 'plain'}</span>
              <span>100%</span>
            </div>
            <div className="xp-page" data-style={style} data-italics={italics || undefined}>
              {st && kind !== 'chart' ? (
                <>
                  <p className="xp-number">{tableCaption(st, number, caption)[0]}</p>
                  {tableCaption(st, number, caption)[1] ? (
                    <p className="xp-title">{tableCaption(st, number, caption)[1]}</p>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="xp-number">
                    {kind === 'chart' ? 'Figure' : 'Table'} {number}
                  </p>
                  <p className="xp-title">{caption}</p>
                </>
              )}
              {svg && kind === 'chart' ? (
                <div className="xp-figure" dangerouslySetInnerHTML={{ __html: svg }} />
              ) : null}
              {table && kind !== 'chart' ? (
                <table data-rules={st?.tableRules}>
                  <thead>
                    <tr>
                      {table.columns.map(column => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.slice(0, 12).map(row => (
                      <tr key={row.join('|')}>
                        {row.map((cell, index) => (
                          <td key={`${cell}-${index}`}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {withNote && reported ? (
                <p
                  className="xp-note xp-reported"
                  data-testid="export-reported-result"
                  dangerouslySetInnerHTML={{
                    __html: reportedWriteUp(st, current, {
                      decimals,
                      markup: 'html',
                    }),
                  }}
                />
              ) : null}
              {withNote && note ? (
                <p className="xp-note">
                  <em>{(st ?? OUTPUT_STYLES.apa7).notePrefix}</em>{' '}
                  {st ? restyleProseP(note, st) : note}
                </p>
              ) : null}
              {st && table ? (
                <div className="xp-refs" data-testid="export-references">
                  <strong>{referenceSection(st).heading}</strong>
                  {referenceSection(st).lines.map(line => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <div className="xp-foot">
          <div className="xp-help">
            {error ? (
              <span className="flow-error">{error}</span>
            ) : saved ? (
              <span>{saved}</span>
            ) : (
              <>
                <strong>Paste with ⌘V in Word, PowerPoint, Excel, Google Docs or Slides</strong>
                <span>Captions and notes stay editable text.</span>
              </>
            )}
          </div>
          <Button className="flow-btn" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flow-btn primary"
            type="button"
            disabled={busy !== '' || datasetPending || !picked.run}
            onClick={() => picked.run && save(picked.label, picked.run)}
          >
            {busy
              ? 'Working…'
              : picked.id.startsWith('copy')
                ? picked.id === 'copy-image'
                  ? 'Copy image'
                  : 'Copy table'
                : `Download ${picked.label}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ExportPreview({ table }: { table: RunTable }) {
  return (
    <div className="export-preview">
      <p className="flow-muted">{table.title}</p>
      <div className="outputs-row">
        {table.columns.map(column => (
          <span key={column}>{column}</span>
        ))}
      </div>
      {table.rows.slice(0, 6).map(row => (
        <div key={row.join('|')} className="outputs-row">
          {row.map((cell, index) => (
            <span key={`${cell}-${index}`}>{cell}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function copyText(value: string): Promise<void> {
  return navigator.clipboard.writeText(value);
}

export function figureSvg(table: RunTable | undefined): string {
  if (!table) return '';
  const valueIndex = table.columns.findIndex(column => /mean|percent|%/i.test(column));
  const labelIndex = 0;
  if (valueIndex < 0) return '';
  const points = table.rows
    .map(row => ({ label: row[labelIndex] || '', value: Number(row[valueIndex]) }))
    .filter(point => point.label && Number.isFinite(point.value));
  if (!points.length) return '';
  const min = Math.min(...points.map(point => point.value));
  const max = Math.max(...points.map(point => point.value));
  const span = max === min ? 1 : max - min;
  const rows = points
    .map((point, index) => {
      const y = 28 + index * 28;
      const x = 120 + ((point.value - min) / span) * 280;
      return `<text x="8" y="${y + 4}" font-size="12" fill="#1B1C1A">${point.label}</text><circle cx="${x}" cy="${y}" r="4" fill="#1E6B58" />`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="${Math.max(points.length * 28 + 24, 80)}" viewBox="0 0 440 ${Math.max(points.length * 28 + 24, 80)}">${rows}</svg>`;
}

export function CaptionFields({
  title,
  note,
  onTitle,
  onNote,
}: {
  title: string;
  note: string;
  onTitle: (value: string) => void;
  onNote: (value: string) => void;
}) {
  return (
    <>
      <Input
        aria-label="Export title"
        value={title}
        onChange={event => onTitle(event.target.value)}
      />
      <Textarea
        aria-label="Export note"
        value={note}
        onChange={event => onNote(event.target.value)}
      />
    </>
  );
}
