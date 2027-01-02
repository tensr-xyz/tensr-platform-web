'use client';
import { Loader } from '@/components/molecules/loading';

import '@/components/flow/report-editor-chart-bars.css';
import '@/components/flow/report-editor-notes.css';
import { shownCount } from '@/components/flow/result-tables';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  IMAGE_FILE_TYPES,
  frameForPicture,
  imageFileToDataUrl,
  isAcceptedImageType,
  type StoredPicture,
} from '@/lib/report-image-file';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { LiveValueChip } from '@/components/flow/report-editor-live-chip';
import { OutdatedOutputBadge } from '@/components/flow/outdated-output-badge';
import {
  slideOutputIsOutdated,
  specIdsWithMissingQuestions,
} from '@/components/flow/report-slide-outdated';
import { Textarea } from '@/components/ui/textarea';
import {
  OUTPUT_LANGUAGES,
  ensureFiguresShownLine,
  localiseGrid,
  localiseLabel,
  localiseNote,
} from '@/lib/output-labels';
import { savedTableListPlaceholder, savedTableOptions } from '@/lib/report-table-options';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import { rewriteCommentaryFromTables } from '@/lib/live-text-rewrite';
import { bookFromRunTable } from '@/lib/run-table-book';
import { preferredCardTableTitle } from '@/lib/card-report-blocks';
import { isEditableKeyboardTarget } from '@/utils/keyboard-shortcuts';
import {
  useDatasetTableList,
  useProjectDatasets,
  isTableGoneError,
  LIVE_TEXT_PAGE_ID,
  useLiveTextBooks,
  usePageTableBook,
  useReportDocument,
} from '@/hooks/api/use-project-data';
import { useLiveTextRuns } from '@/hooks/api/use-live-text-runs';
import { invalidateReportDocument, projectQueryKeys } from '@/lib/project-query-cache';
import {
  useReportFilter,
  useReportFilterAppliedAt,
  useReportFilterParam,
  useReportFilterSegmentLabel,
} from '@/stores/report-filter-store';
import {
  liveValueComputedWhenLabel,
  liveValueFilterLabel,
  liveValueSegmentLabel,
  stampLiveValueBindingMeta,
} from '@/lib/live-value-binding-meta';
import {
  addPage,
  alignObjects,
  applyDefaultLabels,
  applyPageTemplate,
  bringObjectForward,
  bringToFront,
  copyObjects,
  copyStyles,
  cssFontStack,
  deleteObject,
  deletePage,
  distributeObjects,
  documentFromPins,
  duplicateObject,
  duplicatePage,
  fitDocumentTextFrames,
  firstValueRowLabel,
  fitPageTextFrames,
  hideTableRow,
  groupPagesIntoSection,
  isHowToReadReportPage,
  insertDynamicText,
  insertImage,
  insertLiveValueAtRange,
  insertPageNumber,
  insertSampleSizeDescription,
  insertChart,
  insertShape,
  insertTable,
  insertTextBox,
  normalizeTextBinding,
  bindCommentary,
  commentaryToRewrite,
  ensureAutoBaseLines,
  listReportTables,
  liveTextSignature,
  liveTextRunIds,
  liveTextSpecIds,
  liveValueSourceTooltip,
  liveValueFromLabel,
  liveValueFromSelectValue,
  liveValueReasonText,
  liveValueShowsLabel,
  type LiveValueSavedTable,
  mergeTableRowsIntoNet,
  nextFreeFrame,
  nextFreeTextFrame,
  PAGE_HEIGHT_IN,
  PAGE_WIDTH_IN,
  PAGE_SIZE_OPTIONS,
  pageAspectRatio,
  reportTableOptionLabel,
  setDocumentPageSize,
  moveObject,
  frameTallEnoughForParagraphs,
  normalizeReportDocument,
  resizeObject,
  hrefOfRange,
  pageHref,
  PAGE_NAV_HREFS,
  pasteObjects,
  replaceRunsText,
  runsForText,
  setRunsHref,
  renameTableRow,
  reorderTableRows,
  refreshLiveText,
  reportDocumentForApi,
  resolveBindingText,
  resolveTextHref,
  sourcesFromBooks,
  savePageAsTemplate,
  sendObjectBackward,
  sendToBack,
  setDefaultLabels,
  setOutputLanguage,
  setPageFooter,
  setTableOutputLanguage,
  tableOutputLanguage,
  setDocumentTheme,
  setObjectHidden,
  setObjectBinding,
  setObjectLiveBinding,
  setObjectText,
  setObjectTextStyle,
  setObjectParagraphList,
  setPageHidden,
  setPageLayout,
  setChartPalette,
  setChartSource,
  setChartType,
  setTableCellFormat,
  setTableEdits,
  setTableNote,
  setTableRules,
  setTableSource,
  setTableStyle,
  sortPages,
  tablePreviewFootnote,
  tablePreviewTitle,
  type DefaultLabels,
  type ListStyle,
  type PinLike,
  type ReportDocument,
  type ReportFrame,
  type ReportObject,
  type ReportPage,
  type ReportShapeType,
  type TextAlign,
  type TextBinding,
  type TextBindingKind,
  type TextBoxStyle,
  type VerticalAlign,
} from '@/lib/report-document';
import { useReportCollab } from '@/hooks/ui/use-report-collab';
import { reportOpsBetween } from '@/lib/report-collab';
import {
  ProvenanceInspectorPanel,
  type SetupAudit,
} from '@/components/flow/provenance-inspector-panel';
import { CellCommentDock } from '@/components/flow/cell-comment-dock';
import { bannerColumns } from '@/lib/flow-survey';
import { provenanceInspectorFromCell, type ProvenanceInspector } from '@/lib/number-trace';
import type { ReportDocument as ReportDocumentShape } from '@/lib/report-document';
import { fitText, frameToPt } from '@/lib/text-fit';
import { slideFontPx } from '@/lib/slide-paint';
import { lineIndexesInRange } from '@/lib/report-text-paragraphs';
import {
  HOUSE_STYLE_OPTIONS,
  TABLE_RULE_CATALOG,
  applyTablePresentation,
  currentRowOrder,
  moveRowInOrder,
  moveRowTo,
  canMergeRowKind,
  rowDropPlacement,
  type RowDropPlacement,
  tableRowsForEditing,
  tableRuleLabel,
  tableRuleSkipReason,
  tableStylePresetLabel,
  withColumnSort,
  withColouredColumn,
  withColouredRows,
  withColumnComparison,
  type SortDirection,
  type TableRule,
  type TableStylePreset,
} from '@/lib/table-presentation';
import {
  canvasGridForTableObject,
  formatPreviewCell,
  type CanvasGrid,
} from '@/lib/table-canvas-grid';
import { ReportLayoutPicker } from '@/components/flow/report-layout-picker';
import {
  ArrangePanel,
  ImageObjectPreview,
  ReportActionMenu,
  ShapeObjectPreview,
} from '@/components/flow/report-canvas-parts';
import {
  BASE_PAGE_PX,
  LAYOUT_ACTIONS,
  RESIZE_HANDLES,
  actionEnabled,
  dragFrames,
  fitPageWidth,
  floatingToolbarPlacement,
  SAVED_TABLE_DRAG_TYPE,
  PINNED_OUTPUT_DRAG_TYPE,
  filterSavedTables,
  frameAtDrop,
  pinnedOutputOptions,
  movePage,
  normalizeImageAddress,
  nudgeDistance,
  objectsInRect,
  pageSignificanceScores,
  pageTreeRows,
  toggleSectionCollapsed,
  rectFromPoints,
  resizeFrame,
  sectionNames,
  selectionBounds,
  shortcutFor,
  stepZoom,
  toggleSelection,
  zoomLabel,
  type CanvasGuide,
  type LayoutActionId,
  type ResizeHandle,
} from '@/lib/report-canvas';
import { ReportThemePanel } from '@/components/flow/report-theme-panel';
import {
  SLIDES_CHART_TYPES,
  SLIDES_COLOURBLIND_PALETTE,
  slidesChartPaletteMode,
} from '@/lib/slides-chart-settings';
import '@/components/flow/report-editor-chart-settings.css';
import '@/components/flow/report-editor-list.css';
import '@/components/flow/report-editor-live-value.css';
import '@/components/flow/report-curve-chart.css';
import '@/components/flow/report-editor-load-states.css';
import '@/components/flow/report-editor-page-size.css';
import '@/components/flow/report-editor-pyramid.css';
import '@/components/flow/report-editor-table-fit.css';
import '@/components/flow/report-overlap-banner.css';
import {
  pageHasSevereOverlap,
  repairDocumentForOpen,
  tidyDocumentPage,
} from '@/lib/report-page-layout';
import { pyramidSeriesFromBannerBook } from '@/lib/report-pyramid';
import {
  calcBindingPayload,
  calcCellsFromBook,
  calcFnLabel,
  type CalcFn,
} from '@/lib/report-calc-objects';
import '@/components/flow/report-calc-objects.css';
import {
  fitTableToFrame,
  isValueCellText,
  pageHasBaseLineFor,
  slideTableHeadline,
  tableColumnShares,
} from '@/lib/report-table-fit';
import { registerReportDocumentFlush } from '@/lib/report-document-flush';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/rest';
import { Segmented } from '@/components/ui/segmented';
import { chartFromBannerBook } from '@/lib/flow-result-charts';
import { highlightCategoryFills, HIGHLIGHT_PEER_GREY } from '@/lib/project-highlight';
import { getPageLayout } from '@/lib/report-theme';
import { isBaseChartLabel, slideTableFromRunTable } from '@/components/flow/run-document';

const STYLE_PRESETS: { id: string; label: string; style: Partial<TextBoxStyle> }[] = [
  { id: 'headline', label: 'Headline', style: { fontFamily: 'Inter', fontSizePt: 22, bold: true } },
  { id: 'body', label: 'Body', style: { fontFamily: 'Inter', fontSizePt: 14, bold: false } },
  {
    id: 'caption',
    label: 'Caption',
    style: { fontFamily: 'Inter', fontSizePt: 11, bold: false, color: '#6A6B66' },
  },
  { id: 'title', label: 'Title', style: { fontFamily: 'Inter', fontSizePt: 28, bold: true } },
];

const COLOURS = [
  { label: 'Ink', value: '#1B1C1A' },
  { label: 'Muted', value: '#6A6B66' },
  { label: 'Accent', value: '#1E6B58' },
  { label: 'Warn', value: '#A15C12' },
];

const FONT_FAMILIES = [
  'Inter',
  'System Sans-Serif',
  'Times New Roman',
  'System Monospace',
  'JetBrains Mono',
  'Menlo',
];

const FONT_SIZES = [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44];

const LINE_SPACINGS = [1, 1.15, 1.5, 2];

const ALIGN_OPTIONS: { value: TextAlign; label: string }[] = [
  { value: 'left', label: 'Align left' },
  { value: 'center', label: 'Align centre' },
  { value: 'right', label: 'Align right' },
];

const VERTICAL_ALIGN_OPTIONS: { value: VerticalAlign; label: string }[] = [
  { value: 'top', label: 'Align top' },
  { value: 'middle', label: 'Align middle' },
  { value: 'bottom', label: 'Align bottom' },
];

const FLOATING_BAR_SIZE = { w: 372, h: 36 };
const FLOATING_BAR_ACTIONS: LayoutActionId[] = [
  'duplicate',
  'hide',
  'bring_forward',
  'send_backward',
];
const FLOATING_BAR_LABELS: Partial<Record<LayoutActionId, string>> = {
  hide: 'Hide',
  bring_forward: 'Forward',
  send_backward: 'Back',
};

function emptyDocument(): ReportDocument {
  return addPage(normalizeReportDocument({}), { title: 'Page 1', layoutId: 'title_and_content' });
}

/** No saved pages and no pins — keep the Slides chrome, do not invent a blank page. */
function emptyShell(): ReportDocument {
  return normalizeReportDocument({});
}

function ensurePages(document: ReportDocument): ReportDocument {
  return document.pages.length ? document : emptyDocument();
}

function materializeForFirstPaint(document: ReportDocument): ReportDocument {
  // TEN-299: a stored page can still be a thin table, a detached base, or glued
  // live text. Repair on open so Slides does not wait for a later GET.
  const repaired = repairDocumentForOpen(document);
  const firstId = repaired.pages[0]?.id;
  if (!firstId) return repaired;
  return fitPageTextFrames(repaired, firstId);
}

function objectPlainText(obj: ReportObject): string {
  if (obj.runs.length) return obj.runs.map(run => run.text).join('');
  return obj.text;
}

/** The words of a text box a link applies to: a range typed over, or the whole box. */
type TextRange = { id: string; start: number; end: number };

function withObjectHref(
  document: ReportDocument,
  pageId: string,
  objectId: string,
  href: string | null,
  range?: { start: number; end: number } | null
): ReportDocument {
  const page = document.pages.find(item => item.id === pageId);
  const obj = page?.objects.find(item => item.id === objectId);
  if (!obj) return document;
  const text = objectPlainText(obj) || 'Link';
  const base = runsForText(text, obj.runs, obj.textStyle);
  const whole = { start: 0, end: text.length };
  const target = range && range.end > range.start ? range : whole;
  return setObjectText(document, pageId, objectId, {
    text,
    runs: setRunsHref(base, target.start, target.end, href),
  });
}

/** The link on the selected words, or on the box when no words are selected. */
function linkForTarget(obj: ReportObject, range: TextRange | null): string {
  if (range && range.id === obj.id && range.end > range.start) {
    return hrefOfRange(
      runsForText(objectPlainText(obj), obj.runs, obj.textStyle),
      range.start,
      range.end
    );
  }
  return objectHref(obj);
}

function objectHref(obj: ReportObject): string {
  const fromRun = obj.runs.find(run => run.href)?.href;
  return fromRun || '';
}

function kindLabel(kind: ReportObject['kind']): string {
  if (kind === 'text') return 'Text';
  if (kind === 'table') return 'Table';
  if (kind === 'chart') return 'Chart';
  if (kind === 'image') return 'Image';
  return 'Shape';
}

function objectBinding(obj: ReportObject | null | undefined): TextBinding | null {
  if (!obj) return null;
  if (obj.binding) return obj.binding;
  return obj.runs.find(run => run.binding)?.binding || null;
}

function tableSourceLabel(table: ReportObject, index: number, pageTitle: string): string {
  return reportTableOptionLabel({ indexOnPage: index, pageTitle });
}

/**
 * Which cell a new live value reads. A renamed row wins, then the first answer row of
 * the table as loaded. With no book yet the row is left open and the Total column
 * answers, so the value never points at a placeholder name that no table holds.
 */
function defaultCellKeys(table: ReportObject | null, defaults: DefaultLabels, book?: unknown) {
  const edits = table?.tableEdits;
  const renamed = edits ? Object.values(edits.renames).find(label => String(label).trim()) : '';
  const rowKey = String(renamed || firstValueRowLabel(book) || '').trim();
  const colKey = String(defaults.total || 'Total').trim() || 'Total';
  return { rowKey, colKey };
}

const YES_NO_POSITIVE = /^(yes|y|true|agree|aware|selected)$/i;
const YES_NO_NEGATIVE = /^(no|n|false|disagree|not aware|unaware|not selected)$/i;

/** Yes/No (and Selected/Not selected) pairs lead with the affirmative row. */
export function preferAffirmativeRowFirst<T extends { label?: string; kind?: string }>(
  rows: T[]
): T[] {
  const values = rows.filter(row => {
    const kind = String(row.kind || 'value');
    return kind === 'value' || kind === '';
  });
  if (values.length !== 2) return rows;
  const [first, second] = values;
  const a = String(first?.label || '').trim();
  const b = String(second?.label || '').trim();
  if (!YES_NO_NEGATIVE.test(a) || !YES_NO_POSITIVE.test(b)) return rows;
  const firstAt = rows.indexOf(first!);
  const secondAt = rows.indexOf(second!);
  if (firstAt < 0 || secondAt < 0 || firstAt === secondAt) return rows;
  const next = [...rows];
  next[firstAt] = second!;
  next[secondAt] = first!;
  return next;
}

export { formatPreviewCell };

/** Compact percent grid from a saved banner book. Never invents placeholder rows. */
export function previewGridFromBannerBook(
  book: Record<string, unknown> | null | undefined
): string[][] {
  if (!book || typeof book !== 'object') return [];
  const banners = (Array.isArray(book.banner_columns) ? book.banner_columns : []).filter(
    col => col && typeof col === 'object'
  ) as Array<{ id?: string; label?: string; kind?: string }>;
  const header = ['', ...banners.map(col => String(col.label || col.id || '').trim() || 'Column')];
  const rowsOut: string[][] = [header];
  const kindById = new Map(
    banners.map(
      col =>
        [
          String(col.id || ''),
          String(col.kind || '')
            .trim()
            .toLowerCase(),
        ] as const
    )
  );

  const bookRows = Array.isArray(book.rows) ? book.rows : [];
  if (bookRows.length) {
    const ordered = preferAffirmativeRowFirst(
      bookRows.filter(raw => raw && typeof raw === 'object') as Array<{
        label?: string;
        id?: string;
        kind?: string;
        cells?: Array<{ banner_id?: string; percent?: number | null; kind?: string }>;
      }>
    );
    for (const row of ordered.slice(0, 12)) {
      if (String(row.kind || '') === 'header') continue;
      const cells = Array.isArray(row.cells) ? row.cells : [];
      const byBanner = new Map(
        cells.map(cell => {
          const bannerId = String(cell.banner_id || '');
          const kind = String(cell.kind || kindById.get(bannerId) || '');
          return [bannerId, formatPreviewCell(cell.percent, kind)] as const;
        })
      );
      rowsOut.push([
        String(row.label || row.id || '').trim() || 'Row',
        ...banners.map(col => byBanner.get(String(col.id || '')) || '—'),
      ]);
    }
    return rowsOut.length > 1 ? rowsOut : [];
  }

  const cells = (Array.isArray(book.cells) ? book.cells : []).filter(
    cell => cell && typeof cell === 'object'
  ) as Array<{
    stub_row_id?: string;
    stub_label?: string;
    banner_id?: string;
    percent?: number | null;
    kind?: string;
  }>;
  if (!cells.length || !banners.length) return [];
  const stubOrder: string[] = [];
  const stubLabels = new Map<string, string>();
  for (const cell of cells) {
    const stubId = String(cell.stub_row_id || cell.stub_label || '').trim();
    if (!stubId) continue;
    if (!stubLabels.has(stubId)) {
      stubOrder.push(stubId);
      stubLabels.set(stubId, String(cell.stub_label || stubId).trim() || stubId);
    }
  }
  for (const stubId of stubOrder.slice(0, 12)) {
    rowsOut.push([
      stubLabels.get(stubId) || stubId,
      ...banners.map(col => {
        const hit = cells.find(
          cell =>
            String(cell.stub_row_id || cell.stub_label || '') === stubId &&
            String(cell.banner_id || '') === String(col.id || '')
        );
        if (!hit) return '—';
        const kind = String(hit.kind || kindById.get(String(col.id || '')) || '');
        return formatPreviewCell(hit.percent, kind);
      }),
    ]);
  }
  return rowsOut.length > 1 ? rowsOut : [];
}

/** Apply object rules/edits then build the page preview grid. */
export function previewGridForTableObject(
  book: Record<string, unknown> | null | undefined,
  obj: Pick<ReportObject, 'tableStyle' | 'tableRules' | 'tableEdits'>,
  labels?: { defaultLabels?: DefaultLabels; outputLanguage?: string }
): string[][] {
  if (!book || typeof book !== 'object') return [];
  return previewGridFromBannerBook(
    applyTablePresentation(book, {
      style: obj.tableStyle,
      rules: obj.tableRules,
      edits: obj.tableEdits,
      defaultLabels: labels?.defaultLabels,
      outputLanguage: labels?.outputLanguage,
    })
  );
}

function RunTableGrid({
  rows,
  style,
  banded,
  minimal,
}: {
  rows: string[][];
  style: ReportObject['tableStyle'];
  banded: boolean;
  minimal: boolean;
}) {
  return (
    <table
      style={{
        fontFamily: cssFontStack(style.fontFamily),
        fontSize: `${slideFontPx(Math.max(8, style.fontSizePt - 1))}px`,
        color: style.bodyColor,
        borderColor: style.borderColor,
        borderWidth: minimal ? 0 : style.borderWidthPt,
      }}
    >
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((cell, colIndex) => {
              const isHeader = rowIndex === 0;
              const shade = banded && !isHeader && rowIndex % 2 === 0;
              return (
                <td
                  key={colIndex}
                  style={{
                    background: isHeader ? style.headerFill : shade ? '#F6F6F3' : style.bodyFill,
                    color: isHeader ? style.headerColor : style.bodyColor,
                    borderColor: style.borderColor,
                    fontWeight: isHeader ? 600 : 400,
                    // Correlation cells put p and n under r; keep short labels readable.
                    whiteSpace: String(cell || '').includes('\n') ? 'pre-line' : undefined,
                  }}
                >
                  {cell}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Page-table grid from analysis-run tables: axes show variable labels, never
 * bare indexes. Expands a legacy Columns key when the matrix was numbered.
 * Crosstab slides drop base rows and idx tails; Total+audience keeps both headers.
 */
export function labelledPageTableFromRunTables(
  tables: Array<{ title?: string; columns?: string[]; rows?: string[][] }> | null | undefined,
  options?: { audienceLabel?: string; op?: string; baseFooter?: string }
): { title: string; rows: string[][]; baseFooter?: string } | null {
  if (!Array.isArray(tables) || !tables.length) return null;
  const keyMap = new Map<string, string>();
  for (const table of tables) {
    if (String(table?.title || '').trim() !== 'Columns') continue;
    for (const row of table.rows || []) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const number = String(row[0] ?? '').trim();
      const label = String(row[1] ?? '').trim();
      if (number && label) keyMap.set(number, label);
    }
  }
  // TEN-96 C7: card types declare which table the slide shows.
  const wantedCard = preferredCardTableTitle(options?.op)?.toLowerCase();
  const preferredCard = wantedCard
    ? tables.find(
        table =>
          String(table?.title || '')
            .trim()
            .toLowerCase() === wantedCard
      )
    : undefined;
  // MaxDiff / preference-share runs: prefer the share table the criterion asks for
  // on Add to Report, not Utilities or another matrix that happens to be first.
  const preferredShare = tables.find(table => {
    const title = String(table?.title || '')
      .trim()
      .toLowerCase();
    return title === 'preference share';
  });
  const primary =
    preferredCard ||
    preferredShare ||
    tables.find(table => {
      const title = String(table?.title || '').trim();
      return title && title !== 'Columns';
    }) ||
    tables[0];
  if (!primary) return null;
  // Card tables already carry labels — never remap Item/Driver through a
  // Columns key-map from another question (TEN-279 C4 / TEN-96 C7).
  const primaryTitle = String(primary.title || '')
    .trim()
    .toLowerCase();
  const skipKeyMap =
    primaryTitle === 'preference share' ||
    primaryTitle === 'driver importance' ||
    primaryTitle === 'attribute importance' ||
    primaryTitle === 'incremental reach' ||
    primaryTitle === 'selected items' ||
    primaryTitle === 'price curves' ||
    primaryTitle === 'purchase curve' ||
    primaryTitle === 'best and worst counts' ||
    primaryTitle.startsWith('best and worst counts');
  const resolve = (cell: unknown): string => {
    const text = cell == null ? '' : String(cell);
    const trimmed = text.trim();
    if (skipKeyMap) return text;
    return keyMap.get(trimmed) || text;
  };
  const resolvedRaw = {
    title: String(primary.title || '').trim(),
    columns: (primary.columns || []).map(resolve),
    rows: (primary.rows || []).map(row => {
      if (!Array.isArray(row) || !row.length) return [] as string[];
      // Counts arrive as engine text: 6.07651e+06 reads as 6,076,510 on the page.
      return [
        resolve(row[0]),
        ...row.slice(1).map(cell => (cell == null ? '' : shownCount(String(cell)))),
      ];
    }),
  };
  // Drop empty / "*" significance spacer columns from legacy engine matrices.
  const keepIndexes = resolvedRaw.columns
    .map((column, index) => ({ column, index }))
    .filter(({ column, index }) => index === 0 || (column.trim() !== '' && column.trim() !== '*'))
    .map(({ index }) => index);
  const resolved = {
    title: resolvedRaw.title,
    columns: keepIndexes.map(index => resolvedRaw.columns[index] || ''),
    rows: resolvedRaw.rows.map(row => keepIndexes.map(index => row[index] || '')),
  };
  const hasBaseRows = resolved.rows.some(row => isBaseChartLabel((row[0] || '').trim()));
  const shareHeaders = resolved.columns.filter(
    (column, index) => index > 0 && !/\bindex\b|idx\b/i.test(column)
  );
  if (hasBaseRows || shareHeaders.length > 1 || options?.audienceLabel) {
    const slide = slideTableFromRunTable(resolved, { audienceLabel: options?.audienceLabel });
    if (slide) {
      return {
        title: slide.title,
        rows: [slide.columns, ...slide.rows],
        baseFooter: String(options?.baseFooter || '').trim(),
      };
    }
  }
  if (!resolved.columns.length && !resolved.rows.length) return null;
  return {
    title: resolved.title,
    rows: resolved.columns.length ? [resolved.columns, ...resolved.rows] : resolved.rows,
  };
}

type TableRowActions = {
  selectedRowIds: string[];
  onRowClick: (rowId: string, event: ReactMouseEvent<HTMLElement>) => void;
  onCellContextMenu: (rowId: string, columnId: string, event: ReactMouseEvent<HTMLElement>) => void;
  /** Drag a row: above or below another row to move it, onto the middle to merge into a NET. */
  onRowDrop?: (
    draggedId: string,
    targetId: string,
    placement: RowDropPlacement,
    shownRowIds: string[]
  ) => void;
};

const TableFitContext = createContext<{
  headers: string[] | null;
  overflows: boolean;
  columnShares: number[] | null;
}>({ headers: null, overflows: false, columnShares: null });

/** Live table on the page: rule colours, per-cell format, frozen header, row actions. */
function LiveTableGrid({
  grid,
  style,
  minimal,
  actions,
  onValueCell,
}: {
  grid: CanvasGrid;
  style: ReportObject['tableStyle'];
  minimal: boolean;
  actions?: TableRowActions;
  onValueCell?: (rowId: string, columnId: string, text: string) => void;
}) {
  const fit = useContext(TableFitContext);
  const columnIds = grid.rows[0]?.cells.map(cell => cell.columnId) ?? [];
  const columnShares =
    fit.columnShares && fit.columnShares.length === columnIds.length
      ? fit.columnShares
      : tableColumnShares(columnIds.length);
  const borderWidth = minimal ? 0 : style.borderWidthPt;
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ rowId: string; placement: RowDropPlacement } | null>(
    null
  );
  const kindOf = (rowId: string) => grid.rows.find(row => row.id === rowId)?.kind;
  const dropAllowed = (targetId: string, placement: RowDropPlacement) =>
    Boolean(dragId) &&
    dragId !== targetId &&
    (placement !== 'onto' ||
      (canMergeRowKind(kindOf(dragId!)) && canMergeRowKind(kindOf(targetId))));
  const endDrag = () => {
    setDragId(null);
    setDropHint(null);
  };
  return (
    <div className="report-editor-table-scroll" data-frozen={style.freezeHeader}>
      <table
        data-testid="report-table-grid"
        style={{
          fontFamily: cssFontStack(style.fontFamily),
          fontSize: `${slideFontPx(Math.max(8, style.fontSizePt - 1))}px`,
          color: style.bodyColor,
          borderColor: style.borderColor,
          borderWidth,
        }}
      >
        <colgroup>
          {columnIds.map((columnId, index) => (
            <col
              key={`${columnId}-${index}`}
              style={{
                // The label column gets the most room so a long answer wraps, not cuts off.
                width: style.columnWidths[columnId]
                  ? `${style.columnWidths[columnId]}px`
                  : `${(columnShares[index] ?? 0) * 100}%`,
              }}
            />
          ))}
        </colgroup>
        <tbody>
          {grid.rows.map(row => {
            const selected = actions?.selectedRowIds.includes(row.id) ?? false;
            return (
              <tr
                key={row.id}
                data-row-id={row.header ? undefined : row.id}
                data-kind={row.kind}
                data-selected={selected || undefined}
                data-sticky={row.header && style.freezeHeader ? 'true' : undefined}
                data-dragging={dragId === row.id || undefined}
                data-drop={dropHint?.rowId === row.id ? dropHint.placement : undefined}
                draggable={actions?.onRowDrop && !row.header ? true : undefined}
                onDragStart={
                  actions?.onRowDrop && !row.header
                    ? event => {
                        event.stopPropagation();
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', row.id);
                        setDragId(row.id);
                      }
                    : undefined
                }
                onDragOver={
                  actions?.onRowDrop && !row.header
                    ? event => {
                        const box = event.currentTarget.getBoundingClientRect();
                        const placement = rowDropPlacement(event.clientY - box.top, box.height);
                        if (!dropAllowed(row.id, placement)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        setDropHint(current =>
                          current?.rowId === row.id && current.placement === placement
                            ? current
                            : { rowId: row.id, placement }
                        );
                      }
                    : undefined
                }
                onDrop={
                  actions?.onRowDrop && !row.header
                    ? event => {
                        event.preventDefault();
                        event.stopPropagation();
                        const box = event.currentTarget.getBoundingClientRect();
                        const placement = rowDropPlacement(event.clientY - box.top, box.height);
                        if (dragId && dropAllowed(row.id, placement)) {
                          actions.onRowDrop?.(
                            dragId,
                            row.id,
                            placement,
                            grid.rows.filter(item => !item.header).map(item => item.id)
                          );
                        }
                        endDrag();
                      }
                    : undefined
                }
                onDragEnd={endDrag}
                style={{
                  height: style.rowHeights[row.id] ? `${style.rowHeights[row.id]}px` : undefined,
                }}
              >
                {row.cells.map((cell, colIndex) => {
                  const isHeader = row.header;
                  const customBorder = cell.borderColor != null || cell.borderWidthPt != null;
                  const shownText =
                    isHeader && fit.headers && fit.headers[colIndex] != null
                      ? fit.headers[colIndex]!
                      : cell.text;
                  const valueCell = !isHeader && colIndex > 0 && isValueCellText(shownText);
                  return (
                    <td
                      key={`${cell.columnId}-${colIndex}`}
                      data-column-id={cell.columnId || undefined}
                      data-formatted={cell.fill || cell.color || cell.bold ? 'true' : undefined}
                      data-value={valueCell ? 'true' : undefined}
                      title={
                        isHeader && shownText !== cell.text && cell.text ? cell.text : undefined
                      }
                      style={{
                        background: cell.fill || (isHeader ? style.headerFill : style.bodyFill),
                        color: cell.color || (isHeader ? style.headerColor : style.bodyColor),
                        fontWeight:
                          cell.bold != null ? (cell.bold ? 700 : 400) : isHeader ? 600 : 400,
                        borderColor: cell.borderColor || style.borderColor,
                        ...(customBorder
                          ? {
                              borderStyle: 'solid',
                              borderWidth: `${cell.borderWidthPt ?? style.borderWidthPt}pt`,
                            }
                          : {}),
                        textAlign: colIndex === 0 ? 'left' : 'right',
                      }}
                      onClick={
                        onValueCell && valueCell
                          ? event => {
                              onValueCell(row.id, cell.columnId, shownText);
                              if (actions && !isHeader) actions.onRowClick(row.id, event);
                            }
                          : actions && !isHeader
                            ? event => actions.onRowClick(row.id, event)
                            : undefined
                      }
                      onContextMenu={
                        actions
                          ? event => actions.onCellContextMenu(row.id, cell.columnId, event)
                          : undefined
                      }
                    >
                      {shownText}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      {grid.hiddenBodyRows > 0 ? (
        <span className="report-editor-table-meta">
          {grid.hiddenBodyRows} more {grid.hiddenBodyRows === 1 ? 'row' : 'rows'} not shown on the
          page
        </span>
      ) : null}
    </div>
  );
}

type RunTablePage = { title: string; rows: string[][]; footer: string };

/** The table an analysis result gave, as the page shows it (labels, no codes). */
function useRunTablePage(runId: string, datasetId?: string | null) {
  // A report filter re-runs the pinned analysis on the kept respondents (TEN-149 C3).
  const reportFilter = useReportFilterParam(datasetId);
  return useQuery({
    queryKey: ['report-run-table', runId, reportFilter || ''],
    enabled: Boolean(runId),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<RunTablePage | null> => {
      const { fetchAnalysisRun } = await import('@/lib/analysis-runs');
      const run = await fetchAnalysisRun(runId, { reportFilter });
      if (!run) return null;
      const { runDocument } = await import('@/components/flow/run-document');
      const document = runDocument({
        op: run.op,
        title: run.report?.meta?.title,
        report: run.report,
        result: run.result,
        created_at: run.created_at,
      });
      const labelled = labelledPageTableFromRunTables(document.tables, {
        op: run.op || document.op || '',
        baseFooter: document.baseFooter,
      });
      if (!labelled?.rows.length) return null;
      return {
        title: labelled.title || document.title || '',
        rows: labelled.rows,
        footer: labelled.baseFooter || '',
      };
    },
  });
}

function AnalysisRunTablePreview({
  obj,
  runId,
  datasetId,
  style,
  pinFooter,
  defaultLabels,
  outputLanguage,
  rowActions,
  frame,
  hideBase,
  onInspectCell,
}: {
  obj: ReportObject;
  runId: string;
  datasetId?: string | null;
  style: ReportObject['tableStyle'];
  pinFooter?: string;
  defaultLabels?: DefaultLabels;
  outputLanguage?: string;
  rowActions?: TableRowActions;
  frame?: ReportFrame;
  /** The page has its own base line, so the table leaves its own out. */
  hideBase?: boolean;
  onInspectCell?: (info: {
    book: Record<string, unknown>;
    rowId: string;
    columnId: string;
    text: string;
  }) => void;
}) {
  const query = useRunTablePage(runId, datasetId);
  const page = query.data || null;
  const book = useMemo(() => bookFromRunTable(page?.rows), [page]);
  const grid = useMemo(
    () =>
      canvasGridForTableObject(book as Record<string, unknown> | undefined, obj, {
        defaultLabels,
        outputLanguage,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      book,
      obj.tableRules,
      obj.tableEdits,
      obj.tableStyle,
      defaultLabels?.net,
      defaultLabels?.total,
      outputLanguage,
    ]
  );
  if (query.isPending) {
    return (
      <div className="report-editor-table-skeleton" aria-busy="true" aria-label="Preparing table">
        <div className="report-editor-table-skeleton-bar" />
        <div className="report-editor-table-skeleton-bar" />
        <div className="report-editor-table-skeleton-bar" />
      </div>
    );
  }
  if (query.isError || !page?.rows.length) {
    return (
      <div className="report-editor-table-error" data-testid="report-editor-table-error">
        <p className="report-editor-table-error-title">Couldn't load this table</p>
        <p className="flow-muted">The slide is still here. Retry to fetch the numbers again.</p>
        <Button type="button" className="flow-btn primary" onClick={() => void query.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  const liveCaption = book
    ? tablePreviewFootnote(book as Record<string, unknown>, {
        withoutBase: hideBase,
        language: outputLanguage,
        customNote: obj.tableNote || '',
      })
    : '';
  const rawCaption = (liveCaption || pinFooter || page.footer || '').trim();
  const caption = localiseNote(rawCaption, { language: outputLanguage });
  const tableTitle = slideTableHeadline(
    localiseNote(page.title || '', { language: outputLanguage })
  );
  const minimal = style.preset === 'compact';
  const shownRows = book
    ? grid.rows.map(row => row.cells.map(cell => cell.text))
    : localiseGrid(page.rows, { language: outputLanguage, renames: defaultLabels });
  return (
    <FitToFrame
      rows={shownRows}
      frame={frame}
      fontSizePt={style.fontSizePt}
      title={tableTitle}
      caption={caption}
      hasMoreNote={grid.hiddenBodyRows > 0}
      columnWidths={(grid.rows[0]?.cells || []).map(cell => style.columnWidths[cell.columnId])}
    >
      <div className="report-editor-table-preview" data-preset={style.preset} data-phase="ready">
        {tableTitle ? <p className="report-editor-table-title">{tableTitle}</p> : null}
        {!book ? (
          // Results that are not a grid of answers by columns (for example one line of text).
          <RunTableGrid
            rows={localiseGrid(page.rows, { language: outputLanguage, renames: defaultLabels })}
            style={style}
            banded={style.preset === 'banded'}
            minimal={minimal}
          />
        ) : grid.rows.length ? (
          <LiveTableGrid
            grid={grid}
            style={style}
            minimal={minimal}
            actions={rowActions}
            onValueCell={
              onInspectCell && book
                ? (rowId, columnId, text) =>
                    onInspectCell({
                      book: book as Record<string, unknown>,
                      rowId,
                      columnId,
                      text,
                    })
                : undefined
            }
          />
        ) : (
          <p className="report-editor-table-empty">Every row or column of this table is hidden.</p>
        )}
        {caption ? <p className="report-editor-chart-footer">{caption}</p> : null}
      </div>
    </FitToFrame>
  );
}

/** Share bars for a slide chart: one series on Total, or categories of a multi-stub Yes chart. */
export function shareBarsFromBannerBook(
  book: Record<string, unknown> | null | undefined
): Array<{ label: string; percent: number }> {
  if (!book || typeof book !== 'object') return [];
  const chart = chartFromBannerBook(book);
  if (chart && chart.kind === 'bar_grouped') {
    const categories = Array.isArray(chart.categories) ? chart.categories.map(String) : [];
    const series = Array.isArray(chart.series) ? chart.series : [];
    if (series.length === 1 && categories.length) {
      const values = Array.isArray(series[0]?.values) ? series[0]!.values : [];
      return preferAffirmativeRowFirst(
        categories.map((label, index) => ({
          label,
          kind: 'value',
          percent: Number(values[index]) || 0,
        }))
      ).map(item => ({ label: item.label, percent: item.percent }));
    }
    if (categories.length <= 1 && series.length) {
      return preferAffirmativeRowFirst(
        series.map(item => ({
          label: String(item?.name || '').trim() || 'Series',
          kind: 'value',
          percent: Number(Array.isArray(item?.values) ? item.values[0] : 0) || 0,
        }))
      ).map(item => ({ label: item.label, percent: item.percent }));
    }
  }
  const banners = (Array.isArray(book.banner_columns) ? book.banner_columns : []).filter(
    col => col && typeof col === 'object'
  ) as Array<{ id?: string; label?: string }>;
  const groupCols = banners.filter(col => {
    const id = String(col.id || '').trim();
    return id && id !== 'total';
  });
  const rowsForGroups = preferAffirmativeRowFirst(
    (Array.isArray(book.rows) ? book.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<{
      label?: string;
      kind?: string;
      cells?: Array<{ banner_id?: string; percent?: number | null }>;
    }>
  );
  // A comparison chart draws every group, not only the total.
  if (groupCols.length >= 2) {
    const grouped: Array<{ label: string; percent: number }> = [];
    for (const row of rowsForGroups) {
      const kind = String(row.kind || 'value');
      if (['header', 'base', 'mean', 'net', 'sd'].includes(kind)) continue;
      const label = String(row.label || '').trim();
      if (!label) continue;
      for (const col of groupCols) {
        const cell = (Array.isArray(row.cells) ? row.cells : []).find(
          item => String(item.banner_id || '') === String(col.id || '')
        );
        const percent = Number(cell?.percent);
        if (!Number.isFinite(percent)) continue;
        grouped.push({
          label: `${label} · ${String(col.label || col.id || '').trim()}`,
          percent,
        });
      }
    }
    if (grouped.length) return grouped;
  }
  // Total when there is one; otherwise the first column, so a crosstab with no Total
  // column still draws instead of leaving an empty chart frame.
  const totalId =
    banners.find(col => String(col.id || '') === 'total')?.id || String(banners[0]?.id || '');
  if (!totalId) {
    // Theme tables saved before the banner book keep the share on the row.
    const direct: Array<{ label: string; percent: number }> = [];
    for (const row of Array.isArray(book.rows) ? book.rows : []) {
      if (!row || typeof row !== 'object') continue;
      const label = String((row as { label?: unknown }).label || '').trim();
      const percent = Number((row as { percent?: unknown }).percent);
      if (!label || !Number.isFinite(percent)) continue;
      direct.push({ label, percent });
    }
    return direct.slice(0, 12);
  }
  const rows = preferAffirmativeRowFirst(
    (Array.isArray(book.rows) ? book.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<{
      label?: string;
      kind?: string;
      cells?: Array<{ banner_id?: string; percent?: number | null }>;
    }>
  );
  const bars: Array<{ label: string; percent: number }> = [];
  for (const row of rows) {
    const kind = String(row.kind || 'value');
    if (['header', 'base', 'mean', 'net', 'sd'].includes(kind)) continue;
    const label = String(row.label || '').trim();
    if (!label) continue;
    const cell = (Array.isArray(row.cells) ? row.cells : []).find(
      item => String(item.banner_id || '') === totalId
    );
    const percent = Number(cell?.percent);
    if (!Number.isFinite(percent)) continue;
    bars.push({ label, percent });
  }
  return bars.slice(0, 12);
}

function ChartObjectPreview({
  obj,
  pins,
  datasetId,
  pageId,
  themePalette,
  projectHighlight,
  staleSpecIds,
  onUpdateOutdated,
}: {
  obj: ReportObject;
  pins: PinLike[];
  datasetId: string | null;
  pageId: string;
  themePalette?: string[];
  /** Project highlighted answer: that bar uses the accent, the rest grey. */
  projectHighlight?: string;
  staleSpecIds?: ReadonlySet<string>;
  onUpdateOutdated?: () => void;
}) {
  const pin =
    pins.find(
      item =>
        (obj.pinId && String(item.id || '') === obj.pinId) ||
        (obj.runId && String(item.runId || item.run_id || '') === obj.runId)
    ) || null;
  const specId = String(obj.tableSpecId || '').trim();
  const tableQuery = usePageTableBook(datasetId, pageId, specId);
  // A report filter re-runs the linked table: never keep painting a frozen pin
  // snapshot while the live book describes the kept respondents (TEN-152).
  const reportFilterParam = useReportFilterParam(datasetId);
  const pinBars = (pin?.bars || []).filter(bar => {
    const label = String(bar?.label || '').trim();
    return label && !isBaseChartLabel(label);
  });
  const liveBars = useMemo(
    () => (tableQuery.data ? shareBarsFromBannerBook(tableQuery.data) : []),
    [tableQuery.data]
  );
  const pyramid = useMemo(
    () =>
      obj.chartType === 'pyramid' && tableQuery.data
        ? pyramidSeriesFromBannerBook(tableQuery.data as Record<string, unknown>)
        : null,
    [obj.chartType, tableQuery.data]
  );
  // Under a report filter, never paint the pin's frozen bars — wait for the live book.
  // A pin that stored only totals must not hide the comparison groups on the live book.
  const filterOn = Boolean(reportFilterParam);
  const liveHasGroups = liveBars.some(bar => String(bar.label || '').includes(' · '));
  let bars =
    filterOn || liveHasGroups
      ? liveBars.length
        ? liveBars
        : pinBars
      : pinBars.length
        ? pinBars
        : liveBars;
  if (obj.chartType === 'sorted_bar' || obj.chartType === 'mean_bar') {
    bars = [...bars].sort((a, b) => (Number(b.percent) || 0) - (Number(a.percent) || 0));
  }
  const palette =
    obj.chartPalette && obj.chartPalette.length
      ? obj.chartPalette
      : themePalette && themePalette.length
        ? themePalette
        : null;
  const orientation = obj.chartType === 'column' ? 'column' : 'bar';
  const pinFooter = String(
    (pin as { baseFooter?: string; base_footer?: string } | null)?.baseFooter ||
      (pin as { baseFooter?: string; base_footer?: string } | null)?.base_footer ||
      ''
  ).trim();
  const liveFooter =
    filterOn && tableQuery.data
      ? tablePreviewFootnote(tableQuery.data as Record<string, unknown>, {})
      : '';
  const baseFooter = (filterOn ? liveFooter || pinFooter : pinFooter || liveFooter).trim();
  const curveChart =
    (
      pin as {
        curveChart?: {
          title?: string;
          prices?: number[];
          series?: { label: string; color: string; values: number[] }[];
          valuesArePercent?: boolean;
        } | null;
      } | null
    )?.curveChart || null;
  if (
    curveChart?.series?.length &&
    Array.isArray(curveChart.prices) &&
    curveChart.prices.length > 1
  ) {
    const width = 560;
    const height = 200;
    const padX = 16;
    const padY = 14;
    const prices = curveChart.prices;
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const span = maxP - minP || 1;
    const allValues = curveChart.series.flatMap(series => series.values);
    const maxV = Math.max(...allValues, curveChart.valuesArePercent ? 100 : 1e-9);
    const polyline = (values: number[]) =>
      values
        .map((value, index) => {
          const price = prices[index] ?? prices[prices.length - 1]!;
          const x = padX + ((price - minP) / span) * (width - padX * 2);
          const y =
            padY + (1 - Math.max(0, Math.min(1, value / (maxV || 1)))) * (height - padY * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return (
      <div
        className="report-editor-chart-preview"
        aria-label="Chart"
        data-chart-type="line"
        data-testid="report-curve-chart"
      >
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
          <title>{curveChart.title || 'Curves'}</title>
          {curveChart.series.map(series => (
            <polyline
              key={series.label}
              fill="none"
              stroke={series.color}
              strokeWidth="2.5"
              points={polyline(series.values)}
            />
          ))}
        </svg>
        <ul className="report-editor-chart-legend">
          {curveChart.series.map(series => (
            <li key={series.label}>
              <span style={{ background: series.color }} aria-hidden="true" />
              {series.label}
            </li>
          ))}
        </ul>
        {baseFooter ? <p className="report-editor-chart-footer">{baseFooter}</p> : null}
      </div>
    );
  }
  if (pyramid && pyramid.bands.length) {
    const leftFill = (palette && palette[0]) || 'var(--color-accent, #1E6B58)';
    const rightFill = (palette && palette[1]) || 'var(--color-muted, #6A6B66)';
    const maxValue = Math.max(1, ...pyramid.bands.flatMap(band => [band.left, band.right]));
    return (
      <div className="report-editor-pyramid" aria-label="Chart" data-chart-type="pyramid">
        <div className="report-editor-pyramid-heads">
          <span>{pyramid.leftLabel}</span>
          <span aria-hidden="true" />
          <span>{pyramid.rightLabel}</span>
        </div>
        {pyramid.bands.map(band => (
          <div key={band.label} className="report-editor-pyramid-band">
            <div className="report-editor-pyramid-side" data-side="left">
              <div
                className="report-editor-pyramid-bar"
                style={{
                  width: `${Math.max(0, Math.min(100, (band.left / maxValue) * 100))}%`,
                  background: leftFill,
                }}
                title={`${band.left.toFixed(1)}%`}
              />
            </div>
            <div className="report-editor-pyramid-label">{band.label}</div>
            <div className="report-editor-pyramid-side" data-side="right">
              <div
                className="report-editor-pyramid-bar"
                style={{
                  width: `${Math.max(0, Math.min(100, (band.right / maxValue) * 100))}%`,
                  background: rightFill,
                }}
                title={`${band.right.toFixed(1)}%`}
              />
            </div>
          </div>
        ))}
        {baseFooter ? <p className="report-editor-chart-footer">{baseFooter}</p> : null}
      </div>
    );
  }
  if (!bars.length) {
    if (specId && datasetId && tableQuery.isPending) {
      return (
        <div className="report-editor-table-skeleton" aria-busy="true" aria-label="Preparing chart">
          <div className="report-editor-table-skeleton-bar" />
          <div className="report-editor-table-skeleton-bar" />
          <div className="report-editor-table-skeleton-bar" />
        </div>
      );
    }
    // A chart added from an analysis run has a run but no saved table to read.
    const runId = String(obj.runId || '').trim();
    if (!specId && runId) {
      return (
        <AnalysisRunTablePreview
          obj={obj}
          runId={runId}
          datasetId={datasetId}
          style={obj.tableStyle}
          pinFooter={baseFooter}
        />
      );
    }
    return (
      <p className="report-editor-table-empty">
        {specId && datasetId
          ? 'Could not draw this chart.'
          : 'Link a saved table to draw this chart.'}
      </p>
    );
  }
  const labels = bars.map(bar => String(bar.label || '').trim());
  const accentFill =
    (palette && palette.length ? palette[0] : null) || 'var(--color-accent, #1E6B58)';
  const highlightFills = highlightCategoryFills(labels, projectHighlight, accentFill);
  // Compact rows once a card chart has more than a handful of share bars (TEN-279 C4).
  const compact = bars.length > 4;
  const outdated = slideOutputIsOutdated({
    specId,
    staleSpecIds,
    book: tableQuery.data as Record<string, unknown> | undefined,
    error: tableQuery.error,
  });
  return (
    <div
      className="report-editor-chart-preview"
      aria-label="Chart"
      data-orientation={orientation}
      data-chart-type={obj.chartType || 'auto'}
      data-compact={compact ? 'true' : undefined}
      data-bar-count={bars.length}
      data-testid="report-share-chart"
      data-chart-highlight={
        highlightFills ? labels.find((_, index) => highlightFills[index] === accentFill) : undefined
      }
    >
      {outdated ? (
        <div className="report-editor-outdated" data-testid="report-slide-outdated">
          <OutdatedOutputBadge
            onUpdate={onUpdateOutdated}
            note="This slide still shows the previous wave. Update to re-run it."
          />
        </div>
      ) : null}
      {bars.map((bar, index) => {
        const percent = Number(bar.percent) || 0;
        const fill = highlightFills
          ? highlightFills[index] || HIGHLIGHT_PEER_GREY
          : palette && palette.length
            ? palette[index % palette.length] || accentFill
            : accentFill;
        return (
          <div
            key={`${bar.label}-${index}`}
            className="report-editor-chart-row"
            data-testid="report-share-chart-row"
          >
            <div className="report-editor-chart-label">
              <span>{bar.label}</span>
              <span>{percent.toFixed(1)}%</span>
            </div>
            <div className="report-editor-chart-track">
              <div
                className="report-editor-chart-bar"
                style={
                  orientation === 'column'
                    ? {
                        width: '100%',
                        height: `${Math.max(0, Math.min(100, percent))}%`,
                        background: fill,
                      }
                    : {
                        width: `${Math.max(0, Math.min(100, percent))}%`,
                        background: fill,
                      }
                }
              />
            </div>
          </div>
        );
      })}
      {baseFooter ? <p className="report-editor-chart-footer">{baseFooter}</p> : null}
    </div>
  );
}

function TableObjectPreview({
  obj,
  datasetId,
  pageId,
  pins,
  defaultLabels,
  outputLanguage,
  rowActions,
  frame,
  hideBase,
  staleSpecIds,
  onUpdateOutdated,
  onInspectCell,
}: {
  obj: ReportObject;
  datasetId: string | null;
  pageId: string;
  pins?: PinLike[];
  defaultLabels?: DefaultLabels;
  outputLanguage?: string;
  rowActions?: TableRowActions;
  frame?: ReportFrame;
  /** The page has its own base line, so the table leaves its own out. */
  hideBase?: boolean;
  staleSpecIds?: ReadonlySet<string>;
  onUpdateOutdated?: () => void;
  onInspectCell?: (info: {
    book: Record<string, unknown>;
    rowId: string;
    columnId: string;
    text: string;
  }) => void;
}) {
  const style = obj.tableStyle;
  const minimal = style.preset === 'compact';
  const specId = String(obj.tableSpecId || '').trim();
  const runId = String(obj.runId || '').trim();
  const pin =
    (pins || []).find(
      item =>
        (obj.pinId && String(item.id || '') === obj.pinId) ||
        (obj.runId && String(item.runId || item.run_id || '') === obj.runId)
    ) || null;
  const pinFooter = String(
    (pin as { baseFooter?: string; base_footer?: string } | null)?.baseFooter ||
      (pin as { baseFooter?: string; base_footer?: string } | null)?.base_footer ||
      ''
  ).trim();
  const tableQuery = usePageTableBook(datasetId, pageId, specId);
  // Only paint a book whose saved-table id matches this object. A stale cache
  // entry or a previous selection must never title another table's preview.
  const linkedBook = useMemo(() => {
    const data = tableQuery.data as Record<string, unknown> | undefined;
    if (!data || !specId) return undefined;
    const bookSpec = String(
      data.spec_id ||
        data.table_spec_id ||
        (data.spec && typeof data.spec === 'object'
          ? (data.spec as { id?: unknown; spec_id?: unknown }).id ||
            (data.spec as { id?: unknown; spec_id?: unknown }).spec_id
          : '') ||
        ''
    ).trim();
    if (bookSpec && bookSpec !== specId) return undefined;
    return data;
  }, [tableQuery.data, specId]);
  const grid = useMemo(
    () =>
      canvasGridForTableObject(linkedBook, obj, {
        defaultLabels,
        outputLanguage,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      linkedBook,
      obj.tableRules,
      obj.tableEdits,
      obj.tableStyle,
      defaultLabels?.net,
      defaultLabels?.total,
      outputLanguage,
    ]
  );
  const rows = grid.rows;
  const questionTitle = useMemo(
    () =>
      linkedBook
        ? slideTableHeadline(tablePreviewTitle(linkedBook, { language: outputLanguage }))
        : '',
    [linkedBook, outputLanguage]
  );
  const footnote = useMemo(() => {
    if (!linkedBook) return '';
    // Drop the English base before translating so a translated "Basis:" is not left behind.
    return tablePreviewFootnote(linkedBook, {
      withoutBase: hideBase,
      language: outputLanguage,
      customNote: obj.tableNote || '',
    });
  }, [linkedBook, hideBase, outputLanguage, obj.tableNote]);
  // Analysis-run tables (Add to report) have a run id but no saved table spec.
  if (!specId && runId) {
    return (
      <AnalysisRunTablePreview
        obj={obj}
        runId={runId}
        datasetId={datasetId}
        style={style}
        pinFooter={pinFooter}
        defaultLabels={defaultLabels}
        outputLanguage={outputLanguage}
        rowActions={rowActions}
        frame={frame}
        hideBase={hideBase}
        onInspectCell={onInspectCell}
      />
    );
  }
  const phase: 'idle' | 'loading' | 'ready' | 'error' =
    !specId || !datasetId
      ? 'idle'
      : tableQuery.isPending && !linkedBook
        ? 'loading'
        : tableQuery.isError
          ? 'error'
          : rows.length
            ? 'ready'
            : 'error';

  const showGrid = phase === 'ready' && rows.length > 0;
  const outdated = slideOutputIsOutdated({
    specId,
    staleSpecIds,
    book: linkedBook as Record<string, unknown> | undefined,
    error: tableQuery.error,
  });

  const body = (
    <div className="report-editor-table-preview" data-preset={style.preset} data-phase={phase}>
      {outdated ? (
        <div className="report-editor-outdated" data-testid="report-slide-outdated">
          <OutdatedOutputBadge
            onUpdate={onUpdateOutdated}
            note="This slide still shows the previous wave. Update to re-run it."
          />
        </div>
      ) : null}
      {questionTitle && showGrid ? (
        <p className="report-editor-table-title">{questionTitle}</p>
      ) : null}
      {showGrid ? (
        <LiveTableGrid
          grid={grid}
          style={style}
          minimal={minimal}
          actions={rowActions}
          onValueCell={
            onInspectCell && linkedBook
              ? (rowId, columnId, text) =>
                  onInspectCell({ book: linkedBook, rowId, columnId, text })
              : undefined
          }
        />
      ) : phase === 'loading' ? (
        <div className="report-editor-table-skeleton" aria-busy="true" aria-label="Preparing table">
          <div className="report-editor-table-skeleton-bar" />
          <div className="report-editor-table-skeleton-bar" />
          <div className="report-editor-table-skeleton-bar" />
          <div className="report-editor-table-skeleton-bar" />
        </div>
      ) : phase === 'error' ? (
        <div className="report-editor-table-error" data-testid="report-editor-table-error">
          <p className="report-editor-table-error-title">Couldn't load this table</p>
          <p className="flow-muted">The slide is still here. Retry to fetch the numbers again.</p>
          <Button
            type="button"
            className="flow-btn primary"
            onClick={() => void tableQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <p className="report-editor-table-empty">Link a saved table to preview numbers.</p>
      )}
      {footnote ? <span className="report-editor-table-meta">{footnote}</span> : null}
    </div>
  );
  if (!showGrid) return body;
  return (
    <FitToFrame
      rows={rows.map(row => row.cells.map(cell => cell.text))}
      frame={frame}
      fontSizePt={style.fontSizePt}
      title={questionTitle}
      caption={footnote}
      hasMoreNote={grid.hiddenBodyRows > 0}
      columnWidths={(rows[0]?.cells || []).map(cell => style.columnWidths[cell.columnId])}
    >
      {body}
    </FitToFrame>
  );
}

/**
 * Draws a table at the largest size that keeps every row, its title and its footnote
 * inside the frame it sits in. Headers are abbreviated for wide banners; value cells
 * and significance letters stay on one line. Content is laid out larger and scaled
 * down. When even the smallest scale overflows, a flag is shown on the frame.
 */
function FitToFrame({
  rows,
  frame,
  fontSizePt,
  title,
  caption,
  hasMoreNote,
  columnWidths,
  children,
}: {
  rows: string[][];
  frame?: ReportFrame;
  fontSizePt: number;
  title?: string;
  caption?: string;
  hasMoreNote?: boolean;
  columnWidths?: Array<number | undefined>;
  children: ReactNode;
}) {
  const widthsKey = (columnWidths || []).join(',');
  const fit = useMemo(() => {
    if (!frame) {
      return {
        scale: 1,
        overflows: false,
        headers: rows[0] || [],
        columnShares: tableColumnShares(rows[0]?.length || 0),
      };
    }
    return fitTableToFrame({
      rows,
      frame,
      pagePx: BASE_PAGE_PX,
      // Fit estimates use the widescreen height; 4:3 pages keep the same height in inches.
      pageHeightPx: BASE_PAGE_PX * (7.5 / 13.333),
      fontPx: slideFontPx(Math.max(8, fontSizePt - 1)),
      title,
      caption,
      hasMoreNote,
      columnWidths: widthsKey
        ? widthsKey.split(',').map(value => Number(value) || undefined)
        : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, frame, fontSizePt, title, caption, hasMoreNote, widthsKey]);
  const contextValue = useMemo(
    () => ({
      headers: fit.headers.length ? fit.headers : null,
      overflows: fit.overflows,
      columnShares: fit.columnShares.length ? fit.columnShares : null,
    }),
    [fit.headers, fit.overflows, fit.columnShares]
  );
  const body = (
    <TableFitContext.Provider value={contextValue}>
      {children}
      {fit.overflows ? (
        <p className="report-editor-table-overflow" data-testid="report-table-overflow">
          Table does not fit this frame — resize the frame or hide columns.
        </p>
      ) : null}
    </TableFitContext.Provider>
  );
  if (fit.scale >= 0.999 && !fit.overflows) return body;
  return (
    <div
      className="report-editor-table-fit"
      data-fit={fit.scale}
      data-overflow={fit.overflows ? 'true' : undefined}
    >
      <ScaledContent scale={fit.scale}>{body}</ScaledContent>
    </div>
  );
}

/**
 * Tables and charts are drawn in fixed pixels. At any zoom other than 100% the frame
 * grows or shrinks with the page, so their content is scaled by the same factor to stay
 * the size the frame was fitted for.
 */
function ScaledContent({ scale, children }: { scale: number; children: ReactNode }) {
  if (!Number.isFinite(scale) || scale <= 0 || Math.abs(scale - 1) < 0.005) {
    return <div className="report-editor-object-scale">{children}</div>;
  }
  return (
    <div
      className="report-editor-object-scale"
      data-scaled="true"
      style={{
        width: `${100 / scale}%`,
        height: `${100 / scale}%`,
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
      }}
    >
      {children}
    </div>
  );
}

/**
 * A text box can be typed into on the page unless the whole box is a live value.
 * Mid-sentence live runs stay editable so the author can change the words around them.
 */
export function canEditTextInPlace(obj: ReportObject | null | undefined): boolean {
  if (!obj || obj.kind !== 'text') return false;
  return !obj.binding;
}

/**
 * Types straight into a text box on the page. Opening it with a double-click or Enter
 * selects every word, so typing replaces them; opening it by typing a character starts
 * the text with that character. Click away or Cmd/Ctrl+Enter finishes; Esc cancels.
 */
function InlineTextEditor({
  obj,
  frame,
  scale,
  seed,
  onDone,
  onCancel,
  onRange,
  onDraft,
  onIndentDelta,
  remoteText,
}: {
  obj: ReportObject;
  frame: ReportFrame;
  scale: number;
  seed: string | null;
  onDone: (text: string) => void;
  onCancel: () => void;
  /** The words currently selected in the box, so a link can go on just those. */
  onRange?: (start: number, end: number) => void;
  /** Live draft while typing, so + Live value can insert into unsaved words. */
  onDraft?: (text: string) => void;
  /** Tab / Shift+Tab change the level of the selected line(s) (TEN-143 C10). */
  onIndentDelta?: (delta: number) => void;
  /** Merged words from the other editor, shown while this box stays open. */
  remoteText?: string | null;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const style = obj.textStyle;
  const [value, setValue] = useState(seed ?? objectPlainText(obj));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (seed != null) el.setSelectionRange(el.value.length, el.value.length);
    else el.select();
    onRange?.(el.selectionStart, el.selectionEnd);
    onDraft?.(el.value);
    // Only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (remoteText == null) return;
    setValue(current => (current === remoteText ? current : remoteText));
  }, [remoteText]);
  const finish = (text: string) => {
    if (finished.current) return;
    finished.current = true;
    onDone(text);
  };
  const cancel = () => {
    if (finished.current) return;
    finished.current = true;
    onCancel();
  };
  return (
    <Textarea
      ref={ref}
      className="report-editor-inline-text min-h-0 rounded-[4px] border-[1.5px] border-[var(--color-accent)] bg-[var(--color-canvas,#fff)] p-1 focus-visible:ring-0"
      data-testid="report-inline-text"
      aria-label="Edit text"
      value={value}
      spellCheck
      style={{
        left: `${frame.x * 100}%`,
        top: `${frame.y * 100}%`,
        width: `${frame.w * 100}%`,
        height: `${frame.h * 100}%`,
        fontFamily: cssFontStack(style.fontFamily),
        fontSize: `${slideFontPx(style.fontSizePt, scale)}px`,
        color: style.color,
        fontWeight: style.bold ? 700 : 400,
        fontStyle: style.italic ? 'italic' : 'normal',
        textAlign: style.align,
        lineHeight: String(style.lineSpacing),
      }}
      onChange={event => {
        setValue(event.target.value);
        onDraft?.(event.target.value);
        onRange?.(event.target.selectionStart, event.target.selectionEnd);
      }}
      onSelect={event =>
        onRange?.(event.currentTarget.selectionStart, event.currentTarget.selectionEnd)
      }
      onBlur={event => finish(event.currentTarget.value)}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          // End editing and keep the draft — same as blur / click outside.
          event.preventDefault();
          finish(event.currentTarget.value);
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          finish(event.currentTarget.value);
        } else if (event.key === 'Tab' && onIndentDelta) {
          event.preventDefault();
          onRange?.(event.currentTarget.selectionStart, event.currentTarget.selectionEnd);
          onIndentDelta(event.shiftKey ? -1 : 1);
        }
      }}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => event.stopPropagation()}
      onDoubleClick={event => event.stopPropagation()}
      onContextMenu={event => event.stopPropagation()}
    />
  );
}

function CanvasObjectView({
  obj,
  selected,
  paintArmed,
  datasetId,
  pageId,
  pins,
  document: reportDocument,
  pageObjects = [],
  defaultLabels,
  outputLanguage,
  themePalette,
  projectHighlight,
  frame,
  scale = 1,
  rowActions,
  hideBase = false,
  editing = false,
  howToReadPage = false,
  pageTitle = '',
  figuresShownSources,
  savedTables = [],
  liveSources = {},
  staleSpecIds,
  onUpdateOutdated,
  onInspectCell,
  onSelect,
  onFollowPageLink,
  onPickListLine,
  onDoubleClick,
  onPointerDown,
  onContextMenu,
}: {
  obj: ReportObject;
  selected: boolean;
  paintArmed: boolean;
  datasetId: string | null;
  pageId: string;
  pins: PinLike[];
  document?: ReportDocument | null;
  pageObjects?: ReportObject[];
  defaultLabels?: DefaultLabels;
  outputLanguage?: string;
  themePalette?: string[];
  projectHighlight?: string;
  /** Live frame while dragging or resizing; the saved frame otherwise. */
  frame?: ReportFrame;
  /** Page zoom against the base page width. */
  scale?: number;
  rowActions?: TableRowActions;
  /** The page has its own base line for this table, so the table does not repeat it. */
  hideBase?: boolean;
  /** The text is being typed over by the in-place editor, so the box draws no text. */
  editing?: boolean;
  staleSpecIds?: ReadonlySet<string>;
  onUpdateOutdated?: () => void;
  onInspectCell?: (info: {
    book: Record<string, unknown>;
    rowId: string;
    columnId: string;
    text: string;
  }) => void;
  /** Methods / How to read page — ensure Figures shown is visible (TEN-143 C5). */
  howToReadPage?: boolean;
  pageTitle?: string;
  /** Table books / statistic codes used to build the Figures shown clause. */
  figuresShownSources?: unknown[];
  /** Project-saved T{n} list for source-cell tips (TEN-149 C3). */
  savedTables?: LiveValueSavedTable[];
  /** Books live text already loaded — tip resolves an open row from them. */
  liveSources?: Record<string, unknown>;
  onSelect: () => void;
  /** Cmd/Ctrl-click a page: link jumps to that page (TEN-143 C7). */
  onFollowPageLink?: (pageId: string) => void;
  /** Click a painted paragraph so the List stepper follows that line (TEN-143 C10). */
  onPickListLine?: (lineIndex: number) => void;
  onDoubleClick?: () => void;
  onPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const box = frame || obj.frame;
  const style = obj.textStyle;
  const text = objectPlainText(obj) || 'Text';
  const binding = objectBinding(obj);
  const paragraphs =
    obj.paragraphs && obj.paragraphs.length
      ? obj.paragraphs
      : text.split('\n').map(line => ({
          text: line,
          listStyle: style.listStyle,
          listIndent: style.listIndent,
        }));
  const hasList = paragraphs.some(p => p.listStyle !== 'none');
  const pageHref = obj.runs.find(run => run.href)?.href || obj.href || '';
  const linked =
    obj.kind === 'text' &&
    (Boolean(obj.href) ||
      (obj.runs.length > 0 && obj.runs.every(run => Boolean(run.href) || !run.text)));
  const partlyLinked = obj.kind === 'text' && !linked && obj.runs.some(run => Boolean(run.href));
  const followPageLink = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    if (!onFollowPageLink) return false;
    const resolved = resolveTextHref(pageHref);
    if (resolved?.kind !== 'page' || !resolved.pageId) return false;
    event.preventDefault();
    event.stopPropagation();
    onFollowPageLink(resolved.pageId);
    return true;
  };
  const deco = [
    style.underline || linked ? 'underline' : '',
    style.strikethrough ? 'line-through' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const isText = obj.kind === 'text';
  const hasRunBindings = obj.runs.some(run => run.binding);
  const hasRunLinks = partlyLinked;
  const isTitleSlot =
    String(obj.slotId || '')
      .trim()
      .toLowerCase() === 'title' ||
    (pageTitle.trim() !== '' && text.trim().toLowerCase() === pageTitle.trim().toLowerCase());
  // Slide titles often embed engine "Base: answered · …" wording; show them in the
  // report language on the canvas (same catalogue as footers / export). Stored text stays English.
  // How-to-read body also gains a Figures shown clause when older methods copy omitted it.
  const displayText =
    isText && howToReadPage && !isTitleSlot
      ? ensureFiguresShownLine(text, ...(figuresShownSources || []))
      : text;
  const shownText = isText ? localiseNote(displayText, { language: outputLanguage }) : text;
  const shownRunText = (runText: string) => localiseNote(runText, { language: outputLanguage });
  // TEN-294: plain text boxes use the shared fit routine (tooltip = overflow).
  const plainFit =
    isText && !binding && !hasRunBindings && !hasRunLinks
      ? (() => {
          const { widthPt, heightPt } = frameToPt(box, {
            pageWidthIn: PAGE_WIDTH_IN,
            pageHeightIn: PAGE_HEIGHT_IN,
            // Object padding and border take this much of the frame.
            padPt: 18,
          });
          return fitText(shownText, {
            widthPt,
            heightPt,
            maxFontPt: style.fontSizePt,
            minFontPt: Math.min(8, style.fontSizePt),
            lineSpacing: style.lineSpacing,
            bold: style.bold,
          });
        })()
      : null;
  const paintText = plainFit ? plainFit.text : shownText;
  const paintSizePt = plainFit ? plainFit.fontSizePt : style.fontSizePt;
  return (
    <Button
      type="button"
      className="report-editor-object"
      data-kind={obj.kind}
      data-selected={selected}
      data-paint={paintArmed}
      data-live={binding ? binding.kind : undefined}
      data-linked={linked || partlyLinked ? 'true' : undefined}
      data-stale={binding?.stale ? 'true' : undefined}
      data-text-fit={plainFit ? (plainFit.truncated ? 'truncated' : 'fit') : undefined}
      title={plainFit?.overflow || undefined}
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
        zIndex: obj.zIndex,
        fontFamily: isText ? cssFontStack(style.fontFamily) : undefined,
        fontSize: isText ? `${slideFontPx(paintSizePt, scale)}px` : undefined,
        color: isText && !binding ? style.color : undefined,
        fontWeight: isText ? (style.bold ? 700 : 400) : undefined,
        fontStyle: isText ? (style.italic ? 'italic' : 'normal') : undefined,
        textDecoration: isText ? deco || 'none' : undefined,
        textAlign: isText ? style.align : undefined,
        lineHeight: isText ? String(style.lineSpacing) : undefined,
        justifyContent: isText
          ? style.verticalAlign === 'middle'
            ? 'center'
            : style.verticalAlign === 'bottom'
              ? 'flex-end'
              : 'flex-start'
          : 'flex-start',
      }}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      onClick={event => {
        event.stopPropagation();
        // A linked title follows on click and on Cmd/Ctrl-click (TEN-143 C7).
        if (followPageLink(event)) return;
        onSelect();
      }}
      onDoubleClick={
        onDoubleClick
          ? event => {
              event.stopPropagation();
              onDoubleClick();
            }
          : undefined
      }
    >
      {obj.kind === 'text' && editing ? null : obj.kind === 'text' ? (
        <span
          className="report-editor-text-paras"
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            lineHeight: style.lineSpacing,
          }}
        >
          {hasRunBindings || hasRunLinks ? (
            <span data-live-runs={hasRunBindings ? 'true' : undefined}>
              {obj.runs.map((run, index) =>
                run.binding ? (
                  <LiveValueChip
                    key={`${obj.id}-run-${index}`}
                    stale={Boolean(run.binding.stale)}
                    tip={
                      liveValueSourceTooltip(run.binding, {
                        document: reportDocument,
                        pageObjects,
                        pageTitle,
                        savedTables,
                        source:
                          liveSources[String(run.binding.tableSpecId || run.binding.runId || '')],
                      }) || ''
                    }
                  >
                    {shownRunText(run.text || '') || '—'}
                  </LiveValueChip>
                ) : (
                  <span
                    key={`${obj.id}-run-${index}`}
                    data-link={run.href ? 'true' : undefined}
                    style={
                      run.href
                        ? { textDecoration: 'underline', whiteSpace: 'pre-wrap' }
                        : { whiteSpace: 'pre-wrap' }
                    }
                    onClick={
                      run.href && onFollowPageLink
                        ? event => {
                            const resolved = resolveTextHref(run.href);
                            if (resolved?.kind === 'page' && resolved.pageId) {
                              event.preventDefault();
                              event.stopPropagation();
                              onFollowPageLink(resolved.pageId);
                            }
                          }
                        : undefined
                    }
                  >
                    {shownRunText(run.text)}
                  </span>
                )
              )}
            </span>
          ) : binding ? (
            <LiveValueChip
              stale={Boolean(binding.stale)}
              tip={
                liveValueSourceTooltip(binding, {
                  document: reportDocument,
                  pageObjects,
                  pageTitle,
                  savedTables,
                  source: liveSources[String(binding.tableSpecId || binding.runId || '')],
                }) || ''
              }
            >
              {shownText}
            </LiveValueChip>
          ) : hasList || paragraphs.length > 1 ? (
            paragraphs.map((para, index) => {
              const line = shownRunText(para.text);
              const marker =
                para.listStyle === 'bullet'
                  ? ['•', '–', '○'][Math.min(2, para.listIndent)]
                  : para.listStyle === 'number'
                    ? `${index + 1}.`
                    : '';
              return (
                <span
                  key={`${obj.id}-para-${index}`}
                  className="report-editor-text-para"
                  data-list={para.listStyle}
                  data-line-index={index}
                  style={{
                    display: 'block',
                    paddingLeft: para.listIndent * 16 * scale || undefined,
                  }}
                  onClick={event => {
                    event.stopPropagation();
                    if (followPageLink(event)) return;
                    onSelect();
                    onPickListLine?.(index);
                  }}
                >
                  {marker ? <span aria-hidden="true">{marker} </span> : null}
                  {line || '\u00a0'}
                </span>
              );
            })
          ) : (
            paintText
          )}
        </span>
      ) : obj.kind === 'table' ? (
        <ScaledContent scale={scale}>
          <TableObjectPreview
            obj={obj}
            datasetId={datasetId}
            pageId={pageId}
            pins={pins}
            defaultLabels={defaultLabels}
            outputLanguage={outputLanguage}
            rowActions={rowActions}
            frame={box}
            hideBase={hideBase}
            staleSpecIds={staleSpecIds}
            onUpdateOutdated={onUpdateOutdated}
            onInspectCell={onInspectCell}
          />
        </ScaledContent>
      ) : obj.kind === 'chart' ? (
        <ScaledContent scale={scale}>
          <ChartObjectPreview
            obj={obj}
            pins={pins}
            datasetId={datasetId}
            pageId={pageId}
            themePalette={themePalette}
            projectHighlight={projectHighlight}
            staleSpecIds={staleSpecIds}
            onUpdateOutdated={onUpdateOutdated}
          />
        </ScaledContent>
      ) : obj.kind === 'shape' ? (
        <ShapeObjectPreview obj={obj} />
      ) : obj.kind === 'image' ? (
        <ImageObjectPreview obj={obj} />
      ) : (
        <span className="report-editor-object-label">{kindLabel(obj.kind)}</span>
      )}
    </Button>
  );
}

export function ReportEditor({
  datasetId,
  projectId = null,
  pins = [],
  labelsRevision = 0,
  focusRunId = '',
  projectHighlight,
  fileListReady = true,
  staleSpecIds,
  onUpdateOutdated,
}: {
  datasetId: string | null;
  projectId?: string | null;
  pins?: PinLike[];
  /** Bumped after find/replace so the editor reloads the saved document. */
  labelsRevision?: number;
  /** Deep link from Add / Open in report — select the page for this run. */
  focusRunId?: string;
  /** Project highlighted answer for report-page charts (TEN-206 C3). */
  projectHighlight?: string;
  /**
   * False while project files are still unknown. Slides must stay on loading then —
   * never "No pages yet" / Add page before a file id exists and report/document settles
   * (TEN-287 C1).
   */
  fileListReady?: boolean;
  /** Saved table ids that need a wave re-run (TEN-150 C7 Outdated on slides). */
  staleSpecIds?: ReadonlySet<string> | string[];
  onUpdateOutdated?: () => void;
}) {
  const staleSpecIdSet = useMemo(() => {
    if (!staleSpecIds) return undefined;
    return staleSpecIds instanceof Set ? staleSpecIds : new Set(staleSpecIds);
  }, [staleSpecIds]);
  const queryClient = useQueryClient();
  const storedDocument = useReportDocument(datasetId);
  const [document, setDocument] = useState<ReportDocument>(() => emptyDocument());
  const [reportInspect, setReportInspect] = useState<ProvenanceInspector | null>(null);
  const [reportSetup, setReportSetup] = useState<SetupAudit | null>(null);
  const [reportCommentAnchor, setReportCommentAnchor] = useState('');
  const [reportCommentRunId, setReportCommentRunId] = useState('');
  const inspectReportCell = (info: {
    book: Record<string, unknown>;
    rowId: string;
    columnId: string;
    text: string;
  }) => {
    const rows = Array.isArray(info.book.rows)
      ? (info.book.rows as { id?: string; cells?: { banner_id?: string; column_id?: string }[] }[])
      : [];
    const columns = bannerColumns(info.book);
    const row = rows.find(item => String(item.id || '') === info.rowId);
    const column = columns.find(item => String(item.id || '') === info.columnId);
    const cell =
      (row?.cells || []).find(
        item => String(item.banner_id || item.column_id || '') === info.columnId
      ) || null;
    const inspector =
      row && column && cell
        ? provenanceInspectorFromCell(info.book, row as never, column as never, cell as never)
        : null;
    if (!inspector) return;
    setReportInspect(inspector);
    setReportSetup(null);
    const question = String((row as { column?: string } | undefined)?.column || '').trim();
    if (datasetId && question) {
      void flowJson<SetupAudit>(
        `/datasets/${datasetId}/setup-audit?column=${encodeURIComponent(question)}`
      )
        .then(setReportSetup)
        .catch(() => setReportSetup(null));
    }
    setReportCommentRunId(
      String(info.book.run_id || info.book.analysis_run_id || datasetId || '').trim()
    );
  };
  const [remoteEditText, setRemoteEditText] = useState<string | null>(null);
  const collab = useReportCollab({
    datasetId,
    projectId,
    enabled: Boolean(datasetId && projectId),
    onDocument: remote => {
      const ensured = ensurePages(repairDocumentForOpen(normalizeReportDocument(remote)));
      documentRef.current = ensured;
      collabBase.current = ensured;
      setDocument(ensured);
    },
    onRemoteText: (objectId, text) => {
      setEditing(current => {
        if (current?.id === objectId) setRemoteEditText(text);
        return current;
      });
    },
  });
  const [pageId, setPageId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /** The text box being typed into on the page, and the key that opened it, if any. */
  const [editing, setEditing] = useState<{ id: string; seed: string | null } | null>(null);
  /** Draft words while typing, so a live value can land mid-sentence before save. */
  const [editingDraft, setEditingDraft] = useState<string | null>(null);
  /** Latest caret in the open field; read on + Live value before focus moves. */
  const liveCaretRef = useRef<{ text: string; start: number; end: number } | null>(null);
  /** Skip the blur finish when + Live value already committed the draft. */
  const skipEditFinishRef = useRef(false);
  useEffect(() => {
    // Capture-phase: React's bubble onMouseDown runs after focus has already moved.
    // Use globalThis — this component's report state is also named `document`.
    const dom = globalThis.document;
    const onMouseDown = (event: MouseEvent) => {
      const hit =
        event.target instanceof Element ? event.target.closest('[data-live-value-insert]') : null;
      if (!hit) return;
      const active = dom.activeElement;
      if (
        (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) &&
        (active.dataset.testid === 'report-inline-text' || active.dataset.inspectorText === 'true')
      ) {
        liveCaretRef.current = {
          text: active.value,
          start: active.selectionStart ?? active.value.length,
          end: active.selectionEnd ?? active.value.length,
        };
      }
      event.preventDefault();
    };
    dom.addEventListener('mousedown', onMouseDown, true);
    return () => dom.removeEventListener('mousedown', onMouseDown, true);
  }, []);
  /** The one object the inspector formats; null when none or several are selected. */
  const selectedId = selectedIds.length === 1 ? (selectedIds[0] ?? null) : null;
  const setSelectedId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
  const [snapOn, setSnapOn] = useState(true);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [fullScreen, setFullScreen] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [clipboard, setClipboard] = useState<ReportObject[]>([]);
  const [preview, setPreview] = useState<Record<string, ReportFrame> | null>(null);
  const [guides, setGuides] = useState<CanvasGuide[]>([]);
  const [marquee, setMarquee] = useState<ReportFrame | null>(null);
  const [actionMenu, setActionMenu] = useState<{ x: number; y: number } | null>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const [tableQuery, setTableQuery] = useState('');
  const [pinQuery, setPinQuery] = useState('');
  const [draggingTray, setDraggingTray] = useState<{
    kind: 'saved_table' | 'pinned_output';
    id: string;
    label: string;
  } | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [imageDraft, setImageDraft] = useState('');
  const [imageError, setImageError] = useState('');
  const [pageSearch, setPageSearch] = useState('');
  const [dropMark, setDropMark] = useState<{ pageId: string; after: boolean } | null>(null);
  const [sectionDraft, setSectionDraft] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<string[]>([]);
  const dragPageId = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    kind: 'move' | 'resize' | 'marquee';
    startX: number;
    startY: number;
    rect: DOMRect;
    starts: Record<string, ReportFrame>;
    handle?: ResizeHandle;
    objectId?: string;
    additive: boolean;
    moved: boolean;
    latest: Record<string, ReportFrame> | null;
    marquee: ReportFrame | null;
    base: string[];
  } | null>(null);
  const pointerHandledAt = useRef(0);
  const pasteCount = useRef(0);
  const gestureCleanup = useRef<(() => void) | null>(null);
  const suppressClickUntil = useRef(0);
  const [paintSourceId, setPaintSourceId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkPageId, setLinkPageId] = useState('');
  /** Words selected inside the text box last typed into; a link goes on just these. */
  const [textRange, setTextRange] = useState<TextRange | null>(null);
  /** Line the List · this line stepper shows; Bullets apply here unless several lines are selected. */
  const [listLineIndex, setListLineIndex] = useState(0);
  const listLineIndexRef = useRef(0);
  listLineIndexRef.current = listLineIndex;
  const [editCells, setEditCells] = useState(false);
  const [addingRule, setAddingRule] = useState(false);
  const [rowDraft, setRowDraft] = useState('');
  const [rowMenu, setRowMenu] = useState<{
    objectId: string;
    rowId: string;
    columnId: string;
    x: number;
    y: number;
    renaming: boolean;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => {
    if (storedDocument.data) return 'ready';
    // No file id yet while the project file list is still loading → loading, not empty.
    if (!datasetId && fileListReady) return 'ready';
    return 'loading';
  });
  const [saveNote, setSaveNote] = useState('');
  const [inspectorTab, setInspectorTab] = useState<'page' | 'theme'>('page');
  const [addPageOpen, setAddPageOpen] = useState(false);
  const [layoutPickerMode, setLayoutPickerMode] = useState<'add' | 'change'>('add');
  const [pageMenu, setPageMenu] = useState<{ pageId: string; x: number; y: number } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fitRestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipSave = useRef(true);
  const bootedFor = useRef('');
  /** Edits made here that the server may not hold yet. A refetch must not overwrite them. */
  const dirtyRef = useRef(false);
  const editSeq = useRef(0);
  const flushSave = useRef<(() => void) | null>(null);
  /** One PUT at a time; a later edit queues another send of documentRef (TEN-144 C12). */
  const saveInFlight = useRef(false);
  const saveAgain = useRef(false);
  /** Own PUT just settled the cache; boot must not rematerialize and re-run live-text effects. */
  const skipBootFromOwnSave = useRef(false);
  /** Local undo of canvas / inspector edits (Cmd+Z). Version history remains separate. */
  const undoStack = useRef<ReportDocument[]>([]);
  const redoStack = useRef<ReportDocument[]>([]);
  const documentRef = useRef(document);
  documentRef.current = document;

  const page = useMemo(
    () => document.pages.find(item => item.id === pageId) || document.pages[0] || null,
    [document, pageId]
  );
  const pageNeedsTidy = useMemo(() => pageHasSevereOverlap(page), [page]);
  const selected = useMemo(
    () => page?.objects.find(obj => obj.id === selectedId) || null,
    [page, selectedId]
  );

  /** Latest page for inserts — never the render closure, so rapid Adds accumulate. */
  const latestPage = useCallback((): ReportPage | null => {
    const doc = documentRef.current;
    return doc.pages.find(item => item.id === pageId) || doc.pages[0] || null;
  }, [pageId]);

  const collabRef = useRef<ReturnType<typeof useReportCollab> | null>(null);
  const collabBase = useRef<ReportDocumentShape | null>(null);
  collabRef.current = collab;

  const persist = useCallback(() => {
    if (!datasetId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const key = projectQueryKeys.reportDocument(datasetId);
    void queryClient.cancelQueries({ queryKey: key });

    const sendLatest = () => {
      flushSave.current = null;
      const live = collabRef.current;
      // A collab op is only on the wire. Saved waits until the stored report has the edit.
      if (saveInFlight.current) {
        // A PUT is already on the wire. Send documentRef again when it finishes —
        // never start a second PUT that could finish out of order and wipe edits.
        saveAgain.current = true;
        return;
      }
      saveAgain.current = false;
      const seq = editSeq.current;
      // Always send the latest documentRef — a debounced PUT must not ship an early Add.
      const snapshot = documentRef.current;
      const payload = { document: reportDocumentForApi(snapshot), has_document: true };
      saveInFlight.current = true;
      void queryClient.cancelQueries({ queryKey: key });
      void flowJson(`/datasets/${datasetId}/report/document`, {
        method: 'PUT',
        body: JSON.stringify({ document: payload.document }),
      })
        .then(() => {
          if (live?.connected && collabBase.current) {
            for (const op of reportOpsBetween(collabBase.current, snapshot)) {
              live.sendOp(op);
            }
            collabBase.current = snapshot;
          }
          if (seq === editSeq.current) {
            dirtyRef.current = false;
            // The editor already holds this document. Rematerializing from the cache
            // re-runs live-text / auto-base-line effects and stalls the suite under load.
            skipBootFromOwnSave.current = true;
            queryClient.setQueryData(key, payload);
            setSaveNote('Saved');
          }
        })
        .catch(() => setSaveNote('Could not save'))
        .finally(() => {
          saveInFlight.current = false;
          // Only re-send when a newer edit landed (or was queued). A failed PUT with
          // no newer edit stays dirty for the next user action — never tight-loop.
          const newer = saveAgain.current || editSeq.current !== seq;
          saveAgain.current = false;
          if (newer) sendLatest();
        });
    };

    flushSave.current = sendLatest;
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      sendLatest();
    }, 400);
  }, [datasetId, queryClient]);

  const commit = useCallback(
    (next: ReportDocument, options?: { recordHistory?: boolean }) => {
      const ensured = ensurePages(normalizeReportDocument(next));
      if (options?.recordHistory !== false) {
        undoStack.current.push(documentRef.current);
        if (undoStack.current.length > 40) undoStack.current.shift();
        redoStack.current = [];
      }
      // Sync before setState so a second Add in the same turn sees the first object.
      documentRef.current = ensured;
      setDocument(ensured);
      if (!ensured.pages.some(item => item.id === pageId)) {
        setPageId(ensured.pages[0]?.id || '');
        setSelectedId(null);
      }
      // An empty shell is never sent (the API wants pages), but the first page a person adds
      // to it is an edit like any other: it must save, or it is gone on reload.
      if (!skipSave.current || next.pages.length > 0) {
        skipSave.current = false;
        editSeq.current += 1;
        dirtyRef.current = true;
        persist();
      }
    },
    [pageId, persist, setSelectedId]
  );

  const undoEdit = useCallback(() => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(documentRef.current);
    const ensured = ensurePages(normalizeReportDocument(previous));
    documentRef.current = ensured;
    setDocument(ensured);
    skipSave.current = false;
    editSeq.current += 1;
    dirtyRef.current = true;
    persist();
  }, [persist]);

  const redoEdit = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(documentRef.current);
    const ensured = ensurePages(normalizeReportDocument(next));
    documentRef.current = ensured;
    setDocument(ensured);
    skipSave.current = false;
    editSeq.current += 1;
    dirtyRef.current = true;
    persist();
  }, [persist]);

  useEffect(() => {
    if (labelsRevision > 0 && datasetId) {
      void invalidateReportDocument(queryClient, datasetId);
    }
  }, [labelsRevision, datasetId, queryClient]);

  // Tables → Calculation grid → Add to report stashes the grid text; place it once the
  // slides editor is ready (TEN-164 C6).
  useEffect(() => {
    if (phase !== 'ready') return;
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem('tensr.calcGrid.placeOnReport')
          : null;
      if (!raw) return;
      window.sessionStorage.removeItem('tensr.calcGrid.placeOnReport');
      addCalcGridOnPage();
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the editor becomes ready
  }, [phase]);

  // Live text follows the tables it reads. A new filter, wave or edit refreshes those
  // tables (and pinned runs), and the numbers, base lines and flags here follow.
  const liveSpecIds = useMemo(() => liveTextSpecIds(document), [document]);
  const liveRunIds = useMemo(() => liveTextRunIds(document), [document]);
  const liveBooks = useLiveTextBooks(datasetId, liveSpecIds);
  const liveRuns = useLiveTextRuns(datasetId, liveRunIds);
  // Under a report filter the live numbers show the kept respondents. They are for looking
  // at only: they are never saved into the document, so clearing the filter restores them.
  const reportFilterParam = useReportFilterParam(datasetId);
  const reportFilter = useReportFilter(datasetId);
  const reportSegmentLabel = useReportFilterSegmentLabel(datasetId);
  const reportFilterAppliedAt = useReportFilterAppliedAt(datasetId);
  const liveFilterKey = `${reportFilterParam || ''}|${reportFilterAppliedAt || ''}`;
  const liveFilterSeen = useRef<string | null>(null);
  const liveFilterReplace = useRef(false);
  const liveBooksKey = [
    ...liveBooks.map(query => `${query.status}:${query.dataUpdatedAt}:${query.errorUpdatedAt}`),
    ...liveRuns.map(query => `${query.status}:${query.dataUpdatedAt}:${query.errorUpdatedAt}`),
  ].join(',');
  useEffect(() => {
    if (phase !== 'ready' || (!liveSpecIds.length && !liveRunIds.length)) return;
    // A table still loading, or one that failed for another reason, is not "removed".
    const settled = [...liveBooks, ...liveRuns].every(
      query => query.isSuccess || (query.isError && isTableGoneError(query.error))
    );
    const failed = [...liveBooks, ...liveRuns].some(
      query => query.isError && !isTableGoneError(query.error)
    );
    const sources = sourcesFromBooks([
      ...liveBooks.map((query, index) =>
        query.data && typeof query.data === 'object'
          ? { ...(query.data as Record<string, unknown>), spec_id: liveSpecIds[index] }
          : null
      ),
      ...liveRuns.map(query =>
        query.data && typeof query.data === 'object'
          ? (query.data as Record<string, unknown>)
          : null
      ),
    ]);
    // A filter change must not keep the previous filter's figure while the table
    // reloads or after that load fails. An unfiltered open keeps the saved figure.
    if (liveFilterSeen.current !== null && liveFilterSeen.current !== liveFilterKey) {
      liveFilterReplace.current = true;
    }
    liveFilterSeen.current = liveFilterKey;
    if (settled && !failed) liveFilterReplace.current = false;
    const replaceFigure = Boolean(reportFilterParam) || liveFilterReplace.current;
    const refreshed = refreshLiveText(document, sources, {
      sourcesComplete: settled,
      loadState: !replaceFigure ? 'ready' : failed ? 'failed' : settled ? 'ready' : 'loading',
    });
    if (liveTextSignature(refreshed) !== liveTextSignature(document)) {
      // Opening a report refreshes live numbers on screen. It must not write the
      // document back. A filter is also look-only. Save only after the author edits.
      if (reportFilterParam || !dirtyRef.current) {
        const next = ensurePages(repairDocumentForOpen(normalizeReportDocument(refreshed)));
        documentRef.current = next;
        setDocument(next);
      } else commit(refreshed, { recordHistory: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the book versions, not their identity
  }, [liveBooksKey, document, phase, liveSpecIds, liveRunIds, reportFilterParam]);

  // With the report-wide base line on, a table added later gets its base line too.
  // Under a report filter the on-screen document may hold filtered live numbers for
  // looking at only — never commit those into the save (TEN-149 C3/C8).
  useEffect(() => {
    if (phase !== 'ready' || !document.pageFooter.baseLine || reportFilterParam) return;
    const ensured = ensureAutoBaseLines(document);
    if (
      ensured.pages.some(
        (item, index) => item.objects.length !== document.pages[index]?.objects.length
      )
    ) {
      // Show the lines. Opening the report must not PUT them back.
      if (!dirtyRef.current) {
        const next = ensurePages(ensured);
        documentRef.current = next;
        setDocument(next);
      } else commit(ensured, { recordHistory: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the document only
  }, [document, phase, reportFilterParam]);

  // Commentary set to follow its table rewrites itself once its numbers change. Under a
  // report filter the rewrite is for looking at only, and clearing the filter restores the saved lead.
  const [rewriting, setRewriting] = useState(false);
  const [rewriteNote, setRewriteNote] = useState('');
  const autoTried = useRef(new Set<string>());
  const filterLeadKey = useRef('');
  const savedBeforeFilter = useRef<ReportDocument | null>(null);
  const rewriteCommentary = useCallback(
    async (items: Array<{ page_id: string; object_id: string }>) => {
      if (!datasetId || !items.length) return;
      setRewriting(true);
      setRewriteNote('');
      try {
        const result = await rewriteCommentaryFromTables(datasetId, document, items);
        if (result.rewritten) {
          commit(result.document);
          setRewriteNote(
            result.rewritten === 1
              ? 'Commentary rewritten from the current numbers.'
              : `${result.rewritten} commentary boxes rewritten from the current numbers.`
          );
        } else {
          setRewriteNote('The table has no shares to cite, so your wording was kept.');
        }
      } catch {
        setRewriteNote('Could not rewrite the commentary. Your wording was kept.');
      } finally {
        setRewriting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- commit is stable enough per render
    [datasetId, document]
  );
  useEffect(() => {
    if (phase !== 'ready' || reportFilterParam || rewriting) return;
    const todo = commentaryToRewrite(document, { autoOnly: true }).filter(item => {
      const key = `${item.page_id}:${item.object_id}:${liveBooksKey}`;
      if (autoTried.current.has(key)) return false;
      autoTried.current.add(key);
      return true;
    });
    if (todo.length) void rewriteCommentary(todo);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the document and the table versions
  }, [document, phase, reportFilterParam, liveBooksKey]);
  useEffect(() => {
    if (phase !== 'ready' || !datasetId) return;
    if (!reportFilterParam) {
      if (savedBeforeFilter.current) {
        const saved = savedBeforeFilter.current;
        savedBeforeFilter.current = null;
        filterLeadKey.current = '';
        documentRef.current = saved;
        setDocument(saved);
      }
      return;
    }
    const key = `${reportFilterParam}|${liveBooksKey}`;
    if (filterLeadKey.current === key) return;
    filterLeadKey.current = key;
    if (!savedBeforeFilter.current) savedBeforeFilter.current = documentRef.current;
    let cancelled = false;
    void rewriteCommentaryFromTables(datasetId, savedBeforeFilter.current, [], reportFilterParam)
      .then(result => {
        if (cancelled || !result.rewritten) return;
        const next = ensurePages(repairDocumentForOpen(normalizeReportDocument(result.document)));
        documentRef.current = next;
        setDocument(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the filter and the table versions
  }, [datasetId, phase, reportFilterParam, liveBooksKey]);

  // Leaving Slides inside the save delay must not lose the last edit.
  // Download PPTX also flushes through registerReportDocumentFlush so a click
  // inside the 400ms window does not export the previous save.
  useEffect(() => {
    const flushNow = () => {
      if (!saveTimer.current) {
        flushSave.current?.();
        return;
      }
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      flushSave.current?.();
    };
    const unregister = registerReportDocumentFlush(flushNow);
    return () => {
      unregister();
      flushNow();
    };
  }, []);

  const pinKey = pins.map(pin => pin.id || pin.runId || '').join(',');
  useEffect(() => {
    const bootKey = `${datasetId || ''}:${labelsRevision}:${pinKey}:${focusRunId || ''}`;
    const sameBoot = bootedFor.current === bootKey;
    // A background read of the saved copy must never overwrite edits made here that are
    // still waiting to save, or being saved. The save settles the cache itself.
    if (sameBoot && dirtyRef.current) return;
    if (sameBoot && skipBootFromOwnSave.current) {
      skipBootFromOwnSave.current = false;
      setPhase('ready');
      return;
    }
    if (!sameBoot) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      dirtyRef.current = false;
      skipBootFromOwnSave.current = false;
    }
    skipSave.current = true;
    const stored = storedDocument.data;
    const hasPaintedDocument = Boolean(stored?.has_document && stored.document);
    // Pending, fetching, or not yet enabled with a known file — never treat as empty.
    const waiting =
      Boolean(datasetId) &&
      !hasPaintedDocument &&
      (storedDocument.isPending ||
        storedDocument.isFetching ||
        (!storedDocument.isSuccess && !storedDocument.isError));
    // A failed / timed-out GET must never look like an empty report (TEN-287).
    if (Boolean(datasetId) && storedDocument.isError && !stored) {
      setPhase('error');
      return () => {
        if (fitRestTimer.current) clearTimeout(fitRestTimer.current);
      };
    }
    // "No pages yet" only after a successful GET with zero pages — never while the
    // request has not started, is in flight, or failed (TEN-287 C1).
    const settledEmpty = Boolean(datasetId) && storedDocument.isSuccess && !hasPaintedDocument;

    // Project files still loading: no file id yet. Stay on loading from mount.
    if (!datasetId && !fileListReady) {
      setPhase('loading');
      return () => {
        if (fitRestTimer.current) clearTimeout(fitRestTimer.current);
      };
    }

    if (waiting) {
      // Warm cache only when this dataset already painted real pages. An earlier empty
      // shell (no file id yet, or a blank boot) must not look like "No pages yet" with
      // Add page while the document GET is still in flight (TEN-287 C1).
      const sameDatasetWarm =
        Boolean(datasetId) &&
        bootedFor.current.startsWith(`${datasetId}:`) &&
        documentRef.current.pages.length > 0;
      setPhase(sameDatasetWarm ? 'ready' : 'loading');
      return () => {
        if (fitRestTimer.current) clearTimeout(fitRestTimer.current);
      };
    }

    let next: ReportDocument;
    if (stored?.has_document && stored.document) {
      next = materializeForFirstPaint(normalizeReportDocument(stored.document));
    } else if (pins.length) {
      next = materializeForFirstPaint(documentFromPins(pins));
    } else if (settledEmpty || (!datasetId && fileListReady)) {
      next = emptyShell();
    } else {
      next = materializeForFirstPaint(emptyDocument());
    }

    setDocument(next);
    if (!collabBase.current) collabBase.current = next;
    const focus = String(focusRunId || '').trim();
    const focusedPage = focus
      ? next.pages.find(page => page.objects.some(obj => obj.runId === focus))
      : null;
    setPageId(current => {
      if (focusedPage) return focusedPage.id;
      return next.pages.some(item => item.id === current) ? current : next.pages[0]?.id || '';
    });
    if (bootedFor.current !== bootKey) {
      setSelectedId(null);
      setPaintSourceId(null);
      bootedFor.current = bootKey;
    }
    setPhase('ready');
    // An empty shell must not PUT — the API requires pages or pins.
    skipSave.current = next.pages.length === 0;

    // Fit the remaining pages off the first paint so a 90-slide deck opens on page 1.
    if (fitRestTimer.current) clearTimeout(fitRestTimer.current);
    if (next.pages.length > 1) {
      fitRestTimer.current = setTimeout(() => {
        setDocument(current => {
          if (bootedFor.current !== bootKey) return current;
          return fitDocumentTextFrames(current);
        });
      }, 0);
    }

    return () => {
      if (fitRestTimer.current) clearTimeout(fitRestTimer.current);
    };
    // pins content is covered by pinKey; avoid re-booting on a new [] each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    datasetId,
    fileListReady,
    pinKey,
    labelsRevision,
    focusRunId,
    storedDocument.data,
    storedDocument.isPending,
    storedDocument.isFetching,
    storedDocument.isError,
    storedDocument.isSuccess,
    storedDocument.isFetched,
  ]);

  useEffect(() => {
    if (!selected) {
      setLinkDraft('');
      setLinkPageId('');
      return;
    }
    const href = linkForTarget(selected, textRange);
    const resolved = resolveTextHref(href);
    if (resolved?.kind === 'page') {
      setLinkPageId(resolved.pageId);
      setLinkDraft('');
    } else {
      setLinkPageId('');
      setLinkDraft(resolved?.kind === 'url' ? resolved.url : '');
    }
  }, [selected, textRange]);

  const patchStyle = (patch: Partial<TextBoxStyle>) => {
    if (!page || !selected) return;
    commit(setObjectTextStyle(document, page.id, selected.id, patch));
  };

  /**
   * List / indent on every paragraph covered by the selection (Cmd-A → all lines).
   * Collapsed caret → that line only; no selection → whole box (TEN-143 C10).
   */
  const patchListOnLine = (patch: {
    listStyle?: ListStyle;
    listIndent?: number;
    listIndentDelta?: number;
  }) => {
    if (!page || !selected || selected.kind !== 'text') return;
    // Prefer the latest committed doc (draft sync / blur may have just run).
    const baseDoc = documentRef.current;
    const baseObj =
      baseDoc.pages
        .find(item => item.id === page.id)
        ?.objects.find(item => item.id === selected.id) || selected;
    if (baseObj.kind !== 'text') return;
    const live = liveCaretRef.current;
    const plain = objectPlainText(baseObj);
    // While the inline editor still holds newer lines, flush them first so list
    // / indent see every paragraph.
    let doc = baseDoc;
    let obj = baseObj;
    if (live && live.text !== plain) {
      doc = setObjectText(
        baseDoc,
        page.id,
        selected.id,
        baseObj.runs.length
          ? { text: live.text, runs: replaceRunsText(baseObj.runs, live.text) }
          : { text: live.text }
      );
      obj =
        doc.pages
          .find(item => item.id === page.id)
          ?.objects.find(item => item.id === selected.id) || baseObj;
      if (obj.kind !== 'text') return;
    }
    const rangeText = live?.text ?? objectPlainText(obj);
    const range =
      live && (editing?.id === selected.id || textRange?.id === selected.id)
        ? { start: live.start, end: live.end, text: rangeText }
        : textRange && textRange.id === selected.id
          ? {
              start: textRange.start,
              end: textRange.end,
              text: objectPlainText(obj),
            }
          : null;
    const lineCount = Math.max(
      1,
      (obj.paragraphs && obj.paragraphs.length) || objectPlainText(obj).split('\n').length || 1
    );
    const stepperLine = Math.max(0, Math.min(lineCount - 1, listLineIndexRef.current));
    if (range) {
      const indexes = lineIndexesInRange(range.text, range.start, range.end);
      // A multi-line selection still bullets every covered line. A collapsed caret
      // follows the List stepper, not a leftover caret at the end of the box.
      const multi = indexes.length > 1;
      commit(
        setObjectParagraphList(doc, page.id, selected.id, multi ? indexes : [stepperLine], patch)
      );
      return;
    }
    commit(setObjectParagraphList(doc, page.id, selected.id, [stepperLine], patch));
  };

  const selectListLine = (index: number) => {
    if (!selected || selected.kind !== 'text') return;
    const text = objectPlainText(selected);
    const lines = text.split('\n');
    const line = Math.max(0, Math.min(Math.max(0, lines.length - 1), index));
    let start = 0;
    for (let i = 0; i < line; i++) start += (lines[i] || '').length + 1;
    listLineIndexRef.current = line;
    setListLineIndex(line);
    liveCaretRef.current = { text, start, end: start };
    setTextRange({ id: selected.id, start, end: start });
  };

  const selectedTable = selected?.kind === 'table' ? selected : null;
  const selectedChart = selected?.kind === 'chart' ? selected : null;
  const chartPaletteMode = slidesChartPaletteMode(selectedChart?.chartPalette);
  const selectedTableBook = usePageTableBook(
    datasetId,
    page?.id || '',
    String(selectedTable?.tableSpecId || '').trim()
  );
  // A table added from an analysis result has no saved table; its rows come from the result.
  const selectedRunId =
    selectedTable && !String(selectedTable.tableSpecId || '').trim()
      ? String(selectedTable.runId || '').trim()
      : '';
  const selectedRunTable = useRunTablePage(selectedRunId, datasetId);
  const selectedBook = useMemo(
    () =>
      selectedRunId
        ? ((bookFromRunTable(selectedRunTable.data?.rows) as Record<string, unknown> | null) ??
          undefined)
        : (selectedTableBook.data as Record<string, unknown> | undefined),
    [selectedRunId, selectedRunTable.data, selectedTableBook.data]
  );
  const projectFiles = useProjectDatasets(projectId);
  const projectFileIds = useMemo(
    () =>
      (projectFiles.data || [])
        .map(row => {
          const file = row as { id?: string; dataset_id?: string };
          return String(file.dataset_id || file.id || '');
        })
        .filter(Boolean),
    [projectFiles.data]
  );
  const tableList = useDatasetTableList(datasetId, {
    acrossVersions: true,
    fileIds: projectFileIds,
  });
  const sourceOptions = useMemo(() => savedTableOptions(tableList.data?.specs), [tableList.data]);
  const tableListPlaceholder = savedTableListPlaceholder({
    pending: tableList.isPending || (tableList.isFetching && !tableList.data),
    failed: tableList.isError,
    count: sourceOptions.length,
  });
  const slideStaleSpecIds = useMemo(() => {
    const ids = new Set(staleSpecIdSet ? Array.from(staleSpecIdSet) : []);
    for (const id of specIdsWithMissingQuestions(tableList.data?.specs)) ids.add(id);
    return ids;
  }, [staleSpecIdSet, tableList.data]);
  const savedTablesForTips = useMemo<LiveValueSavedTable[]>(
    () =>
      (tableList.data?.specs || []).map(spec => ({
        specId: String(spec.spec_id || spec.id || '').trim() || null,
        number: Number(spec.number ?? spec.table_number) || null,
        label: String(spec.label || spec.name || '').trim() || null,
      })),
    [tableList.data]
  );
  const liveSourcesForTips = useMemo(() => {
    const books = [
      ...liveBooks.map((query, index) =>
        query.data && typeof query.data === 'object'
          ? { ...(query.data as Record<string, unknown>), spec_id: liveSpecIds[index] }
          : null
      ),
      ...liveRuns.map(query =>
        query.data && typeof query.data === 'object'
          ? (query.data as Record<string, unknown>)
          : null
      ),
    ];
    return sourcesFromBooks(books);
  }, [liveBooks, liveRuns, liveSpecIds]);
  const pinOptions = useMemo(() => pinnedOutputOptions(pins), [pins]);
  const selectedLive = selected?.kind === 'text' ? objectBinding(selected) : null;
  const pageTables = useMemo(
    () => (page?.objects || []).filter(obj => obj.kind === 'table'),
    [page]
  );
  /** Tables on any slide — commentary pages rarely have their own. */
  const reportTables = useMemo(() => listReportTables(document), [document]);
  const fromTableOptions = useMemo(() => {
    const placed = reportTables.map(entry => ({
      value: entry.table.id,
      label: reportTableOptionLabel(entry),
      table: entry.table,
      pageId: entry.pageId,
    }));
    const placedSpecs = new Set(
      placed.map(item => String(item.table.tableSpecId || '').trim()).filter(Boolean)
    );
    const saved = sourceOptions
      .filter(option => option.value && !placedSpecs.has(option.value))
      .map(option => ({
        value: `spec:${option.value}`,
        label: option.label,
        table: null as ReportObject | null,
        pageId: '',
        tableSpecId: option.value,
      }));
    return [...placed, ...saved];
  }, [reportTables, sourceOptions]);

  const activePreset =
    STYLE_PRESETS.find(preset => {
      if (!selected || selected.kind !== 'text') return false;
      const style = selected.textStyle;
      return (
        style.fontSizePt === preset.style.fontSizePt &&
        Boolean(style.bold) === Boolean(preset.style.bold ?? style.bold) &&
        (preset.style.color ? style.color === preset.style.color : true)
      );
    })?.label || 'Headline';

  const houseStyleLabel = selectedTable
    ? tableStylePresetLabel(selectedTable.tableStyle.preset)
    : 'House style';

  const startEditing = (objectId: string, seed: string | null) => {
    const target = page?.objects.find(item => item.id === objectId);
    if (!canEditTextInPlace(target)) return;
    setSelectedId(objectId);
    setTextRange(null);
    const initial = seed ?? (target ? objectPlainText(target) : '');
    setEditingDraft(initial);
    liveCaretRef.current = { text: initial, start: 0, end: initial.length };
    setEditing({ id: objectId, seed });
  };

  const finishEditing = (text: string) => {
    const current = editing;
    setEditing(null);
    setEditingDraft(null);
    setRemoteEditText(null);
    if (skipEditFinishRef.current) {
      skipEditFinishRef.current = false;
      return;
    }
    if (!current || !page) return;
    const latest = documentRef.current;
    const host = latest.pages.find(item => item.id === page.id) || page;
    const target = host.objects.find(item => item.id === current.id);
    if (!target || text === objectPlainText(target)) return;
    collab.sendText(current.id, objectPlainText(target), text);
    commit(
      setObjectText(
        latest,
        page.id,
        current.id,
        target.runs.length ? { text, runs: replaceRunsText(target.runs, text) } : { text }
      )
    );
  };

  const selectObject = (objectId: string) => {
    if (paintSourceId && page && paintSourceId !== objectId) {
      commit(copyStyles(document, page.id, paintSourceId, [objectId]));
      setPaintSourceId(null);
      setSelectedId(objectId);
      setSelectedRowIds([]);
      return;
    }
    setSelectedId(objectId);
    setTextRange(prev => (prev && prev.id === objectId ? prev : null));
    if (selectedId !== objectId) {
      listLineIndexRef.current = 0;
      setListLineIndex(0);
    }
    setSelectedRowIds([]);
    setAddingRule(false);
    setInspectorTab('page');
  };

  const createPageWithLayout = (layoutId: string, title?: string) => {
    const next = addPage(document, {
      title: title || `Page ${document.pages.length + 1}`,
      layoutId,
      afterPageId: page?.id,
    });
    const created = next.pages.find(
      item => !document.pages.some(existing => existing.id === item.id)
    );
    commit(next);
    if (created) setPageId(created.id);
    setSelectedId(null);
    setAddPageOpen(false);
    setLayoutPickerMode('add');
  };

  const applySavedTemplate = (templateId: string) => {
    const template = document.pageTemplates.find(item => item.id === templateId);
    if (!template) return;
    const next = applyPageTemplate(document, template, {
      title: template.name,
      afterPageId: page?.id,
    });
    const created = next.pages.find(
      item => !document.pages.some(existing => existing.id === item.id)
    );
    commit(next);
    if (created) setPageId(created.id);
    setSelectedId(null);
    setAddPageOpen(false);
  };

  useEffect(() => {
    if (!pageMenu) return;
    const close = () => setPageMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [pageMenu]);

  const addText = () => {
    const host = latestPage();
    if (!host) return;
    const before = new Set(host.objects.map(obj => obj.id));
    const next = insertTextBox(documentRef.current, host.id, {
      text: 'New text',
      frame: nextFreeTextFrame(host),
      textStyle: STYLE_PRESETS[0]?.style,
    });
    const created = next.pages
      .find(item => item.id === host.id)
      ?.objects.find(obj => !before.has(obj.id));
    commit(next);
    if (created) setSelectedId(created.id);
  };

  const addTable = () => {
    const host = latestPage();
    if (!host) return;
    const size = { w: 0.84, h: 0.52 };
    const before = new Set(host.objects.map(obj => obj.id));
    const next = insertTable(documentRef.current, host.id, {
      frame: nextFreeFrame(host, size, { x: 0.08, y: 0.28 }),
      tableStyle: { preset: 'default' },
    });
    const created = next.pages
      .find(item => item.id === host.id)
      ?.objects.find(obj => !before.has(obj.id));
    commit(next);
    if (created) {
      setSelectedId(created.id);
      setEditCells(false);
      setSelectedRowIds([]);
    }
  };

  const addCalculation = (fn: CalcFn) => {
    const host = latestPage();
    if (!host) return;
    const table =
      pageTables.find(obj => obj.id === selectedId) ||
      pageTables[0] ||
      reportTables[0]?.table ||
      null;
    const specId = String(table?.tableSpecId || '').trim();
    const bookIndex = specId ? liveSpecIds.indexOf(specId) : -1;
    const book =
      bookIndex >= 0 && liveBooks[bookIndex]?.data && typeof liveBooks[bookIndex]?.data === 'object'
        ? (liveBooks[bookIndex]!.data as Record<string, unknown>)
        : null;
    const need = fn === 'divide' || fn === 'subtract' ? 2 : 3;
    const cells =
      calcCellsFromBook(book, need).length > 0
        ? calcCellsFromBook(book, need)
        : [
            { rowKey: 'Row 1', colKey: 'Total' },
            { rowKey: 'Row 2', colKey: 'Total' },
            { rowKey: 'Row 3', colKey: 'Total' },
          ].slice(0, need);
    const binding = normalizeTextBinding(
      calcBindingPayload({
        fn,
        cells,
        sourceObjectId: table?.id || null,
        runId: table?.runId || null,
        pinId: table?.pinId || null,
        tableSpecId: table?.tableSpecId || null,
      })
    );
    const value = binding ? resolveBindingText(binding, { source: book }) : '';
    const before = new Set(host.objects.map((obj: { id: string }) => obj.id));
    const next = insertTextBox(documentRef.current, host.id, {
      text: value || `${calcFnLabel(fn)}: —`,
      frame: nextFreeTextFrame(host),
      textStyle: { fontSizePt: 18, bold: true, ...(STYLE_PRESETS[0]?.style || {}) },
      binding,
    });
    const created = next.pages
      .find(item => item.id === host.id)
      ?.objects.find((obj: { id: string }) => !before.has(obj.id));
    commit(next);
    if (created) setSelectedId(created.id);
  };

  const addCalcGridOnPage = () => {
    const host = latestPage();
    if (!host) return;
    let seed =
      'Calculation grid\nType numbers or =formulas. Use Tables → Calculation grid… for Fill down / Fill right, then Add to report.';
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem('tensr.calcGrid.placeOnReport')
          : null;
      if (raw) {
        const parsed = JSON.parse(raw) as { text?: string };
        if (parsed?.text) seed = String(parsed.text);
        window.sessionStorage.removeItem('tensr.calcGrid.placeOnReport');
      }
    } catch {
      /* keep the empty-grid seed */
    }
    const before = new Set(host.objects.map((obj: { id: string }) => obj.id));
    const next = insertTextBox(documentRef.current, host.id, {
      text: seed,
      frame: nextFreeFrame(host, { w: 0.72, h: 0.36 }, { x: 0.14, y: 0.28 }),
      textStyle: {
        fontSizePt: 12,
        fontFamily: 'JetBrains Mono',
        ...(STYLE_PRESETS[0]?.style || {}),
      },
    });
    const created = next.pages
      .find(item => item.id === host.id)
      ?.objects.find((obj: { id: string }) => !before.has(obj.id));
    commit(next);
    if (created) setSelectedId(created.id);
  };

  const addChart = (chartType: string | null = 'pyramid') => {
    const host = latestPage();
    if (!host) return;
    selectCreated(
      insertChart(documentRef.current, host.id, {
        chartType,
        frame: nextFreeFrame(host, { w: 0.72, h: 0.52 }, { x: 0.14, y: 0.24 }),
      })
    );
  };

  /** Add a saved table to the page, centred on a drop point when there is one. */
  const addSavedTable = (specId: string, point?: { x: number; y: number }) => {
    const host = latestPage();
    if (!host || !specId) return;
    const size = { w: 0.84, h: 0.52 };
    const before = new Set(host.objects.map(obj => obj.id));
    const next = insertTable(documentRef.current, host.id, {
      tableSpecId: specId,
      frame: point ? frameAtDrop(point, size) : nextFreeFrame(host, size, { x: 0.08, y: 0.28 }),
      tableStyle: { preset: 'default' },
    });
    const pageAfter = next.pages.find(item => item.id === host.id);
    // Filling an empty layout slot reuses that object's id — still select it so
    // the preview and inspector follow the linked table, not a previous selection.
    const created =
      pageAfter?.objects.find(obj => !before.has(obj.id)) ||
      pageAfter?.objects.find(
        obj =>
          (obj.kind === 'table' || obj.kind === 'chart') &&
          String(obj.tableSpecId || '').trim() === String(specId).trim()
      );
    commit(next);
    if (created) {
      setSelectedId(created.id);
      setEditCells(false);
      setSelectedRowIds([]);
    }
  };

  /** Add a pinned analysis output (no saved table) to the page at a drop point. */
  const addPinnedOutput = (
    pin: { id: string; runId: string },
    point?: { x: number; y: number }
  ) => {
    const host = latestPage();
    if (!host || !pin.runId) return;
    const size = { w: 0.84, h: 0.52 };
    const before = new Set(host.objects.map(obj => obj.id));
    const next = insertTable(documentRef.current, host.id, {
      runId: pin.runId,
      pinId: pin.id,
      frame: point ? frameAtDrop(point, size) : nextFreeFrame(host, size, { x: 0.08, y: 0.28 }),
      tableStyle: { preset: 'default' },
    });
    const pageAfter = next.pages.find(item => item.id === host.id);
    const created =
      pageAfter?.objects.find(obj => !before.has(obj.id)) ||
      pageAfter?.objects.find(
        obj =>
          (obj.kind === 'table' || obj.kind === 'chart') &&
          String(obj.runId || '').trim() === String(pin.runId).trim()
      );
    commit(next);
    if (created) {
      setSelectedId(created.id);
      setEditCells(false);
      setSelectedRowIds([]);
    }
  };

  const draggedSpecId = (event: ReactDragEvent<HTMLElement>): string =>
    event.dataTransfer?.getData(SAVED_TABLE_DRAG_TYPE) ||
    (draggingTray?.kind === 'saved_table' ? draggingTray.id : '') ||
    '';

  const draggedPinnedOutput = (
    event: ReactDragEvent<HTMLElement>
  ): { id: string; runId: string } | null => {
    const raw =
      event.dataTransfer?.getData(PINNED_OUTPUT_DRAG_TYPE) ||
      (draggingTray?.kind === 'pinned_output' ? draggingTray.id : '');
    if (!raw) return null;
    const pin = pinOptions.find(option => option.id === raw || option.runId === raw);
    if (pin) return { id: pin.id, runId: pin.runId };
    // Payload may be "pinId|runId" when the tray list has not refreshed yet.
    const [id, runId] = String(raw).split('|');
    if (runId) return { id: id || `pin-${runId}`, runId };
    return null;
  };

  const preferredTable = (): ReportObject | null => {
    if (selectedTable) return selectedTable;
    if (selectedLive?.sourceObjectId) {
      return (
        reportTables.find(entry => entry.table.id === selectedLive.sourceObjectId)?.table ||
        pageTables.find(obj => obj.id === selectedLive.sourceObjectId) ||
        null
      );
    }
    if (selectedLive?.tableSpecId) {
      return (
        reportTables.find(entry => entry.table.tableSpecId === selectedLive.tableSpecId)?.table ||
        null
      );
    }
    return pageTables[0] || reportTables[0]?.table || null;
  };

  const selectCreatedOnPage = (next: ReportDocument, before: Set<string>) => {
    if (!page) return;
    const created = next.pages
      .find(item => item.id === page.id)
      ?.objects.find(obj => !before.has(obj.id));
    commit(next);
    if (created) setSelectedId(created.id);
  };

  /**
   * The table book already on screen. Page tables and live text cache that book
   * under the report filter as the last key part. A lookup that stops at the
   * spec id misses the loaded book, so + Live value inserts a dash and a blank row.
   */
  const cachedBook = (table: ReportObject | null): unknown => {
    if (!table?.tableSpecId || !datasetId) return undefined;
    const specId = String(table.tableSpecId);
    const hostPageId =
      reportTables.find(entry => entry.table.id === table.id)?.pageId || page?.id || '';
    const keys = [
      hostPageId
        ? [...projectQueryKeys.pageTable(datasetId, hostPageId, specId), reportFilterParam]
        : null,
      [...projectQueryKeys.pageTable(datasetId, LIVE_TEXT_PAGE_ID, specId), reportFilterParam],
    ];
    for (const key of keys) {
      if (!key) continue;
      const book = queryClient.getQueryData(key);
      if (book) return book;
    }
    return undefined;
  };

  const resolveFromTable = (
    value: string | null | undefined
  ): { table: ReportObject | null; tableSpecId: string | null } => {
    const raw = String(value || '').trim();
    if (!raw) return { table: null, tableSpecId: null };
    if (raw.startsWith('spec:')) {
      return { table: null, tableSpecId: raw.slice(5) || null };
    }
    const hit = reportTables.find(entry => entry.table.id === raw);
    return {
      table: hit?.table || pageTables.find(obj => obj.id === raw) || null,
      tableSpecId: hit?.table.tableSpecId || null,
    };
  };

  const liveBindingPayload = (
    kind: TextBindingKind,
    table: ReportObject | null,
    current: TextBinding | null,
    tableSpecId?: string | null
  ) => {
    // One binding: saved table id wins. Placement ids come only from that table
    // (never keep a stale sourceObjectId that pointed at a different page table).
    const specId = table?.tableSpecId || tableSpecId || current?.tableSpecId || null;
    const keys = defaultCellKeys(table, document.defaultLabels, cachedBook(table));
    if (kind === 'page_number') {
      return { kind: 'page_number' as const, template: current?.template || '{n}' };
    }
    if (kind === 'sample_size') {
      return {
        kind: 'sample_size' as const,
        sourceObjectId: table?.id || null,
        runId: table?.runId || null,
        pinId: table?.pinId || null,
        tableSpecId: specId,
        fingerprint: current?.fingerprint || null,
        stale: Boolean(current?.stale),
      };
    }
    return {
      kind: 'cell' as const,
      rowKey: current?.kind === 'cell' && current.rowKey ? current.rowKey : keys.rowKey,
      colKey: current?.kind === 'cell' && current.colKey ? current.colKey : keys.colKey,
      stat: current?.stat || 'percent',
      sourceObjectId: table?.id || null,
      runId: table?.runId || null,
      pinId: table?.pinId || null,
      tableSpecId: specId,
      prefix: current?.prefix || '',
      suffix: current?.suffix || '',
      fingerprint: current?.fingerprint || null,
      stale: Boolean(current?.stale),
    };
  };

  const addLiveValue = (kind: TextBindingKind) => {
    if (!page) return;
    const table = preferredTable();
    const editingTarget = editing && editingObject && !editingObject.binding ? editingObject : null;
    // Inspector Content field (or in-place edit): insert at the caret / selection.
    const contentTarget =
      !editingTarget &&
      selected &&
      selected.kind === 'text' &&
      !selected.binding &&
      liveCaretRef.current
        ? selected
        : null;
    const insertTarget = editingTarget || contentTarget;
    if (insertTarget) {
      const caret = liveCaretRef.current;
      const draft =
        caret?.text ??
        (editingDraft != null && editingTarget ? editingDraft : objectPlainText(insertTarget));
      const range =
        caret != null
          ? { start: caret.start, end: caret.end }
          : textRange && textRange.id === insertTarget.id
            ? textRange
            : { start: draft.length, end: draft.length };
      const pageIndex = Math.max(
        0,
        document.pages.findIndex(item => item.id === page.id)
      );
      skipEditFinishRef.current = true;
      commit(
        insertLiveValueAtRange(
          document,
          page.id,
          insertTarget.id,
          liveBindingPayload(kind, table, null),
          range,
          {
            source: cachedBook(table),
            pageIndex,
            pageCount: document.pages.length,
            text: draft,
          }
        )
      );
      setSelectedId(insertTarget.id);
      setEditing(null);
      setEditingDraft(null);
      liveCaretRef.current = null;
      setTextRange(null);
      return;
    }
    const before = new Set(page.objects.map(obj => obj.id));
    if (kind === 'page_number') {
      selectCreatedOnPage(
        insertPageNumber(document, page.id, {
          frame: { x: 0.78, y: 0.9, w: 0.16, h: 0.06 },
          textStyle: { fontSizePt: 12, color: '#1E6B58', bold: true },
        }),
        before
      );
      return;
    }
    if (kind === 'sample_size') {
      selectCreatedOnPage(
        insertSampleSizeDescription(document, page.id, {
          sourceObjectId: table?.id || null,
          runId: table?.runId || null,
          pinId: table?.pinId || null,
          tableSpecId: table?.tableSpecId || null,
          frame: { x: 0.12, y: 0.72, w: 0.7, h: 0.08 },
          textStyle: { fontSizePt: 13, color: '#1E6B58', bold: true },
        }),
        before
      );
      return;
    }
    const keys = defaultCellKeys(table, document.defaultLabels, cachedBook(table));
    selectCreatedOnPage(
      insertDynamicText(document, page.id, {
        rowKey: keys.rowKey,
        colKey: keys.colKey,
        sourceObjectId: table?.id || null,
        runId: table?.runId || null,
        pinId: table?.pinId || null,
        tableSpecId: table?.tableSpecId || null,
        // Free space below existing objects — never the fixed chart slot (TEN-149 C4).
        frame: nextFreeTextFrame(page, { w: 0.28, h: 0.1 }),
        textStyle: { fontSizePt: 14, color: '#1E6B58', bold: true },
        source: cachedBook(table),
      }),
      before
    );
  };

  const rebindLiveValue = (kind: TextBindingKind, sourceTableId?: string | null) => {
    if (!page || !selected || selected.kind !== 'text') return;
    const current = objectBinding(selected);
    const resolved = sourceTableId != null ? resolveFromTable(sourceTableId) : null;
    const table =
      resolved?.table ||
      (current?.sourceObjectId
        ? reportTables.find(entry => entry.table.id === current.sourceObjectId)?.table ||
          pageTables.find(obj => obj.id === current.sourceObjectId) ||
          null
        : null) ||
      preferredTable();
    const pageIndex = Math.max(
      0,
      document.pages.findIndex(item => item.id === page.id)
    );
    const runIndex = selected.binding ? -1 : selected.runs.findIndex(run => Boolean(run.binding));
    commit(
      setObjectLiveBinding(
        document,
        page.id,
        selected.id,
        liveBindingPayload(kind, table, current, resolved?.tableSpecId),
        {
          source: cachedBook(table),
          pageIndex,
          pageCount: document.pages.length,
          runIndex: runIndex >= 0 ? runIndex : undefined,
        }
      )
    );
  };

  const applyHouseStyle = (preset: TableStylePreset) => {
    if (!page || !selectedTable) return;
    commit(setTableStyle(document, page.id, selectedTable.id, { preset }));
  };

  const addRuleFromCatalog = (catalogId: string) => {
    if (!page || !selectedTable) return;
    const entry = TABLE_RULE_CATALOG.find(item => item.id === catalogId);
    if (!entry) return;
    const nextRules: TableRule[] = [
      ...selectedTable.tableRules,
      { ...entry.rule, id: `rule-${Math.random().toString(16).slice(2, 10)}`, enabled: true },
    ];
    commit(setTableRules(document, page.id, selectedTable.id, nextRules));
    setAddingRule(false);
  };

  const removeRule = (ruleId: string) => {
    if (!page || !selectedTable) return;
    commit(
      setTableRules(
        document,
        page.id,
        selectedTable.id,
        selectedTable.tableRules.filter(rule => rule.id !== ruleId)
      )
    );
  };

  const toggleRule = (ruleId: string) => {
    if (!page || !selectedTable) return;
    commit(
      setTableRules(
        document,
        page.id,
        selectedTable.id,
        selectedTable.tableRules.map(rule =>
          rule.id === ruleId ? { ...rule, enabled: !rule.enabled } : rule
        )
      )
    );
  };

  const liveRows = useMemo(() => tableRowsForEditing(selectedBook), [selectedBook]);
  const liveRowLabels = useMemo(
    () => new Map(liveRows.map(row => [row.id, row.label] as const)),
    [liveRows]
  );
  const columnLabels = useMemo(() => {
    const out: Record<string, string> = {};
    const book = selectedBook as { banner_columns?: Array<Record<string, unknown>> } | undefined;
    for (const col of book?.banner_columns || []) {
      const id = String(col?.id || '').trim();
      if (id) out[id] = String(col?.label || '').trim();
    }
    return out;
  }, [selectedBook]);

  const editableRowIds = useMemo(() => {
    if (!selectedTable) return [] as string[];
    const edits = selectedTable.tableEdits;
    if (liveRows.length) {
      return currentRowOrder(
        liveRows.map(row => row.id),
        edits.rowOrder
      );
    }
    const ids = new Set<string>([
      ...edits.rowOrder,
      ...Object.keys(edits.renames),
      ...edits.hiddenRowIds,
      ...edits.merges.flatMap(merge => merge.rowIds),
    ]);
    return [...ids];
  }, [selectedTable, liveRows]);

  const rowDisplayLabel = (rowId: string) =>
    selectedTable?.tableEdits.renames[rowId] || liveRowLabels.get(rowId) || rowId;

  const ensureRowId = (raw: string) => {
    const label = raw.trim();
    if (!label) return null;
    const existing = editableRowIds.find(
      id =>
        id === label ||
        selectedTable?.tableEdits.renames[id] === label ||
        liveRowLabels.get(id) === label
    );
    if (existing) return existing;
    return (
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `row-${Math.random().toString(16).slice(2, 8)}`
    );
  };

  /* ------------------------------------------------- in-table row actions */

  const rowActionsFor = (obj: ReportObject): TableRowActions => ({
    selectedRowIds: selectedId === obj.id ? selectedRowIds : [],
    onRowDrop: (draggedId, targetId, placement, shownRowIds) => {
      if (!page) return;
      if (placement === 'onto') {
        commit(
          mergeTableRowsIntoNet(
            document,
            page.id,
            obj.id,
            [targetId, draggedId],
            document.defaultLabels.net || 'NET'
          )
        );
        setSelectedRowIds([]);
        return;
      }
      // The order the page shows now, so the row lands exactly where it was dropped.
      commit(
        reorderTableRows(
          document,
          page.id,
          obj.id,
          moveRowTo(shownRowIds, draggedId, targetId, placement)
        )
      );
    },
    onRowClick: (rowId, event) => {
      event.stopPropagation();
      if (selectedId !== obj.id) {
        selectObject(obj.id);
        setSelectedRowIds([rowId]);
        return;
      }
      setSelectedRowIds(current =>
        current.includes(rowId) ? current.filter(id => id !== rowId) : [...current, rowId]
      );
    },
    onCellContextMenu: (rowId, columnId, event) => {
      event.preventDefault();
      event.stopPropagation();
      const isHeader = rowId === '__header__';
      if (selectedId !== obj.id) selectObject(obj.id);
      if (!isHeader) {
        setSelectedRowIds(current =>
          selectedId === obj.id && current.includes(rowId) ? current : [rowId]
        );
      }
      setRenameDraft('');
      setRowMenu({
        objectId: obj.id,
        rowId,
        columnId,
        x: event.clientX,
        y: event.clientY,
        renaming: false,
      });
    },
  });

  useEffect(() => {
    if (!rowMenu) return;
    const close = () => setRowMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [rowMenu]);

  const menuTable = rowMenu
    ? page?.objects.find(obj => obj.id === rowMenu.objectId && obj.kind === 'table') || null
    : null;

  const runRowMenu = (
    action: 'hide' | 'up' | 'down' | 'net' | 'unhide' | 'hide_column' | 'colour_rows'
  ) => {
    if (!page || !menuTable || !rowMenu) return;
    const targets = selectedRowIds.length ? selectedRowIds : [rowMenu.rowId];
    if (action === 'hide') {
      commit(
        targets.reduce(
          (doc, rowId) => hideTableRow(doc, page.id, menuTable.id, rowId, true),
          document
        )
      );
      setSelectedRowIds([]);
    } else if (action === 'up' || action === 'down') {
      const order = currentRowOrder(
        liveRows.map(row => row.id),
        menuTable.tableEdits.rowOrder
      );
      commit(
        reorderTableRows(
          document,
          page.id,
          menuTable.id,
          moveRowInOrder(order, rowMenu.rowId, action === 'up' ? -1 : 1)
        )
      );
    } else if (action === 'net') {
      if (targets.length < 2) return;
      commit(
        mergeTableRowsIntoNet(
          document,
          page.id,
          menuTable.id,
          targets,
          document.defaultLabels.net || 'NET'
        )
      );
      setSelectedRowIds([]);
    } else if (action === 'colour_rows') {
      commit(
        setTableRules(
          document,
          page.id,
          menuTable.id,
          withColouredRows(menuTable.tableRules, targets)
        )
      );
      setSelectedRowIds([]);
    } else if (action === 'unhide') {
      commit(
        setTableEdits(document, page.id, menuTable.id, {
          ...menuTable.tableEdits,
          hiddenRowIds: [],
          hiddenColumnIds: [],
        })
      );
    } else if (action === 'hide_column') {
      if (!rowMenu.columnId) return;
      commit(
        setTableEdits(document, page.id, menuTable.id, {
          ...menuTable.tableEdits,
          hiddenColumnIds: [...menuTable.tableEdits.hiddenColumnIds, rowMenu.columnId],
        })
      );
    }
    setRowMenu(null);
  };

  const sortMenuColumn = (direction: SortDirection) => {
    if (!page || !menuTable || !rowMenu?.columnId) return;
    commit(
      setTableRules(
        document,
        page.id,
        menuTable.id,
        withColumnSort(menuTable.tableRules, rowMenu.columnId, direction)
      )
    );
    setRowMenu(null);
  };

  const colourMenuColumn = (mode: 'column' | 'above' | 'below') => {
    if (!page || !menuTable || !rowMenu?.columnId) return;
    const rules =
      mode === 'column'
        ? withColouredColumn(menuTable.tableRules, rowMenu.columnId)
        : withColumnComparison(menuTable.tableRules, rowMenu.columnId, mode);
    commit(setTableRules(document, page.id, menuTable.id, rules));
    setRowMenu(null);
  };

  const renameMenuRow = () => {
    if (!page || !menuTable || !rowMenu) return;
    const label = renameDraft.trim();
    if (!label) return;
    commit(renameTableRow(document, page.id, menuTable.id, rowMenu.rowId, label));
    setRowMenu(null);
  };

  const formatMenuCell = (
    patch: Partial<{
      fill: string;
      bold: boolean;
      borderColor: string;
      borderWidthPt: number;
    }>
  ) => {
    if (!page || !menuTable || !rowMenu?.columnId || rowMenu.rowId === '__header__') return;
    commit(
      setTableCellFormat(document, page.id, menuTable.id, rowMenu.rowId, rowMenu.columnId, patch)
    );
    setRowMenu(null);
  };

  const linkScopeNote = (() => {
    if (!selected || selected.kind !== 'text') return '';
    if (!textRange || textRange.id !== selected.id || textRange.end <= textRange.start) {
      return 'The link covers the whole text box. Select words in the box to link only those.';
    }
    const words = objectPlainText(selected).slice(textRange.start, textRange.end).trim();
    const shown = words.length > 40 ? `${words.slice(0, 39)}…` : words;
    return `The link covers only the selected words: “${shown}”.`;
  })();

  const applyLink = (href: string | null) => {
    if (!page || !selected || selected.kind !== 'text') return;
    const range = textRange && textRange.id === selected.id ? textRange : null;
    // Leaving the field untouched is not a change; it must not strip a link.
    if ((href || '') === linkForTarget(selected, range)) return;
    commit(withObjectHref(document, page.id, selected.id, href, range));
    setTextRange(null);
  };

  /* ---------------------------------------------------------- layout tools */

  const latestRef = useRef({ document, page, commit, snapOn });
  useEffect(() => {
    latestRef.current = { document, page, commit, snapOn };
  });

  const activeIds = selectedIds.filter(id =>
    (page?.objects || []).some(obj => obj.id === id && !obj.hidden)
  );
  const selectedObjects = (page?.objects || []).filter(obj => activeIds.includes(obj.id));
  const editingObject = editing ? page?.objects.find(obj => obj.id === editing.id) || null : null;
  useEffect(() => {
    if (editing && !editingObject) setEditing(null);
  }, [editing, editingObject]);
  const actionContext = { selectionCount: activeIds.length, clipboardCount: clipboard.length };
  const hiddenObjects = (page?.objects || []).filter(obj => obj.hidden);

  const pageHeightRatio = 1 / pageAspectRatio(document.aspect);
  const pageWidthPx =
    zoom === 'fit'
      ? stageSize.width > 0
        ? fitPageWidth(stageSize, {
            padding: 16,
            aspect: pageAspectRatio(document.aspect),
            viewport:
              typeof window === 'undefined'
                ? null
                : { width: window.innerWidth, height: window.innerHeight },
          })
        : undefined
      : BASE_PAGE_PX * zoom;
  const effectiveZoom = zoom === 'fit' ? (pageWidthPx ? pageWidthPx / BASE_PAGE_PX : 1) : zoom;
  const floatingBox = selectionBounds(selectedObjects.map(obj => preview?.[obj.id] || obj.frame));
  const floatingPageW = pageWidthPx || BASE_PAGE_PX;
  const floatingBar =
    floatingBox && !preview && !marquee && phase === 'ready'
      ? floatingToolbarPlacement(
          floatingBox,
          { w: floatingPageW, h: floatingPageW * pageHeightRatio },
          FLOATING_BAR_SIZE
        )
      : null;

  useEffect(() => {
    // Observe a size that does not depend on page zoom/scrollbar. Rounding stops
    // sub-pixel oscillation from feeding fit-zoom → overflow → ResizeObserver.
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      setStageSize(current =>
        current.width === width && current.height === height ? current : { width, height }
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [phase]);

  useEffect(() => {
    const onChange = () => {
      if (!globalThis.document.fullscreenElement) setFullScreen(false);
    };
    globalThis.document.addEventListener('fullscreenchange', onChange);
    return () => globalThis.document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => () => gestureCleanup.current?.(), []);

  const toggleFullScreen = () => {
    const next = !fullScreen;
    setFullScreen(next);
    if (next) {
      const request = rootRef.current?.requestFullscreen?.bind(rootRef.current);
      if (request) void Promise.resolve(request()).catch(() => undefined);
    } else if (globalThis.document.fullscreenElement) {
      void Promise.resolve(globalThis.document.exitFullscreen?.()).catch(() => undefined);
    }
  };

  const framesOf = (ids: string[]) => {
    const out: Record<string, ReportFrame> = {};
    for (const obj of page?.objects || []) {
      if (ids.includes(obj.id)) out[obj.id] = { ...obj.frame };
    }
    return out;
  };

  const applyFrames = (frames: Record<string, ReportFrame>) => {
    if (!page) return;
    let next = document;
    for (const [id, frame] of Object.entries(frames)) {
      next = moveObject(next, page.id, id, frame);
    }
    commit(next);
  };

  const startGesture = (gesture: NonNullable<typeof gestureRef.current>) => {
    gestureCleanup.current?.();
    gestureRef.current = gesture;
    const onMove = (event: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
      const distance = Math.hypot(event.clientX - g.startX, event.clientY - g.startY);
      if (!g.moved && distance < 3) return;
      g.moved = true;
      const { page: current, snapOn: snap } = latestRef.current;
      if (!current || !g.rect.width || !g.rect.height) return;
      const dx = (event.clientX - g.startX) / g.rect.width;
      const dy = (event.clientY - g.startY) / g.rect.height;
      if (g.kind === 'marquee') {
        const box = rectFromPoints(
          {
            x: (g.startX - g.rect.left) / g.rect.width,
            y: (g.startY - g.rect.top) / g.rect.height,
          },
          {
            x: (event.clientX - g.rect.left) / g.rect.width,
            y: (event.clientY - g.rect.top) / g.rect.height,
          }
        );
        g.marquee = box;
        setMarquee(box);
        const hits = objectsInRect(current, box);
        setSelectedIds(g.additive ? Array.from(new Set([...g.base, ...hits])) : hits);
        return;
      }
      if (g.kind === 'move') {
        const others = current.objects
          .filter(obj => !obj.hidden && !(obj.id in g.starts))
          .map(obj => obj.frame);
        const out = dragFrames(g.starts, dx, dy, { snap, others });
        g.latest = out.frames;
        setPreview(out.frames);
        setGuides(out.guides);
        return;
      }
      const start = g.objectId ? g.starts[g.objectId] : undefined;
      if (!start || !g.handle || !g.objectId) return;
      const next = resizeFrame(start, g.handle, dx, dy, {
        snap,
        keepAspect: event.shiftKey,
        pageAspect: g.rect.width / g.rect.height,
      });
      g.latest = { [g.objectId]: next };
      setPreview(g.latest);
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      gestureCleanup.current = null;
      const g = gestureRef.current;
      gestureRef.current = null;
      setPreview(null);
      setGuides([]);
      setMarquee(null);
      if (!g) return;
      if (g.moved) suppressClickUntil.current = Date.now() + 150;
      if (g.moved && g.latest && g.kind !== 'marquee') {
        const { document: doc, page: current, commit: save } = latestRef.current;
        if (!current) return;
        let next = doc;
        for (const [id, frame] of Object.entries(g.latest)) {
          next = moveObject(next, current.id, id, frame);
        }
        save(next);
      } else if (!g.moved && g.kind === 'move' && !g.additive && g.objectId) {
        // A plain click on one of several selected objects keeps only that one.
        setSelectedIds([g.objectId]);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    gestureCleanup.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  };

  const beginMove = (event: ReactPointerEvent<HTMLElement>, obj: ReportObject) => {
    if (event.button !== 0 || paintSourceId || !page || !pageRef.current) return;
    pointerHandledAt.current = Date.now();
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    let ids = activeIds;
    if (additive) {
      ids = toggleSelection(activeIds, obj.id, true);
      setSelectedIds(ids);
      if (!ids.includes(obj.id)) return;
    } else if (!activeIds.includes(obj.id)) {
      ids = [obj.id];
      setSelectedIds(ids);
      setSelectedRowIds([]);
      setAddingRule(false);
      setInspectorTab('page');
    }
    startGesture({
      kind: 'move',
      startX: event.clientX,
      startY: event.clientY,
      rect: pageRef.current.getBoundingClientRect(),
      starts: framesOf(ids),
      objectId: obj.id,
      additive,
      moved: false,
      latest: null,
      marquee: null,
      base: ids,
    });
  };

  const beginResize = (event: ReactPointerEvent<HTMLElement>, handle: ResizeHandle) => {
    const target = selectedObjects.length === 1 ? selectedObjects[0] : null;
    if (event.button !== 0 || !target || !pageRef.current) return;
    event.stopPropagation();
    event.preventDefault();
    startGesture({
      kind: 'resize',
      startX: event.clientX,
      startY: event.clientY,
      rect: pageRef.current.getBoundingClientRect(),
      starts: { [target.id]: { ...target.frame } },
      handle,
      objectId: target.id,
      additive: false,
      moved: false,
      latest: null,
      marquee: null,
      base: [target.id],
    });
  };

  const beginMarquee = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || event.target !== event.currentTarget || !pageRef.current) return;
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    startGesture({
      kind: 'marquee',
      startX: event.clientX,
      startY: event.clientY,
      rect: pageRef.current.getBoundingClientRect(),
      starts: {},
      additive,
      moved: false,
      latest: null,
      marquee: null,
      base: additive ? activeIds : [],
    });
  };

  const selectCreated = (next: ReportDocument) => {
    const host = latestPage();
    const before = new Set((host?.objects || []).map(obj => obj.id));
    const created =
      next.pages
        .find(item => item.id === host?.id)
        ?.objects.filter(obj => !before.has(obj.id))
        .map(obj => obj.id) || [];
    commit(next);
    if (created.length) setSelectedIds(created);
  };

  const addShape = (shapeType: ReportShapeType) => {
    const host = latestPage();
    if (!host) return;
    const lineLike = shapeType === 'line' || shapeType === 'arrow';
    const size = lineLike
      ? { w: 0.3, h: 0.06 }
      : shapeType === 'callout'
        ? { w: 0.34, h: 0.22 }
        : { w: 0.3, h: 0.2 };
    const preferred = lineLike
      ? { x: 0.3, y: 0.45 }
      : shapeType === 'callout'
        ? { x: 0.3, y: 0.3 }
        : { x: 0.35, y: 0.35 };
    selectCreated(
      insertShape(documentRef.current, host.id, {
        shapeType,
        frame: nextFreeFrame(host, size, preferred),
        text: shapeType === 'callout' ? 'Add a note' : '',
      })
    );
  };

  const addImageFromAddress = () => {
    const host = latestPage();
    if (!host) return;
    const url = normalizeImageAddress(imageDraft);
    if (!url) {
      setImageError('Enter a web address that starts with https://');
      return;
    }
    selectCreated(
      insertImage(documentRef.current, host.id, {
        imageUrl: url,
        frame: nextFreeFrame(host, { w: 0.5, h: 0.4 }, { x: 0.25, y: 0.25 }),
      })
    );
    setImageDraft('');
    setImageError('');
    setImageOpen(false);
  };

  const addImageFromFile = async (file: File) => {
    const host = latestPage();
    if (!host) return;
    if (!isAcceptedImageType(file.type)) {
      setImageError('Choose a PNG, JPEG, GIF or WebP picture.');
      return;
    }
    setImageError('');
    let stored: StoredPicture | null = null;
    try {
      stored = await imageFileToDataUrl(file);
    } catch {
      stored = null;
    }
    if (!stored) {
      setImageError('That picture could not be read or is too large. Try a smaller one.');
      return;
    }
    const pictured = frameForPicture(stored.width, stored.height);
    selectCreated(
      insertImage(documentRef.current, host.id, {
        imageUrl: stored.dataUrl,
        frame: nextFreeFrame(host, { w: pictured.w, h: pictured.h }, pictured),
      })
    );
    setImageDraft('');
    setImageOpen(false);
  };

  const runAction = (id: LayoutActionId) => {
    if (!page) return;
    const ids = activeIds;
    const byZ = selectedObjects
      .slice()
      .sort((a, b) => a.zIndex - b.zIndex)
      .map(obj => obj.id);
    const each = (
      list: string[],
      step: (doc: ReportDocument, objectId: string) => ReportDocument
    ) => list.reduce((doc, objectId) => step(doc, objectId), document);
    switch (id) {
      case 'copy':
        if (ids.length) {
          setClipboard(copyObjects(document, page.id, ids));
          pasteCount.current = 0;
        }
        return;
      case 'paste':
        if (clipboard.length) {
          pasteCount.current += 1;
          selectCreated(pasteObjects(document, page.id, clipboard, 0.02 * pasteCount.current));
        }
        return;
      case 'duplicate':
        if (ids.length) selectCreated(each(ids, (doc, oid) => duplicateObject(doc, page.id, oid)));
        return;
      case 'delete':
        if (!ids.length) return;
        commit(each(ids, (doc, oid) => deleteObject(doc, page.id, oid)));
        setSelectedIds([]);
        return;
      case 'hide':
        if (!ids.length) return;
        commit(each(ids, (doc, oid) => setObjectHidden(doc, page.id, oid, true)));
        setSelectedIds([]);
        return;
      case 'select_all':
        setSelectedIds(page.objects.filter(obj => !obj.hidden).map(obj => obj.id));
        return;
      case 'bring_forward':
        commit(each(byZ.slice().reverse(), (doc, oid) => bringObjectForward(doc, page.id, oid)));
        return;
      case 'send_backward':
        commit(each(byZ, (doc, oid) => sendObjectBackward(doc, page.id, oid)));
        return;
      case 'bring_to_front':
        commit(each(byZ, (doc, oid) => bringToFront(doc, page.id, oid)));
        return;
      case 'send_to_back':
        commit(each(byZ.slice().reverse(), (doc, oid) => sendToBack(doc, page.id, oid)));
        return;
      case 'align_left':
      case 'align_center':
      case 'align_right':
      case 'align_top':
      case 'align_middle':
      case 'align_bottom':
        commit(alignObjects(document, page.id, ids, id.replace('align_', '') as never));
        return;
      case 'distribute_horizontal':
        commit(distributeObjects(document, page.id, ids, 'horizontal'));
        return;
      case 'distribute_vertical':
        commit(distributeObjects(document, page.id, ids, 'vertical'));
        return;
      case 'insert_text':
        addText();
        return;
      case 'insert_table':
        addTable();
        return;
      case 'insert_chart':
        addChart('pyramid');
        return;
      case 'insert_image':
        setImageError('');
        setImageOpen(true);
        return;
      case 'insert_rectangle':
      case 'insert_ellipse':
      case 'insert_line':
      case 'insert_arrow':
      case 'insert_callout':
        addShape(id.replace('insert_', '') as ReportShapeType);
        return;
      case 'insert_calc_sum':
        addCalculation('sum');
        return;
      case 'insert_calc_average':
        addCalculation('average');
        return;
      case 'insert_calc_count':
        addCalculation('count');
        return;
      case 'insert_calc_max':
        addCalculation('max');
        return;
      case 'insert_calc_min':
        addCalculation('min');
        return;
      case 'insert_calc_divide':
        addCalculation('divide');
        return;
      case 'insert_calc_any_of':
        addCalculation('any_of');
        return;
      case 'insert_calc_grid':
        addCalcGridOnPage();
        return;
      case 'zoom_in':
        setZoom(stepZoom(effectiveZoom, 1));
        return;
      case 'zoom_out':
        setZoom(stepZoom(effectiveZoom, -1));
        return;
      case 'zoom_fit':
        setZoom('fit');
        return;
      case 'full_screen':
        toggleFullScreen();
        return;
      case 'toggle_snap':
        setSnapOn(current => !current);
        return;
      case 'hide_page_export':
        commit(setPageHidden(document, page.id, { hideFromExport: !page.hideFromExport }));
        return;
      case 'hide_page_publish':
        commit(setPageHidden(document, page.id, { hideFromPublish: !page.hideFromPublish }));
        return;
      case 'duplicate_page': {
        const next = duplicatePage(document, page.id);
        const created = next.pages.find(
          item => !document.pages.some(existing => existing.id === item.id)
        );
        commit(next);
        if (created) setPageId(created.id);
        return;
      }
      case 'add_page':
        setLayoutPickerMode('add');
        setAddPageOpen(true);
        return;
    }
  };

  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  const handleKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !page || phase !== 'ready') return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const typingInField = isEditableKeyboardTarget(event.target);
    // Cmd/Ctrl+Z undoes canvas/inspector commits even while focus is in a field —
    // those fields are controlled, so the browser's own undo cannot restore spaces.
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redoEdit();
      else undoEdit();
      return;
    }
    if (typingInField) return;
    if (target?.closest?.('[role="dialog"],[role="menu"],[role="listbox"]')) return;
    const inEditor =
      !target || target === globalThis.document.body || Boolean(rootRef.current?.contains(target));
    if (!inEditor) return;
    // One text box selected: Enter or any character starts typing over its words.
    // Never steal Space / letters while focus is in an inspector input.
    if (!event.metaKey && !event.ctrlKey && !event.altKey) {
      const only = selectedObjects.length === 1 ? selectedObjects[0] : null;
      const onCanvas =
        !target ||
        target === globalThis.document.body ||
        Boolean(target.closest?.('.report-editor-object, .report-editor-page'));
      if (only && onCanvas && canEditTextInPlace(only)) {
        if (event.key === 'Enter') {
          event.preventDefault();
          startEditing(only.id, null);
          return;
        }
        if (event.key.length === 1 && event.key.trim()) {
          event.preventDefault();
          startEditing(only.id, event.key);
          return;
        }
      }
    }
    const hit = shortcutFor(event);
    if (!hit) return;
    if (hit.kind === 'clear') {
      if (actionMenu) setActionMenu(null);
      else if (activeIds.length) setSelectedIds([]);
      else if (fullScreen) toggleFullScreen();
      return;
    }
    if (hit.kind === 'nudge') {
      if (!activeIds.length) return;
      event.preventDefault();
      const distance = nudgeDistance(hit.big);
      applyFrames(dragFrames(framesOf(activeIds), hit.dx * distance, hit.dy * distance).frames);
      return;
    }
    const action = LAYOUT_ACTIONS.find(item => item.id === hit.id);
    if (!action || !actionEnabled(action, actionContext)) return;
    event.preventDefault();
    runAction(hit.id);
  };
  useEffect(() => {
    keyHandlerRef.current = handleKey;
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!actionMenu) return;
    const close = () => setActionMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [actionMenu]);

  const sortPagesBy = async (by: 'alpha' | 'significance') => {
    if (by === 'alpha') {
      commit(sortPages(document, 'alpha'));
      setSaveNote('Pages sorted A to Z');
      return;
    }
    if (!datasetId) return;
    setSaveNote('Sorting pages by significance…');
    const books = new Map<string, unknown>();
    const tables = document.pages.flatMap(item =>
      item.objects
        .filter(obj => obj.kind === 'table' && !obj.hidden && obj.tableSpecId)
        .map(obj => ({ pageId: item.id, obj }))
    );
    await Promise.all(
      tables.map(async ({ pageId: owner, obj }) => {
        try {
          const book = await queryClient.fetchQuery({
            queryKey: projectQueryKeys.pageTable(datasetId, owner, String(obj.tableSpecId)),
            queryFn: async () => {
              const { resolveTablePayload } = await import('@/lib/tables-async');
              const body = await flowJson<Record<string, unknown>>(
                `/datasets/${datasetId}/tables/${obj.tableSpecId}`
              );
              return resolveTablePayload(body);
            },
            staleTime: 60_000,
          });
          books.set(obj.id, book);
        } catch {
          // A table that will not load leaves its page unscored.
        }
      })
    );
    const scores = pageSignificanceScores(document.pages, obj => books.get(obj.id));
    if (!Object.keys(scores).length) {
      setSaveNote('No page has a table to rank by significance');
      return;
    }
    commit(sortPages(document, 'significance', scores));
    setSaveNote('Pages sorted by significance');
  };

  const shownPages = useMemo(() => {
    const needle = pageSearch.trim().toLowerCase();
    return document.pages
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => {
        if (!needle) return true;
        return (
          item.title.toLowerCase().includes(needle) ||
          (item.section || '').toLowerCase().includes(needle)
        );
      });
  }, [document.pages, pageSearch]);

  const openActionMenu = (event: ReactMouseEvent<HTMLElement>, objectId?: string) => {
    event.preventDefault();
    event.stopPropagation();
    if (objectId && !activeIds.includes(objectId)) setSelectedIds([objectId]);
    if (!objectId && !event.shiftKey) setSelectedIds([]);
    setActionMenu({ x: event.clientX, y: event.clientY });
  };

  const dropPage = (targetId: string, after: boolean) => {
    const moving = dragPageId.current;
    dragPageId.current = null;
    setDropMark(null);
    if (!moving || moving === targetId) return;
    const index = document.pages.findIndex(item => item.id === targetId);
    const before = after ? (document.pages[index + 1]?.id ?? null) : targetId;
    if (before === moving) return;
    commit(movePage(document, moving, before));
  };

  if (phase === 'loading') {
    return (
      <div
        className="report-editor report-editor-loading"
        data-testid="report-editor-loading"
        aria-busy="true"
      >
        <div className="report-editor-loading-skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <Loader centered size="sm" message="Loading pages" />
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div
        className="report-editor report-editor-load-error"
        data-testid="report-editor-load-error"
      >
        <p className="report-editor-load-error-title">Couldn't load this report</p>
        <p className="flow-muted">
          The saved pages are still there. Retry without editing so nothing is overwritten.
        </p>
        <Button
          type="button"
          className="flow-btn primary"
          onClick={() => {
            setPhase('loading');
            void storedDocument.refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }

  const isEmpty = document.pages.length === 0;

  return (
    <div className="report-editor" ref={rootRef} data-fullscreen={fullScreen ? 'true' : undefined}>
      <div className="report-editor-toolbar" role="toolbar" aria-label="Report formatting">
        <Button type="button" className="report-editor-tool-label" onClick={addText}>
          Text
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip" disabled={!selected}>
              {activePreset} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {STYLE_PRESETS.map(preset => (
              <DropdownMenuItem key={preset.id} onSelect={() => patchStyle(preset.style)}>
                {preset.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              className="report-editor-chip quiet"
              aria-label="Font family"
              disabled={!selected}
            >
              {selected?.textStyle.fontFamily || 'Font'} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {[
              ...FONT_FAMILIES,
              ...document.theme.customFonts
                .map(font => font.family)
                .filter(family => !FONT_FAMILIES.includes(family)),
            ].map(font => (
              <DropdownMenuItem key={font} onSelect={() => patchStyle({ fontFamily: font })}>
                <span style={{ fontFamily: cssFontStack(font) }}>{font}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              className="report-editor-chip quiet"
              aria-label="Font size"
              disabled={!selected}
            >
              {selected ? `${selected.textStyle.fontSizePt} pt` : 'Size'} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {FONT_SIZES.map(size => (
              <DropdownMenuItem key={size} onSelect={() => patchStyle({ fontSizePt: size })}>
                {size} pt
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          className="report-editor-toggle"
          data-active={Boolean(selected?.textStyle.bold)}
          disabled={!selected}
          aria-pressed={Boolean(selected?.textStyle.bold)}
          onClick={() => patchStyle({ bold: !selected?.textStyle.bold })}
        >
          B
        </Button>
        <Button
          type="button"
          className="report-editor-toggle italic"
          data-active={Boolean(selected?.textStyle.italic)}
          disabled={!selected}
          aria-pressed={Boolean(selected?.textStyle.italic)}
          onClick={() => patchStyle({ italic: !selected?.textStyle.italic })}
        >
          I
        </Button>
        <Button
          type="button"
          className="report-editor-toggle underline"
          data-active={Boolean(selected?.textStyle.underline)}
          disabled={!selected}
          aria-pressed={Boolean(selected?.textStyle.underline)}
          onClick={() => patchStyle({ underline: !selected?.textStyle.underline })}
        >
          U
        </Button>
        <Button
          type="button"
          className="report-editor-toggle strike"
          data-active={Boolean(selected?.textStyle.strikethrough)}
          disabled={!selected}
          aria-pressed={Boolean(selected?.textStyle.strikethrough)}
          onClick={() => patchStyle({ strikethrough: !selected?.textStyle.strikethrough })}
        >
          S
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!selected}>
              • List
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {(
              [
                { value: 'none', label: 'None' },
                { value: 'bullet', label: 'Bullets' },
                { value: 'number', label: 'Numbering' },
              ] as { value: ListStyle; label: string }[]
            ).map(option => (
              <DropdownMenuItem
                key={option.value}
                onPointerDown={event => event.preventDefault()}
                onSelect={() => patchListOnLine({ listStyle: option.value })}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              onPointerDown={event => event.preventDefault()}
              onSelect={() => patchListOnLine({ listIndentDelta: 1 })}
            >
              Increase indent
            </DropdownMenuItem>
            <DropdownMenuItem
              onPointerDown={event => event.preventDefault()}
              onSelect={() => patchListOnLine({ listIndentDelta: -1 })}
            >
              Decrease indent
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!selected}>
              Colour ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {COLOURS.map(colour => (
              <DropdownMenuItem
                key={colour.value}
                onSelect={() => patchStyle({ color: colour.value })}
              >
                {colour.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              className="report-editor-chip quiet"
              aria-label="Align and spacing"
              disabled={!selected}
            >
              Align ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {ALIGN_OPTIONS.map(option => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => patchStyle({ align: option.value })}
              >
                {selected?.textStyle.align === option.value ? '✓ ' : ''}
                {option.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            {VERTICAL_ALIGN_OPTIONS.map(option => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => patchStyle({ verticalAlign: option.value })}
              >
                {selected?.textStyle.verticalAlign === option.value ? '✓ ' : ''}
                {option.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            {LINE_SPACINGS.map(value => (
              <DropdownMenuItem key={value} onSelect={() => patchStyle({ lineSpacing: value })}>
                {selected?.textStyle.lineSpacing === value ? '✓ ' : ''}
                Line spacing {value}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              className="report-editor-chip quiet"
              data-active={Boolean(selected && linkForTarget(selected, textRange))}
              aria-label="Hyperlink"
              disabled={!selected || selected.kind !== 'text'}
            >
              Link
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="report-image-popover">
            <p className="report-editor-live-note" data-testid="report-link-scope">
              {linkScopeNote}
            </p>
            <label className="report-editor-field">
              <span>Web address</span>
              <Input
                value={linkDraft}
                aria-label="Link web address"
                placeholder="https://"
                onChange={event => setLinkDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key !== 'Enter') return;
                  applyLink(linkDraft.trim() || null);
                  setLinkPageId('');
                }}
              />
            </label>
            <label className="report-editor-field">
              <span>Page in this report</span>
              <ChoiceSelect
                className="report-editor-select"
                aria-label="Link to page"
                value={linkPageId}
                onValueChange={nextId => {
                  setLinkPageId(nextId);
                  setLinkDraft('');
                  applyLink(nextId ? pageHref(nextId) : null);
                }}
                options={[
                  { value: '', label: 'None' },
                  ...document.pages.map((item, index) => ({
                    value: item.id,
                    label: `Page ${index + 1}${item.title ? ` · ${item.title}` : ''}`,
                  })),
                ]}
              />
            </label>
            <div className="report-editor-row" data-testid="report-link-nav">
              <Button
                type="button"
                className="flow-btn"
                onClick={() => {
                  setLinkDraft('');
                  setLinkPageId('');
                  applyLink(PAGE_NAV_HREFS.next);
                }}
              >
                Next page
              </Button>
              <Button
                type="button"
                className="flow-btn"
                onClick={() => {
                  setLinkDraft('');
                  setLinkPageId('');
                  applyLink(PAGE_NAV_HREFS.previous);
                }}
              >
                Previous page
              </Button>
              <Button
                type="button"
                className="flow-btn"
                onClick={() => {
                  setLinkDraft('');
                  setLinkPageId('');
                  applyLink(PAGE_NAV_HREFS.back);
                }}
              >
                Back
              </Button>
            </div>
            <div className="report-editor-row">
              <Button
                type="button"
                className="flow-btn primary"
                onClick={() => {
                  applyLink(linkDraft.trim() || null);
                  setLinkPageId('');
                }}
              >
                Apply link
              </Button>
              {selected && linkForTarget(selected, textRange) ? (
                <Button
                  type="button"
                  className="flow-btn"
                  onClick={() => {
                    setLinkDraft('');
                    setLinkPageId('');
                    applyLink(null);
                  }}
                >
                  Remove link
                </Button>
              ) : null}
            </div>
          </PopoverContent>
        </Popover>
        <Button
          type="button"
          className="report-editor-chip quiet"
          data-active={Boolean(paintSourceId)}
          disabled={!selected && !paintSourceId}
          onClick={() => {
            if (paintSourceId) {
              setPaintSourceId(null);
              return;
            }
            if (selected) setPaintSourceId(selected.id);
          }}
        >
          Format painter
        </Button>
        <span className="report-editor-toolbar-divider" aria-hidden="true" />
        <Button
          type="button"
          className="report-editor-chip live"
          data-live-value-insert="true"
          onClick={() => addLiveValue('cell')}
        >
          + Live value
        </Button>
        <span className="report-editor-toolbar-divider" aria-hidden="true" />
        <Button type="button" className="report-editor-tool-label" onClick={addTable}>
          Table
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip" disabled={!selectedTable}>
              {houseStyleLabel} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {HOUSE_STYLE_OPTIONS.map(option => (
              <DropdownMenuItem key={option.id} onSelect={() => applyHouseStyle(option.id)}>
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!selectedTable}>
              Rules ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {TABLE_RULE_CATALOG.map(entry => (
              <DropdownMenuItem key={entry.id} onSelect={() => addRuleFromCatalog(entry.id)}>
                {entry.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          className="report-editor-chip quiet"
          data-active={editCells}
          disabled={!selectedTable && !editCells}
          aria-pressed={editCells}
          onClick={() => setEditCells(current => !current)}
        >
          Edit cells
        </Button>
        <span className="report-editor-toolbar-divider" aria-hidden="true" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!page}>
              Insert ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {LAYOUT_ACTIONS.filter(action => action.group === 'Insert').map(action => (
              <DropdownMenuItem key={action.id} onSelect={() => runAction(action.id)}>
                {action.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover open={imageOpen} onOpenChange={setImageOpen}>
          <PopoverTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!page}>
              Image
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="report-image-popover">
            <label className="report-editor-field">
              <span>Image web address</span>
              <Input
                value={imageDraft}
                aria-label="Image web address"
                placeholder="https://"
                onChange={event => {
                  setImageDraft(event.target.value);
                  setImageError('');
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter') addImageFromAddress();
                }}
              />
            </label>
            {imageError ? <p className="report-editor-rule-skip">{imageError}</p> : null}
            <Button type="button" className="flow-btn primary" onClick={addImageFromAddress}>
              Insert image
            </Button>
            <label className="report-editor-field">
              <span>Or choose a picture from your computer</span>
              <Input
                type="file"
                accept={IMAGE_FILE_TYPES.join(',')}
                aria-label="Upload a picture"
                onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void addImageFromFile(file);
                }}
              />
            </label>
          </PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" className="report-editor-chip quiet" disabled={!activeIds.length}>
              Arrange ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {LAYOUT_ACTIONS.filter(action => action.group === 'Arrange').map(action => (
              <div key={action.id}>
                {action.id === 'align_left' || action.id === 'distribute_horizontal' ? (
                  <DropdownMenuSeparator />
                ) : null}
                <DropdownMenuItem
                  disabled={!actionEnabled(action, actionContext)}
                  onSelect={() => runAction(action.id)}
                >
                  {action.label}
                </DropdownMenuItem>
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          className="report-editor-chip quiet"
          data-active={snapOn}
          aria-pressed={snapOn}
          onClick={() => setSnapOn(current => !current)}
        >
          Snap to grid
        </Button>
        {saveNote ? <span className="report-editor-save">{saveNote}</span> : null}
      </div>

      <div className="report-editor-body">
        <aside className="report-editor-pages" aria-label="Pages">
          <div className="report-editor-pages-head">
            <span className="report-editor-pages-title">Slides</span>
            <span className="report-editor-pages-count">{document.pages.length}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  className="report-editor-chip quiet report-editor-sort"
                  disabled={document.pages.length < 2}
                >
                  Sort ▾
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void sortPagesBy('alpha')}>
                  Alphabetically
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void sortPagesBy('significance')}>
                  By significance
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Input
            value={pageSearch}
            aria-label="Search pages"
            placeholder="Search pages"
            onChange={event => setPageSearch(event.target.value)}
          />
          {pageSearch.trim() && shownPages.length === 0 ? (
            <p className="report-editor-pages-note">No page matches “{pageSearch.trim()}”.</p>
          ) : null}
          {pageTreeRows(
            shownPages.map(entry => entry.item),
            shownPages.map(entry => entry.index),
            // A search lists every match, so nothing it finds hides inside a closed section.
            pageSearch.trim() ? [] : collapsedSections
          ).map(row =>
            row.type === 'section' ? (
              <Button
                key={`section-${row.section}-${row.pageCount}`}
                type="button"
                className="report-editor-section"
                aria-expanded={!row.collapsed}
                aria-label={`${row.section}, ${row.pageCount} ${row.pageCount === 1 ? 'page' : 'pages'}`}
                onClick={() =>
                  setCollapsedSections(current => toggleSectionCollapsed(current, row.section))
                }
              >
                <span aria-hidden="true">{row.collapsed ? '▸' : '▾'}</span>
                <span>{row.section}</span>
                {row.collapsed ? (
                  <span className="report-editor-section-count">{row.pageCount}</span>
                ) : null}
              </Button>
            ) : (
              <Button
                key={`${row.page.id}-${row.index}`}
                type="button"
                className="report-editor-thumb"
                data-active={row.page.id === page?.id}
                data-hidden={row.page.hideFromExport || row.page.hideFromPublish}
                data-drop={
                  dropMark?.pageId === row.page.id
                    ? dropMark.after
                      ? 'after'
                      : 'before'
                    : undefined
                }
                draggable={!pageSearch.trim()}
                title={row.page.title || `Page ${row.index + 1}`}
                onDragStart={event => {
                  dragPageId.current = row.page.id;
                  event.dataTransfer?.setData('text/plain', row.page.id);
                  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={event => {
                  if (!dragPageId.current) return;
                  event.preventDefault();
                  const box = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > box.top + box.height / 2;
                  setDropMark(current =>
                    current?.pageId === row.page.id && current.after === after
                      ? current
                      : { pageId: row.page.id, after }
                  );
                }}
                onDrop={event => {
                  event.preventDefault();
                  const box = event.currentTarget.getBoundingClientRect();
                  dropPage(row.page.id, event.clientY > box.top + box.height / 2);
                }}
                onDragEnd={() => {
                  dragPageId.current = null;
                  setDropMark(null);
                }}
                onClick={() => {
                  setPageId(row.page.id);
                  setSelectedId(null);
                  setPaintSourceId(null);
                  setInspectorTab('page');
                }}
                onContextMenu={event => {
                  event.preventDefault();
                  setPageId(row.page.id);
                  setSelectedId(null);
                  setPageMenu({ pageId: row.page.id, x: event.clientX, y: event.clientY });
                }}
                aria-label={`Page ${row.index + 1}${
                  row.page.hideFromExport ? ', hidden from export' : ''
                }${row.page.hideFromPublish ? ', hidden from published version' : ''}${
                  row.page.title ? `: ${row.page.title}` : ''
                }`}
              >
                <span className="report-editor-thumb-num">{row.index + 1}</span>
                {row.page.title ? (
                  <span className="report-editor-thumb-title">{row.page.title}</span>
                ) : null}
              </Button>
            )
          )}
          {document.pages.some(item => item.hideFromExport) ? (
            <p className="report-editor-pages-note">
              Page {document.pages.findIndex(item => item.hideFromExport) + 1 || ''} hidden from
              export
            </p>
          ) : null}
          {document.pages.some(item => item.hideFromPublish) ? (
            <p className="report-editor-pages-note">
              Page {document.pages.findIndex(item => item.hideFromPublish) + 1 || ''} hidden from
              published version
            </p>
          ) : null}
          <Popover
            open={addPageOpen}
            onOpenChange={open => {
              setAddPageOpen(open);
              if (open) setLayoutPickerMode('add');
            }}
          >
            <PopoverTrigger asChild>
              <Button type="button" className="flow-btn report-editor-add-page">
                Add page
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" side="right" className="report-layout-popover">
              <ReportLayoutPicker
                title={layoutPickerMode === 'change' ? 'Change layout' : 'Add a page'}
                afterLabel={
                  page
                    ? layoutPickerMode === 'change'
                      ? page.title || 'This page'
                      : `After slide ${Math.max(1, document.pages.findIndex(item => item.id === page.id) + 1)}`
                    : undefined
                }
                selectedLayoutId={layoutPickerMode === 'change' ? page?.layoutId : null}
                templates={document.pageTemplates}
                onPickLayout={layout => {
                  if (layoutPickerMode === 'change' && page) {
                    commit(setPageLayout(document, page.id, layout.id));
                    setAddPageOpen(false);
                    setLayoutPickerMode('add');
                    return;
                  }
                  createPageWithLayout(layout.id);
                }}
                onPickTemplate={template => applySavedTemplate(template.id)}
              />
            </PopoverContent>
          </Popover>
        </aside>

        <div className="report-editor-stage-wrap">
          <div
            className="report-editor-stage"
            ref={stageRef}
            onClick={() => {
              if (Date.now() < suppressClickUntil.current) return;
              setSelectedId(null);
              if (paintSourceId) setPaintSourceId(null);
            }}
            onContextMenu={event => {
              if (event.target === event.currentTarget) openActionMenu(event);
            }}
            onPointerMove={event => {
              const box = event.currentTarget.getBoundingClientRect();
              if (!box.width || !box.height || !page) return;
              collab.sendCursor({
                pageId: page.id,
                objectId: selectedId || undefined,
                x: (event.clientX - box.left) / box.width,
                y: (event.clientY - box.top) / box.height,
              });
            }}
          >
            {collab.cursors
              .filter(cursor => !cursor.pageId || cursor.pageId === page?.id)
              .map(cursor => (
                <span
                  key={cursor.userId}
                  className="report-collab-cursor"
                  data-testid="report-collab-cursor"
                  style={{
                    position: 'absolute',
                    left: `${(cursor.x || 0) * 100}%`,
                    top: `${(cursor.y || 0) * 100}%`,
                    pointerEvents: 'none',
                    zIndex: 8,
                    fontSize: 11,
                    color: '#1d4ed8',
                  }}
                >
                  {cursor.userName}
                </span>
              ))}
            {isEmpty ? (
              <div className="report-editor-empty" data-testid="report-editor-empty">
                <p className="report-editor-empty-title">No pages yet</p>
                <p className="flow-muted">
                  Add a page to start the slide deck, or ask the agent to build one from your
                  tables.
                </p>
                <Button
                  type="button"
                  className="flow-btn primary"
                  onClick={event => {
                    event.stopPropagation();
                    setLayoutPickerMode('add');
                    setAddPageOpen(true);
                  }}
                >
                  Add page
                </Button>
              </div>
            ) : (
              <>
                {document.theme.customFonts.length ? (
                  <style>
                    {document.theme.customFonts
                      .map(
                        font =>
                          `@font-face{font-family:${JSON.stringify(font.family)};src:url(${JSON.stringify(font.dataUrl)});}`
                      )
                      .join('')}
                  </style>
                ) : null}
                <div
                  className="report-editor-page"
                  aria-label={page?.title || 'Page'}
                  ref={pageRef}
                  data-aspect={document.aspect}
                  data-snap={snapOn}
                  data-drop={dropOver && draggingTray ? 'true' : undefined}
                  onDragOver={event => {
                    const types = event.dataTransfer?.types || [];
                    const fromTray =
                      draggingTray ||
                      types.includes(SAVED_TABLE_DRAG_TYPE) ||
                      types.includes(PINNED_OUTPUT_DRAG_TYPE);
                    if (!fromTray) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                    if (!dropOver) setDropOver(true);
                  }}
                  onDragLeave={event => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setDropOver(false);
                    }
                  }}
                  onDrop={event => {
                    const specId = draggedSpecId(event);
                    const pin = draggedPinnedOutput(event);
                    setDropOver(false);
                    setDraggingTray(null);
                    if (!pageRef.current) return;
                    const rect = pageRef.current.getBoundingClientRect();
                    const point =
                      rect.width && rect.height
                        ? {
                            x: (event.clientX - rect.left) / rect.width,
                            y: (event.clientY - rect.top) / rect.height,
                          }
                        : undefined;
                    if (specId) {
                      event.preventDefault();
                      addSavedTable(specId, point);
                      return;
                    }
                    if (pin) {
                      event.preventDefault();
                      addPinnedOutput(pin, point);
                    }
                  }}
                  style={{
                    fontFamily: cssFontStack(document.theme.fontFamily),
                    color: document.theme.secondaryColour,
                    width: pageWidthPx ? `${pageWidthPx}px` : undefined,
                    maxWidth: pageWidthPx ? 'none' : undefined,
                  }}
                  onPointerDown={beginMarquee}
                  onContextMenu={event => {
                    if (event.target === event.currentTarget) openActionMenu(event);
                  }}
                >
                  {document.theme.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="report-editor-page-logo" src={document.theme.logoUrl} alt="" />
                  ) : null}
                  {(page?.objects || [])
                    .filter(obj => !obj.hidden)
                    .slice()
                    .sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id))
                    .map(obj => (
                      <CanvasObjectView
                        key={obj.id}
                        obj={obj}
                        selected={activeIds.includes(obj.id)}
                        paintArmed={Boolean(paintSourceId)}
                        datasetId={datasetId}
                        pageId={page?.id || ''}
                        pins={pins}
                        document={document}
                        pageObjects={page?.objects || []}
                        defaultLabels={document.defaultLabels}
                        outputLanguage={tableOutputLanguage(document, obj)}
                        themePalette={document.theme.chartPalette}
                        projectHighlight={projectHighlight}
                        frame={preview?.[obj.id]}
                        scale={effectiveZoom}
                        rowActions={obj.kind === 'table' ? rowActionsFor(obj) : undefined}
                        hideBase={
                          obj.kind === 'table' && pageHasBaseLineFor(page?.objects || [], obj.id)
                        }
                        onInspectCell={
                          obj.kind === 'table' && !editCells
                            ? info => inspectReportCell(info)
                            : undefined
                        }
                        editing={editing?.id === obj.id}
                        howToReadPage={isHowToReadReportPage(page)}
                        pageTitle={page?.title || ''}
                        savedTables={savedTablesForTips}
                        liveSources={liveSourcesForTips}
                        staleSpecIds={slideStaleSpecIds}
                        onUpdateOutdated={onUpdateOutdated}
                        onFollowPageLink={nextId => setPageId(nextId)}
                        onPickListLine={index => {
                          listLineIndexRef.current = index;
                          setListLineIndex(index);
                        }}
                        onDoubleClick={
                          canEditTextInPlace(obj) ? () => startEditing(obj.id, null) : undefined
                        }
                        onSelect={() => {
                          if (Date.now() - pointerHandledAt.current < 400) return;
                          selectObject(obj.id);
                        }}
                        onPointerDown={event => beginMove(event, obj)}
                        onContextMenu={event => openActionMenu(event, obj.id)}
                      />
                    ))}
                  {editing && editingObject ? (
                    <InlineTextEditor
                      key={editing.id}
                      obj={editingObject}
                      frame={preview?.[editingObject.id] || editingObject.frame}
                      scale={effectiveZoom}
                      seed={editing.seed}
                      onDone={finishEditing}
                      onCancel={() => {
                        setEditing(null);
                        setEditingDraft(null);
                        setRemoteEditText(null);
                        liveCaretRef.current = null;
                      }}
                      onRange={(start, end) => {
                        setTextRange({ id: editingObject.id, start, end });
                        const text = liveCaretRef.current?.text ?? objectPlainText(editingObject);
                        liveCaretRef.current = { text, start, end };
                        const line = lineIndexesInRange(text, start, end)[0] ?? 0;
                        listLineIndexRef.current = line;
                        setListLineIndex(line);
                      }}
                      remoteText={remoteEditText}
                      onDraft={text => {
                        collab.sendText(editingObject.id, objectPlainText(editingObject), text);
                        setEditingDraft(text);
                        setRemoteEditText(null);
                        liveCaretRef.current = {
                          text,
                          start: liveCaretRef.current?.start ?? text.length,
                          end: liveCaretRef.current?.end ?? text.length,
                        };
                        // Grow the frame as lines are typed so line 3 is never clipped
                        // under a short Headline box.
                        // Text stays in the editor until blur; only height updates here
                        // so Cmd+Z still undoes the finished edit as one step.
                        if (!page || !editingObject) return;
                        const needed = frameTallEnoughForParagraphs(
                          editingObject.frame,
                          text,
                          editingObject.textStyle,
                          {
                            paragraphs: text.split('\n').map((line, index) => ({
                              text: line,
                              listStyle: editingObject.paragraphs?.[index]?.listStyle || 'none',
                              listIndent: editingObject.paragraphs?.[index]?.listIndent || 0,
                            })),
                          }
                        );
                        if (needed.h > editingObject.frame.h + 0.001) {
                          commit(
                            resizeObject(documentRef.current, page.id, editingObject.id, {
                              height: needed.h,
                            }),
                            { recordHistory: false }
                          );
                        }
                      }}
                      onIndentDelta={delta => patchListOnLine({ listIndentDelta: delta })}
                    />
                  ) : null}
                  {selectedObjects.length === 1 && selectedObjects[0] ? (
                    <div
                      className="report-editor-handles"
                      data-testid="report-editor-handles"
                      style={{
                        left: `${(preview?.[selectedObjects[0].id] || selectedObjects[0].frame).x * 100}%`,
                        top: `${(preview?.[selectedObjects[0].id] || selectedObjects[0].frame).y * 100}%`,
                        width: `${(preview?.[selectedObjects[0].id] || selectedObjects[0].frame).w * 100}%`,
                        height: `${(preview?.[selectedObjects[0].id] || selectedObjects[0].frame).h * 100}%`,
                        zIndex: 10000,
                      }}
                    >
                      {RESIZE_HANDLES.map(handle => (
                        <span
                          key={handle}
                          className="report-editor-handle"
                          data-handle={handle}
                          onPointerDown={event => beginResize(event, handle)}
                        />
                      ))}
                    </div>
                  ) : null}
                  {floatingBar ? (
                    <div
                      className="report-editor-floating-bar"
                      role="toolbar"
                      aria-label="Selected objects"
                      data-testid="report-editor-floating-bar"
                      data-side={floatingBar.side}
                      style={{
                        left: `${floatingBar.left}px`,
                        top: `${floatingBar.top}px`,
                        width: `${FLOATING_BAR_SIZE.w}px`,
                        height: `${FLOATING_BAR_SIZE.h}px`,
                        zIndex: 10001,
                      }}
                      onPointerDown={event => event.stopPropagation()}
                      onClick={event => event.stopPropagation()}
                      onContextMenu={event => event.stopPropagation()}
                    >
                      {FLOATING_BAR_ACTIONS.map(id => {
                        const action = LAYOUT_ACTIONS.find(item => item.id === id);
                        if (!action) return null;
                        return (
                          <Button
                            key={id}
                            type="button"
                            className="report-editor-floating-btn"
                            data-danger={id === 'delete' ? 'true' : undefined}
                            onClick={() => runAction(id)}
                          >
                            {FLOATING_BAR_LABELS[id] || action.label}
                          </Button>
                        );
                      })}
                      <span className="report-editor-floating-divider" aria-hidden="true" />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            className="report-editor-floating-btn"
                            disabled={activeIds.length < 2}
                          >
                            Align ▾
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {LAYOUT_ACTIONS.filter(
                            action => action.group === 'Arrange' && action.needs !== undefined
                          )
                            .filter(
                              action =>
                                action.id.startsWith('align_') ||
                                action.id.startsWith('distribute_')
                            )
                            .map(action => (
                              <DropdownMenuItem
                                key={action.id}
                                disabled={!actionEnabled(action, actionContext)}
                                onSelect={() => runAction(action.id)}
                              >
                                {action.label}
                              </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <span className="report-editor-floating-divider" aria-hidden="true" />
                      <Button
                        type="button"
                        className="report-editor-floating-btn"
                        data-danger="true"
                        onClick={() => runAction('delete')}
                      >
                        Delete
                      </Button>
                    </div>
                  ) : null}
                  {dropOver && draggingTray ? (
                    <span className="report-editor-drop-note" data-testid="report-editor-drop-note">
                      Drop to add {draggingTray.label}
                    </span>
                  ) : null}
                  {guides.map(guide => (
                    <span
                      key={`${guide.axis}-${guide.position}`}
                      className="report-editor-guide"
                      data-axis={guide.axis}
                      style={
                        guide.axis === 'x'
                          ? { left: `${guide.position * 100}%` }
                          : { top: `${guide.position * 100}%` }
                      }
                    />
                  ))}
                  {marquee ? (
                    <span
                      className="report-editor-marquee"
                      style={{
                        left: `${marquee.x * 100}%`,
                        top: `${marquee.y * 100}%`,
                        width: `${marquee.w * 100}%`,
                        height: `${marquee.h * 100}%`,
                      }}
                    />
                  ) : null}
                </div>
              </>
            )}
          </div>
          {!isEmpty ? (
            <div className="report-editor-zoombar" role="group" aria-label="Zoom">
              <span className="report-editor-zoom-caption">
                Slide {Math.max(1, document.pages.findIndex(item => item.id === page?.id) + 1)} of{' '}
                {document.pages.length}
              </span>
              <Button
                type="button"
                className="report-editor-chip quiet"
                aria-label="Zoom out"
                onClick={() => runAction('zoom_out')}
              >
                −
              </Button>
              <span className="report-editor-zoom-value" aria-live="polite">
                {zoomLabel(zoom === 'fit' ? effectiveZoom : zoom)}
              </span>
              <Button
                type="button"
                className="report-editor-chip quiet"
                aria-label="Zoom in"
                onClick={() => runAction('zoom_in')}
              >
                +
              </Button>
              <Button
                type="button"
                className="report-editor-chip quiet"
                data-active={zoom === 'fit'}
                aria-pressed={zoom === 'fit'}
                onClick={() => setZoom('fit')}
              >
                Fit
              </Button>
              <Button
                type="button"
                className="report-editor-chip quiet"
                data-active={fullScreen}
                aria-pressed={fullScreen}
                onClick={toggleFullScreen}
              >
                {fullScreen ? 'Exit full screen' : 'Full screen'}
              </Button>
            </div>
          ) : null}
          {pageNeedsTidy && page ? (
            <div
              className="report-overlap-banner"
              role="status"
              data-testid="report-overlap-banner"
            >
              <p className="report-overlap-banner-label">Objects overlap.</p>
              <Button
                type="button"
                className="report-overlap-banner-action"
                data-testid="report-tidy-layout"
                onClick={() => commit(tidyDocumentPage(document, page.id))}
              >
                Tidy layout
              </Button>
            </div>
          ) : null}
        </div>

        <aside className="report-editor-inspector" aria-label="Object inspector">
          <Segmented
            className="report-inspector-tabs"
            aria-label="Inspector"
            value={inspectorTab}
            onValueChange={value => setInspectorTab(value)}
            options={[
              { value: 'page', label: 'Page' },
              { value: 'theme', label: 'Report theme' },
            ]}
          />
          {inspectorTab === 'theme' ? (
            <ReportThemePanel
              theme={document.theme}
              pageAspect={document.aspect}
              onPageAspectChange={aspect => commit(setDocumentPageSize(document, aspect))}
              onChange={theme => commit(setDocumentTheme(document, theme))}
              onSaveTeamTheme={() => {
                const named = {
                  ...document.theme,
                  name: document.theme.name.startsWith('Team theme')
                    ? document.theme.name
                    : `Team theme · ${document.theme.name}`,
                };
                commit(setDocumentTheme(document, named));
                setSaveNote('Team theme saved on this report');
              }}
            />
          ) : selectedChart ? (
            <>
              <h3>Chart</h3>
              <label className="report-editor-field">
                <span>Shows</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Source table"
                  value={selectedChart.tableSpecId || ''}
                  onValueChange={specId => {
                    if (!page) return;
                    commit(setChartSource(document, page.id, selectedChart.id, specId || null));
                  }}
                  options={[
                    {
                      value: '',
                      label: tableListPlaceholder,
                    },
                    ...(selectedChart.tableSpecId &&
                    !sourceOptions.some(option => option.value === selectedChart.tableSpecId)
                      ? [{ value: selectedChart.tableSpecId, label: 'Current table' }]
                      : []),
                    ...sourceOptions,
                  ]}
                />
              </label>
              <h3>Chart type</h3>
              <div className="report-editor-chart-type-grid" role="group" aria-label="Chart type">
                {SLIDES_CHART_TYPES.map(option => (
                  <Button
                    key={option.id || 'auto'}
                    type="button"
                    className="report-editor-style-chip"
                    data-active={(selectedChart.chartType || '') === option.id}
                    onClick={() => {
                      if (!page) return;
                      commit(setChartType(document, page.id, selectedChart.id, option.id || null));
                    }}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <h3>Colours</h3>
              <div
                className="report-editor-chart-palette-modes"
                role="group"
                aria-label="Colour palette"
              >
                {(
                  [
                    { id: 'theme', label: 'Report theme' },
                    { id: 'colourblind', label: 'Colourblind-safe' },
                    { id: 'custom', label: 'Custom' },
                  ] as const
                ).map(option => (
                  <Button
                    key={option.id}
                    type="button"
                    className="report-editor-pill"
                    data-active={chartPaletteMode === option.id}
                    onClick={() => {
                      if (!page) return;
                      if (option.id === 'theme') {
                        commit(setChartPalette(document, page.id, selectedChart.id, null));
                        return;
                      }
                      if (option.id === 'colourblind') {
                        commit(
                          setChartPalette(document, page.id, selectedChart.id, [
                            ...SLIDES_COLOURBLIND_PALETTE,
                          ])
                        );
                        return;
                      }
                      const existing =
                        selectedChart.chartPalette && selectedChart.chartPalette.length
                          ? selectedChart.chartPalette
                          : document.theme.chartPalette.slice(0, 4);
                      commit(setChartPalette(document, page.id, selectedChart.id, existing));
                    }}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              {chartPaletteMode !== 'theme' ? (
                <div className="report-editor-chart-swatches" role="group" aria-label="Swatches">
                  {(selectedChart.chartPalette || []).map((colour, index) => (
                    <label
                      key={`${colour}-${index}`}
                      className="report-editor-chart-swatch"
                      style={{ background: colour }}
                      title={colour}
                    >
                      <Input
                        type="color"
                        value={colour}
                        aria-label={`Series colour ${index + 1}`}
                        style={{ opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }}
                        onChange={event => {
                          if (!page) return;
                          const next = [...(selectedChart.chartPalette || [])];
                          next[index] = event.target.value;
                          commit(setChartPalette(document, page.id, selectedChart.id, next));
                        }}
                      />
                    </label>
                  ))}
                  {(selectedChart.chartPalette || []).length < 8 ? (
                    <Button
                      type="button"
                      className="report-editor-chart-swatch-add"
                      aria-label="Add colour"
                      onClick={() => {
                        if (!page) return;
                        const next = [
                          ...(selectedChart.chartPalette || []),
                          document.theme.primaryColour || '#1E6B58',
                        ];
                        commit(setChartPalette(document, page.id, selectedChart.id, next));
                      }}
                    >
                      +
                    </Button>
                  ) : null}
                </div>
              ) : (
                <p className="flow-muted">
                  Uses the report theme palette. Type and colours on this chart export to
                  PowerPoint.
                </p>
              )}
            </>
          ) : selectedTable ? (
            <>
              <h3>Table</h3>
              <label className="report-editor-field">
                <span>Shows</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Source table"
                  value={selectedTable.tableSpecId || ''}
                  onValueChange={specId => {
                    if (!page) return;
                    commit(setTableSource(document, page.id, selectedTable.id, specId || null));
                    setSelectedRowIds([]);
                  }}
                  options={[
                    {
                      value: '',
                      label: selectedRunId ? 'This analysis result' : tableListPlaceholder,
                    },
                    ...(selectedTable.tableSpecId &&
                    !sourceOptions.some(option => option.value === selectedTable.tableSpecId)
                      ? [{ value: selectedTable.tableSpecId, label: 'Current table' }]
                      : []),
                    ...sourceOptions,
                  ]}
                />
              </label>
              <h3>Table style</h3>
              <div className="report-editor-style-grid">
                {HOUSE_STYLE_OPTIONS.map(option => (
                  <Button
                    key={option.id}
                    type="button"
                    className="report-editor-style-chip"
                    data-active={selectedTable.tableStyle.preset === option.id}
                    onClick={() => applyHouseStyle(option.id)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <h3>Language</h3>
              <label className="report-editor-field">
                <span>Built-in labels</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Table language"
                  value={selectedTable.outputLanguage || ''}
                  onValueChange={code => {
                    if (!page) return;
                    commit(setTableOutputLanguage(document, page.id, selectedTable.id, code));
                  }}
                  options={[
                    { value: '', label: 'Same as report' },
                    ...OUTPUT_LANGUAGES.map(item => ({ value: item.code, label: item.label })),
                  ]}
                />
              </label>
              <h3>Notes</h3>
              <label className="report-editor-field">
                <span>Custom note</span>
                <Textarea
                  className="report-editor-textarea"
                  aria-label="Custom table note"
                  rows={3}
                  value={selectedTable.tableNote || ''}
                  placeholder="Shown under the table footer"
                  onChange={event => {
                    if (!page) return;
                    commit(setTableNote(document, page.id, selectedTable.id, event.target.value));
                  }}
                />
              </label>
              <p className="flow-muted report-editor-note-hint">
                Question wording, smallest column base, and small-base footnotes appear
                automatically.
              </p>
              <h3>Rules</h3>
              <div className="report-editor-rules">
                {selectedTable.tableRules.length === 0 ? (
                  <p className="flow-muted">No rules yet. Add one to re-apply on every refresh.</p>
                ) : (
                  selectedTable.tableRules.map(rule => {
                    const skipReason = tableRuleSkipReason(selectedBook, rule);
                    return (
                      <div
                        key={rule.id}
                        className="report-editor-rule-block"
                        data-enabled={rule.enabled}
                        data-skipped={Boolean(skipReason)}
                      >
                        <div className="report-editor-rule-row">
                          <Button
                            type="button"
                            className="report-editor-rule-label"
                            onClick={() => toggleRule(rule.id)}
                            title={rule.enabled ? 'Turn rule off' : 'Turn rule on'}
                          >
                            {tableRuleLabel(rule, columnLabels)}
                          </Button>
                          <Button
                            type="button"
                            className="report-editor-rule-remove"
                            onClick={() => removeRule(rule.id)}
                            aria-label={`Remove ${tableRuleLabel(rule, columnLabels)}`}
                          >
                            Remove
                          </Button>
                        </div>
                        {skipReason ? (
                          <p className="report-editor-rule-skip flow-muted">{skipReason}</p>
                        ) : null}
                      </div>
                    );
                  })
                )}
                {addingRule ? (
                  <div className="report-editor-rule-catalog" role="listbox" aria-label="Add rule">
                    {TABLE_RULE_CATALOG.map(entry => (
                      <Button
                        key={entry.id}
                        type="button"
                        role="option"
                        className="report-editor-rule-option"
                        onClick={() => addRuleFromCatalog(entry.id)}
                      >
                        {entry.label}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <Button
                    type="button"
                    className="report-editor-add-rule"
                    onClick={() => setAddingRule(true)}
                  >
                    + Add rule
                  </Button>
                )}
              </div>
              {editCells ? (
                <>
                  <div className="report-editor-divider" />
                  <h3>Edit cells</h3>
                  <p className="flow-muted">
                    Rename, hide, reorder or merge rows. Changes stay on the table and re-apply when
                    the data updates.
                  </p>
                  <label className="report-editor-field">
                    <span>Row label</span>
                    <Input
                      value={rowDraft}
                      placeholder={selectedRowIds.length === 1 ? 'New label' : 'Category to edit'}
                      onChange={event => setRowDraft(event.target.value)}
                      onKeyDown={event => {
                        if (event.key !== 'Enter' || !page || !selectedTable) return;
                        const rowId =
                          selectedRowIds.length === 1 ? selectedRowIds[0]! : ensureRowId(rowDraft);
                        if (!rowId) return;
                        commit(
                          renameTableRow(
                            document,
                            page.id,
                            selectedTable.id,
                            rowId,
                            rowDraft.trim()
                          )
                        );
                        setRowDraft('');
                        setSelectedRowIds(current =>
                          current.includes(rowId) ? current : [...current, rowId]
                        );
                      }}
                    />
                  </label>
                  <div className="report-editor-row">
                    <Button
                      type="button"
                      className="report-editor-pill"
                      disabled={!rowDraft.trim() || !page || !selectedTable}
                      onClick={() => {
                        if (!page || !selectedTable) return;
                        const rowId =
                          selectedRowIds.length === 1 ? selectedRowIds[0]! : ensureRowId(rowDraft);
                        if (!rowId) return;
                        commit(
                          renameTableRow(
                            document,
                            page.id,
                            selectedTable.id,
                            rowId,
                            rowDraft.trim()
                          )
                        );
                        setSelectedRowIds(current =>
                          current.includes(rowId) ? current : [...current, rowId]
                        );
                        setRowDraft('');
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      type="button"
                      className="report-editor-pill"
                      disabled={selectedRowIds.length === 0 || !page || !selectedTable}
                      onClick={() => {
                        if (!page || !selectedTable || !selectedRowIds[0]) return;
                        commit(
                          hideTableRow(document, page.id, selectedTable.id, selectedRowIds[0], true)
                        );
                      }}
                    >
                      Hide
                    </Button>
                    <Button
                      type="button"
                      className="report-editor-pill"
                      disabled={selectedRowIds.length < 2 || !page || !selectedTable}
                      onClick={() => {
                        if (!page || !selectedTable) return;
                        commit(
                          mergeTableRowsIntoNet(
                            document,
                            page.id,
                            selectedTable.id,
                            selectedRowIds,
                            'NET'
                          )
                        );
                        setSelectedRowIds([]);
                      }}
                    >
                      Merge into NET
                    </Button>
                  </div>
                  <div className="report-editor-row">
                    <Button
                      type="button"
                      className="report-editor-pill"
                      disabled={editableRowIds.length < 2 || !page || !selectedTable}
                      onClick={() => {
                        if (!page || !selectedTable || editableRowIds.length < 2) return;
                        const next = [...editableRowIds];
                        const focus = selectedRowIds[0] || next[0];
                        const index = next.indexOf(focus);
                        if (index <= 0) return;
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        commit(reorderTableRows(document, page.id, selectedTable.id, next));
                      }}
                    >
                      Move up
                    </Button>
                    <Button
                      type="button"
                      className="report-editor-pill"
                      disabled={editableRowIds.length < 2 || !page || !selectedTable}
                      onClick={() => {
                        if (!page || !selectedTable || editableRowIds.length < 2) return;
                        const next = [...editableRowIds];
                        const focus = selectedRowIds[0] || next[0];
                        const index = next.indexOf(focus);
                        if (index < 0 || index >= next.length - 1) return;
                        [next[index], next[index + 1]] = [next[index + 1], next[index]];
                        commit(reorderTableRows(document, page.id, selectedTable.id, next));
                      }}
                    >
                      Move down
                    </Button>
                  </div>
                  {editableRowIds.length ? (
                    <ul className="report-editor-row-list">
                      {editableRowIds.map(rowId => {
                        const hidden = selectedTable.tableEdits.hiddenRowIds.includes(rowId);
                        const active = selectedRowIds.includes(rowId);
                        return (
                          <li key={rowId}>
                            <Button
                              type="button"
                              className="report-editor-row-item"
                              data-active={active}
                              data-hidden={hidden}
                              onClick={() =>
                                setSelectedRowIds(current =>
                                  current.includes(rowId)
                                    ? current.filter(id => id !== rowId)
                                    : [...current, rowId]
                                )
                              }
                            >
                              {rowDisplayLabel(rowId)}
                              {hidden ? ' (hidden)' : ''}
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="flow-muted">
                      Type a row label and press Rename to start editing.
                    </p>
                  )}
                </>
              ) : null}
            </>
          ) : selectedLive?.kind === 'commentary' && selected?.kind === 'text' ? (
            <>
              <h3>Commentary</h3>
              <label className="report-editor-field">
                <span>Written from</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Commentary table"
                  noun="table"
                  searchable
                  value={liveValueFromSelectValue(selectedLive, reportTables)}
                  onValueChange={nextId => {
                    if (!page) return;
                    if (!nextId) {
                      commit(
                        bindCommentary(document, page.id, selected.id, {
                          sourceObjectId: null,
                          tableSpecId: null,
                        })
                      );
                      return;
                    }
                    const resolved = resolveFromTable(nextId);
                    commit(
                      bindCommentary(document, page.id, selected.id, {
                        sourceObjectId: resolved.table?.id || null,
                        tableSpecId: resolved.tableSpecId || resolved.table?.tableSpecId || null,
                        auto: selectedLive.auto,
                        source:
                          cachedBook(resolved.table) ||
                          liveSourcesForTips[
                            String(resolved.tableSpecId || resolved.table?.tableSpecId || '')
                          ],
                      })
                    );
                  }}
                  options={[
                    { value: '', label: 'Not linked to a table' },
                    ...fromTableOptions.map(option => ({
                      value: option.value,
                      label: option.label,
                    })),
                  ]}
                />
              </label>
              {selectedLive.stale ? (
                <p
                  className="report-editor-live-flag"
                  role="status"
                  data-reason={selectedLive.reason}
                >
                  {liveValueReasonText(selectedLive)}
                  {selectedLive.reason === 'numbers_changed'
                    ? ' Rewrite it from the current numbers, or keep your wording.'
                    : ' Re-link it to a table on this page, or keep your wording.'}
                </p>
              ) : (
                <p className="report-editor-live-note">
                  This commentary matches the table. If the table&apos;s numbers change, it is
                  flagged here.
                </p>
              )}
              {selectedLive.stale && selectedLive.reason === 'numbers_changed' ? (
                <Button
                  type="button"
                  className="flow-btn primary"
                  disabled={rewriting || Boolean(reportFilterParam)}
                  onClick={() =>
                    page && void rewriteCommentary([{ page_id: page.id, object_id: selected.id }])
                  }
                >
                  {rewriting ? 'Rewriting' : 'Rewrite from current numbers'}
                </Button>
              ) : null}
              {reportFilterParam && selectedLive.stale ? (
                <p className="report-editor-live-note">
                  Clear the report filter to rewrite. The numbers shown are for the kept
                  respondents.
                </p>
              ) : null}
              <label className="report-editor-check">
                <Checkbox
                  checked={selectedLive.auto}
                  onCheckedChange={checked => {
                    if (!page) return;
                    commit(
                      bindCommentary(document, page.id, selected.id, {
                        sourceObjectId: selectedLive.sourceObjectId,
                        tableSpecId: selectedLive.tableSpecId,
                        auto: checked === true,
                      })
                    );
                  }}
                />
                <span>Rewrite by itself when the table changes</span>
              </label>
              {rewriteNote ? <p className="report-editor-live-note">{rewriteNote}</p> : null}
              <Button
                type="button"
                className="flow-btn linkish"
                onClick={() =>
                  page &&
                  commit(
                    bindCommentary(document, page.id, selected.id, {
                      sourceObjectId: null,
                      tableSpecId: null,
                    })
                  )
                }
              >
                Unlink from table
              </Button>
            </>
          ) : selectedLive && selected?.kind === 'text' ? (
            <>
              <h3>Live value</h3>
              <label className="report-editor-field">
                <span>Shows</span>
                {selectedLive.kind === 'cell' ? (
                  <div className="report-editor-live-pair">
                    <Input
                      value={selectedLive.rowKey || ''}
                      aria-label="Row label"
                      data-inspector-text="true"
                      placeholder="Category"
                      onChange={event => {
                        if (!page) return;
                        const table =
                          reportTables.find(entry => entry.table.id === selectedLive.sourceObjectId)
                            ?.table ||
                          pageTables.find(obj => obj.id === selectedLive.sourceObjectId) ||
                          preferredTable();
                        commit(
                          setObjectLiveBinding(
                            document,
                            page.id,
                            selected.id,
                            { ...selectedLive, rowKey: event.target.value },
                            { source: cachedBook(table) }
                          )
                        );
                      }}
                    />
                    <Input
                      value={selectedLive.colKey || ''}
                      aria-label="Column label"
                      data-inspector-text="true"
                      placeholder="Total"
                      onChange={event => {
                        if (!page) return;
                        const table =
                          reportTables.find(entry => entry.table.id === selectedLive.sourceObjectId)
                            ?.table ||
                          pageTables.find(obj => obj.id === selectedLive.sourceObjectId) ||
                          preferredTable();
                        commit(
                          setObjectLiveBinding(
                            document,
                            page.id,
                            selected.id,
                            { ...selectedLive, colKey: event.target.value },
                            { source: cachedBook(table) }
                          )
                        );
                      }}
                    />
                  </div>
                ) : (
                  <div className="report-editor-readonly">{liveValueShowsLabel(selectedLive)}</div>
                )}
              </label>
              <label className="report-editor-field">
                <span>From</span>
                {selectedLive.kind === 'page_number' ? (
                  <div className="report-editor-readonly">
                    {liveValueFromLabel(selectedLive, pageTables, {
                      pageTitle: page?.title,
                      document,
                      savedTables: savedTablesForTips,
                    })}
                  </div>
                ) : (
                  <ChoiceSelect
                    className="report-editor-select"
                    aria-label="Source table"
                    noun="table"
                    searchable
                    value={liveValueFromSelectValue(selectedLive, reportTables)}
                    onValueChange={nextId => {
                      rebindLiveValue(selectedLive.kind, nextId || null);
                    }}
                    options={[
                      {
                        value: '',
                        label: fromTableOptions.length
                          ? 'Choose a table'
                          : 'No table in this report',
                      },
                      ...fromTableOptions.map(option => ({
                        value: option.value,
                        label: option.label,
                      })),
                    ]}
                  />
                )}
              </label>
              <div className="report-editor-row" role="group" aria-label="Live value type">
                {(
                  [
                    { value: 'cell', label: 'Cell value' },
                    { value: 'sample_size', label: 'Base' },
                    { value: 'page_number', label: 'Page no.' },
                  ] as { value: TextBindingKind; label: string }[]
                ).map(option => (
                  <Button
                    key={option.value}
                    type="button"
                    className="report-editor-pill"
                    data-active={selectedLive.kind === option.value}
                    onClick={() => rebindLiveValue(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <p className="report-editor-live-note">
                {selectedLive.stale
                  ? `${liveValueReasonText(selectedLive)} Re-link From above, or the value stays amber.`
                  : 'Updates when the data or wave changes. If the source table is removed, the value turns amber and says why.'}
              </p>
              {(() => {
                const fromLabel = liveValueFromLabel(selectedLive, pageTables, {
                  pageTitle: page?.title,
                  document,
                  savedTables: savedTablesForTips,
                });
                const meta = stampLiveValueBindingMeta({
                  tableLabel: fromLabel,
                  binding: selectedLive,
                  filter: reportFilter,
                  segmentLabel: reportSegmentLabel,
                  now: reportFilterAppliedAt ? new Date(reportFilterAppliedAt) : undefined,
                });
                return (
                  <div className="report-editor-live-binding" data-testid="live-value-binding">
                    <h3>Binding</h3>
                    <label className="report-editor-field">
                      <span>Table</span>
                      <div className="report-editor-readonly">{meta.tableLabel}</div>
                    </label>
                    <label className="report-editor-field">
                      <span>Cell</span>
                      <div className="report-editor-readonly">{meta.cellLabel || '—'}</div>
                    </label>
                    <label className="report-editor-field">
                      <span>Filter</span>
                      <div className="report-editor-readonly">
                        {liveValueFilterLabel(reportFilter)}
                      </div>
                    </label>
                    <label className="report-editor-field">
                      <span>Segment</span>
                      <div className="report-editor-readonly">
                        {liveValueSegmentLabel(reportSegmentLabel)}
                      </div>
                    </label>
                    <label className="report-editor-field">
                      <span>Last computed</span>
                      <div className="report-editor-readonly">
                        {reportFilterAppliedAt
                          ? liveValueComputedWhenLabel(reportFilterAppliedAt)
                          : 'Unfiltered'}
                      </div>
                    </label>
                  </div>
                );
              })()}
              <div className="report-editor-divider" />
              <label className="report-editor-field">
                <span>Content</span>
                <Input value={objectPlainText(selected)} readOnly aria-readonly="true" />
              </label>
            </>
          ) : selected?.kind === 'text' ? (
            <>
              <h3>Text</h3>
              <label className="report-editor-field">
                <span>Content</span>
                <Textarea
                  aria-label="Content"
                  data-inspector-text="true"
                  className="report-editor-content-field min-h-[4.5rem]"
                  value={objectPlainText(selected)}
                  onChange={event => {
                    if (!page) return;
                    commit(
                      setObjectText(documentRef.current, page.id, selected.id, {
                        text: event.target.value,
                      })
                    );
                  }}
                  onSelect={event => {
                    const field = event.currentTarget;
                    liveCaretRef.current = {
                      text: field.value,
                      start: field.selectionStart ?? field.value.length,
                      end: field.selectionEnd ?? field.value.length,
                    };
                    setTextRange({
                      id: selected.id,
                      start: field.selectionStart ?? 0,
                      end: field.selectionEnd ?? 0,
                    });
                    const line =
                      lineIndexesInRange(
                        field.value,
                        field.selectionStart ?? 0,
                        field.selectionEnd ?? 0
                      )[0] ?? 0;
                    listLineIndexRef.current = line;
                    setListLineIndex(line);
                  }}
                  onKeyUp={event => {
                    const field = event.currentTarget;
                    liveCaretRef.current = {
                      text: field.value,
                      start: field.selectionStart ?? field.value.length,
                      end: field.selectionEnd ?? field.value.length,
                    };
                    const line =
                      lineIndexesInRange(
                        field.value,
                        field.selectionStart ?? field.value.length,
                        field.selectionEnd ?? field.value.length
                      )[0] ?? 0;
                    listLineIndexRef.current = line;
                    setListLineIndex(line);
                  }}
                  onKeyDown={event => {
                    if (event.key !== 'Tab') return;
                    event.preventDefault();
                    const field = event.currentTarget;
                    liveCaretRef.current = {
                      text: field.value,
                      start: field.selectionStart ?? 0,
                      end: field.selectionEnd ?? 0,
                    };
                    setTextRange({
                      id: selected.id,
                      start: field.selectionStart ?? 0,
                      end: field.selectionEnd ?? 0,
                    });
                    patchListOnLine({ listIndentDelta: event.shiftKey ? -1 : 1 });
                  }}
                />
              </label>
              <div className="report-editor-list-panel" data-testid="report-list-panel">
                <h3>List · this line</h3>
                <div className="report-editor-row" role="group" aria-label="List type">
                  {(
                    [
                      { value: 'bullet', label: '• Bullets' },
                      { value: 'number', label: '1. Numbers' },
                      { value: 'none', label: 'None' },
                    ] as { value: ListStyle; label: string }[]
                  ).map(option => {
                    const caretLine = Math.max(0, listLineIndex);
                    const lineStyle =
                      (selected.paragraphs || [])[caretLine]?.listStyle ||
                      selected.textStyle.listStyle;
                    return (
                      <Button
                        key={option.value}
                        type="button"
                        className="report-editor-pill"
                        data-active={lineStyle === option.value}
                        onMouseDown={event => event.preventDefault()}
                        onClick={() => patchListOnLine({ listStyle: option.value })}
                      >
                        {option.label}
                      </Button>
                    );
                  })}
                </div>
                <div
                  className="report-editor-row report-editor-list-level"
                  role="group"
                  aria-label="List line"
                >
                  <Button
                    type="button"
                    className="report-editor-pill"
                    aria-label="Previous line"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => selectListLine(listLineIndexRef.current - 1)}
                  >
                    ←
                  </Button>
                  <span className="report-editor-list-level-label">
                    {(() => {
                      const count = Math.max(
                        1,
                        (selected.paragraphs && selected.paragraphs.length) ||
                          objectPlainText(selected).split('\n').length ||
                          1
                      );
                      const line = Math.max(0, Math.min(count - 1, listLineIndex));
                      return `${line + 1} of ${count}`;
                    })()}
                  </span>
                  <Button
                    type="button"
                    className="report-editor-pill"
                    aria-label="Next line"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => selectListLine(listLineIndexRef.current + 1)}
                  >
                    →
                  </Button>
                </div>
                <div
                  className="report-editor-row report-editor-list-level"
                  role="group"
                  aria-label="List level"
                >
                  <Button
                    type="button"
                    className="report-editor-pill"
                    aria-label="Decrease indent"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => patchListOnLine({ listIndentDelta: -1 })}
                  >
                    ←
                  </Button>
                  <span className="report-editor-list-indent-label">
                    {(() => {
                      const line = Math.max(0, listLineIndex);
                      const level =
                        ((selected.paragraphs || [])[line]?.listIndent ??
                          selected.textStyle.listIndent) + 1;
                      return `Level ${level}`;
                    })()}
                  </span>
                  <Button
                    type="button"
                    className="report-editor-pill"
                    aria-label="Increase indent"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => patchListOnLine({ listIndentDelta: 1 })}
                  >
                    →
                  </Button>
                </div>
                <p className="report-editor-list-hint">
                  ← → choose the line Bullets changes. Tab / Shift+Tab change the level of that
                  line. The box grows to fit its text.
                </p>
              </div>
              <h3>Align and spacing · whole box</h3>
              <div className="report-editor-row">
                {(
                  [
                    { value: 'left', label: 'Left' },
                    { value: 'center', label: 'Centre' },
                    { value: 'right', label: 'Right' },
                  ] as { value: TextAlign; label: string }[]
                ).map(option => (
                  <Button
                    key={option.value}
                    type="button"
                    className="report-editor-pill"
                    data-active={selected.textStyle.align === option.value}
                    onClick={() => patchStyle({ align: option.value })}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <div className="report-editor-row">
                {(
                  [
                    { value: 'top', label: 'Top' },
                    { value: 'middle', label: 'Middle' },
                    { value: 'bottom', label: 'Bottom' },
                  ] as { value: VerticalAlign; label: string }[]
                ).map(option => (
                  <Button
                    key={option.value}
                    type="button"
                    className="report-editor-pill"
                    data-active={selected.textStyle.verticalAlign === option.value}
                    onClick={() => patchStyle({ verticalAlign: option.value })}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <label className="report-editor-field">
                <span>Line spacing</span>
                <Input
                  type="number"
                  min={1}
                  step={0.05}
                  value={selected.textStyle.lineSpacing}
                  onChange={event => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value) || value <= 0) return;
                    patchStyle({ lineSpacing: value });
                  }}
                />
              </label>
              {fromTableOptions.length ? (
                <>
                  <h3>Commentary</h3>
                  <label className="report-editor-field">
                    <span>Written from</span>
                    <ChoiceSelect
                      className="report-editor-select"
                      aria-label="Commentary table"
                      noun="table"
                      searchable
                      value={liveValueFromSelectValue(selectedLive, reportTables)}
                      onValueChange={nextId => {
                        if (!page) return;
                        if (!nextId) {
                          commit(
                            bindCommentary(document, page.id, selected.id, {
                              sourceObjectId: null,
                              tableSpecId: null,
                            })
                          );
                          return;
                        }
                        const resolved = resolveFromTable(nextId);
                        // Saved tables not yet placed use spec:… — still link (chart + commentary).
                        if (!resolved.table && !resolved.tableSpecId) return;
                        commit(
                          bindCommentary(document, page.id, selected.id, {
                            sourceObjectId: resolved.table?.id || null,
                            tableSpecId: resolved.tableSpecId,
                            source: cachedBook(resolved.table),
                          })
                        );
                      }}
                      options={[
                        { value: '', label: 'Not linked to a table' },
                        ...fromTableOptions.map(option => ({
                          value: option.value,
                          label: option.label,
                        })),
                      ]}
                    />
                  </label>
                  <p className="report-editor-live-note">
                    Link this text to its table and it is flagged when the table&apos;s numbers
                    change.
                  </p>
                </>
              ) : null}
              <h3>Hyperlink</h3>
              <p className="report-editor-live-note">{linkScopeNote}</p>
              <label className="report-editor-field">
                <span>Web address</span>
                <Input
                  value={linkDraft}
                  placeholder="https://"
                  onChange={event => setLinkDraft(event.target.value)}
                  onBlur={() => {
                    const value = linkDraft.trim();
                    applyLink(value || null);
                    setLinkPageId('');
                  }}
                />
              </label>
              <label className="report-editor-field">
                <span>Page in this report</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Page in this report"
                  value={linkPageId}
                  onValueChange={nextId => {
                    setLinkPageId(nextId);
                    setLinkDraft('');
                    applyLink(nextId ? pageHref(nextId) : null);
                  }}
                  options={[
                    { value: '', label: 'None' },
                    ...document.pages.map((item, index) => ({
                      value: item.id,
                      label: `Page ${index + 1}${item.title ? ` · ${item.title}` : ''}`,
                    })),
                  ]}
                />
              </label>
              {linkForTarget(selected, textRange) ? (
                <Button
                  type="button"
                  className="flow-btn"
                  onClick={() => {
                    setLinkDraft('');
                    setLinkPageId('');
                    applyLink(null);
                  }}
                >
                  Remove link
                </Button>
              ) : null}
            </>
          ) : selected && (selected.kind === 'shape' || selected.kind === 'image') ? (
            <>
              <h3>{kindLabel(selected.kind)}</h3>
              {selected.kind === 'shape' ? (
                <label className="report-editor-field">
                  <span>Text</span>
                  <Input
                    value={selected.text}
                    placeholder="Add words inside the shape"
                    onChange={event => {
                      if (!page) return;
                      commit(
                        setObjectText(document, page.id, selected.id, { text: event.target.value })
                      );
                    }}
                  />
                </label>
              ) : (
                <label className="report-editor-field">
                  <span>
                    {String(selected.imageUrl || '').startsWith('data:') ? 'Source' : 'Web address'}
                  </span>
                  <Input
                    value={
                      String(selected.imageUrl || '').startsWith('data:')
                        ? 'Uploaded picture'
                        : selected.imageUrl || ''
                    }
                    readOnly
                    aria-readonly="true"
                  />
                </label>
              )}
            </>
          ) : selectedObjects.length > 1 ? null : (
            <>
              <h3>Page</h3>
              <p className="flow-muted">Select a text box or table, or add one from the toolbar.</p>
              <div className="report-editor-row">
                <Button type="button" className="flow-btn" onClick={addText}>
                  Add text box
                </Button>
                <Button type="button" className="flow-btn" onClick={addTable}>
                  Add table
                </Button>
                <Button type="button" className="flow-btn" onClick={() => addChart('pyramid')}>
                  Add chart
                </Button>
              </div>
              <div className="report-editor-field">
                <span>Page size</span>
                <div className="report-editor-page-size" role="group" aria-label="Page size">
                  {PAGE_SIZE_OPTIONS.map(option => (
                    <Button
                      key={option.id}
                      type="button"
                      className="report-editor-style-chip"
                      data-active={document.aspect === option.id}
                      aria-pressed={document.aspect === option.id}
                      onClick={() => commit(setDocumentPageSize(document, option.id))}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
              {page ? (
                <p className="flow-muted">
                  Layout: {getPageLayout(page.layoutId)?.label || 'Blank'} · Hidden from export:{' '}
                  {page.hideFromExport ? 'on' : 'off'} · Hidden from published version:{' '}
                  {page.hideFromPublish ? 'on' : 'off'}
                </p>
              ) : null}
              {hiddenObjects.length ? (
                <>
                  <h3>Hidden on this page</h3>
                  <div className="report-editor-row">
                    {hiddenObjects.map(obj => (
                      <Button
                        key={obj.id}
                        type="button"
                        className="report-editor-pill"
                        aria-label={`Show ${kindLabel(obj.kind).toLowerCase()}`}
                        onClick={() => {
                          if (!page) return;
                          commit(setObjectHidden(document, page.id, obj.id, false));
                          setSelectedId(obj.id);
                        }}
                      >
                        Show {kindLabel(obj.kind).toLowerCase()}
                      </Button>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          )}

          {inspectorTab === 'page' && selectedObjects.length ? (
            <ArrangePanel
              objects={selectedObjects}
              clipboardCount={clipboard.length}
              onAction={runAction}
              onFrame={frame => {
                const only = selectedObjects[0];
                if (!page || !only || selectedObjects.length !== 1) return;
                const box = {
                  x: Math.min(frame.x, 1 - Math.max(frame.w, 0.03)),
                  y: Math.min(frame.y, 1 - Math.max(frame.h, 0.03)),
                  w: Math.max(frame.w, 0.03),
                  h: Math.max(frame.h, 0.03),
                };
                commit(moveObject(document, page.id, only.id, box));
              }}
            />
          ) : null}

          {inspectorTab === 'page' ? (
            <>
              <div className="report-editor-divider" />
              <h3>Saved tables</h3>
              <p className="flow-muted">Drag one onto the slide, or press Add.</p>
              {tableList.isPending || (tableList.isFetching && !tableList.data) ? (
                <Loader size="sm" message="Loading saved tables" />
              ) : tableList.isError ? (
                <p className="flow-muted">
                  Could not load saved tables.{' '}
                  <Button
                    type="button"
                    className="flow-btn"
                    onClick={() => void tableList.refetch()}
                  >
                    Retry
                  </Button>
                </p>
              ) : sourceOptions.length ? (
                <>
                  <Input
                    value={tableQuery}
                    aria-label="Find a table"
                    placeholder="Find a table"
                    onChange={event => setTableQuery(event.target.value)}
                  />
                  <div className="report-editor-tray" role="list" aria-label="Saved tables">
                    {filterSavedTables(sourceOptions, tableQuery).map(option => (
                      <div
                        key={option.value}
                        role="listitem"
                        className="report-editor-tray-item"
                        draggable
                        data-testid="saved-table-item"
                        onDragStart={event => {
                          event.dataTransfer.setData(SAVED_TABLE_DRAG_TYPE, option.value);
                          event.dataTransfer.setData('text/plain', option.label);
                          event.dataTransfer.effectAllowed = 'copy';
                          setDraggingTray({
                            kind: 'saved_table',
                            id: option.value,
                            label: option.label,
                          });
                        }}
                        onDragEnd={() => {
                          setDraggingTray(null);
                          setDropOver(false);
                        }}
                      >
                        <span className="report-editor-tray-name">⋮⋮ {option.label}</span>
                        <Button
                          type="button"
                          className="report-editor-tray-add"
                          aria-label={`Add ${option.label} to this slide`}
                          disabled={!page}
                          onClick={() => addSavedTable(option.value)}
                        >
                          Add
                        </Button>
                      </div>
                    ))}
                  </div>
                  {!filterSavedTables(sourceOptions, tableQuery).length ? (
                    <p className="flow-muted">No saved table matches that.</p>
                  ) : null}
                </>
              ) : (
                <p className="flow-muted">
                  No saved tables yet. Save one in Tables and it appears here.
                </p>
              )}
              <div className="report-editor-divider" />
              <h3>Pinned outputs</h3>
              <p className="flow-muted">Drag a chat output onto the slide, or press Add.</p>
              {pinOptions.length ? (
                <>
                  <Input
                    value={pinQuery}
                    aria-label="Find an output"
                    placeholder="Find an output"
                    onChange={event => setPinQuery(event.target.value)}
                  />
                  <div className="report-editor-tray" role="list" aria-label="Pinned outputs">
                    {filterSavedTables(pinOptions, pinQuery).map(option => (
                      <div
                        key={option.id}
                        role="listitem"
                        className="report-editor-tray-item"
                        draggable
                        data-testid="pinned-output-item"
                        data-run-id={option.runId}
                        onDragStart={event => {
                          event.dataTransfer.setData(
                            PINNED_OUTPUT_DRAG_TYPE,
                            `${option.id}|${option.runId}`
                          );
                          event.dataTransfer.setData('text/plain', option.label);
                          event.dataTransfer.effectAllowed = 'copy';
                          setDraggingTray({
                            kind: 'pinned_output',
                            id: option.id,
                            label: option.label,
                          });
                        }}
                        onDragEnd={() => {
                          setDraggingTray(null);
                          setDropOver(false);
                        }}
                      >
                        <span className="report-editor-tray-name">⋮⋮ {option.label}</span>
                        <Button
                          type="button"
                          className="report-editor-tray-add"
                          aria-label={`Add ${option.label} to this slide`}
                          disabled={!page}
                          onClick={() => addPinnedOutput({ id: option.id, runId: option.runId })}
                        >
                          Add
                        </Button>
                      </div>
                    ))}
                  </div>
                  {!filterSavedTables(pinOptions, pinQuery).length ? (
                    <p className="flow-muted">No pinned output matches that.</p>
                  ) : null}
                </>
              ) : (
                <p className="flow-muted">
                  No pinned outputs yet. Add one from Outputs and it appears here.
                </p>
              )}
              <div className="report-editor-divider" />
              <h3>Every page</h3>
              <label className="report-editor-check">
                <Checkbox
                  checked={document.pageFooter.baseLine}
                  onCheckedChange={checked =>
                    commit(setPageFooter(document, { baseLine: checked === true }))
                  }
                />
                <span>Base line under each table</span>
              </label>
              <label className="report-editor-check">
                <Checkbox
                  checked={document.pageFooter.pageNumbers}
                  onCheckedChange={checked =>
                    commit(setPageFooter(document, { pageNumbers: checked === true }))
                  }
                />
                <span>Page numbers on export</span>
              </label>
              <p className="report-editor-live-note">
                The base line follows each table&apos;s base. Page numbers count the pages that are
                exported.
              </p>
              <div className="report-editor-divider" />
              <h3>Default labels</h3>
              <p className="flow-muted">Rename NET and Total everywhere in this report.</p>
              <DefaultLabelsEditor
                labels={document.defaultLabels}
                onChange={labels => commit(setDefaultLabels(document, labels))}
              />
              <p className="report-editor-preview flow-muted">
                Preview:{' '}
                {localiseLabel('NET', {
                  language: document.outputLanguage,
                  renames: document.defaultLabels,
                })}{' '}
                ·{' '}
                {localiseLabel('Total', {
                  language: document.outputLanguage,
                  renames: document.defaultLabels,
                })}
              </p>
              <h3>Output language</h3>
              <p className="flow-muted">
                Translates NET, Total, Base and statistic names in every table and export. A table
                can use its own language.
              </p>
              <label className="report-editor-field">
                <span>Language</span>
                <ChoiceSelect
                  className="report-editor-select"
                  aria-label="Report language"
                  value={document.outputLanguage}
                  onValueChange={code => commit(setOutputLanguage(document, code))}
                  options={OUTPUT_LANGUAGES.map(item => ({ value: item.code, label: item.label }))}
                />
              </label>
            </>
          ) : null}
        </aside>
      </div>

      {rowMenu && menuTable ? (
        <div
          className="report-page-menu report-table-menu"
          style={{ left: rowMenu.x, top: rowMenu.y }}
          role="menu"
          aria-label={rowMenu.rowId === '__header__' ? 'Column actions' : 'Row actions'}
          onClick={event => event.stopPropagation()}
        >
          {rowMenu.rowId !== '__header__' ? (
            rowMenu.renaming ? (
              <div className="report-table-menu-rename">
                <Input
                  autoFocus
                  value={renameDraft}
                  aria-label="New row label"
                  placeholder="New label"
                  onChange={event => setRenameDraft(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') renameMenuRow();
                  }}
                />
                <Button
                  type="button"
                  className="report-page-menu-item"
                  disabled={!renameDraft.trim()}
                  onClick={renameMenuRow}
                >
                  Save label
                </Button>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  onClick={() => {
                    setRenameDraft(
                      menuTable.tableEdits.renames[rowMenu.rowId] ||
                        liveRowLabels.get(rowMenu.rowId) ||
                        ''
                    );
                    setRowMenu({ ...rowMenu, renaming: true });
                  }}
                >
                  Rename
                </Button>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  onClick={() => runRowMenu('hide')}
                >
                  {selectedRowIds.length > 1 ? `Hide ${selectedRowIds.length} rows` : 'Hide row'}
                </Button>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  onClick={() => runRowMenu('up')}
                >
                  Move up
                </Button>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  onClick={() => runRowMenu('down')}
                >
                  Move down
                </Button>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  disabled={selectedRowIds.length < 2}
                  title={selectedRowIds.length < 2 ? 'Click two or more rows first' : undefined}
                  onClick={() => runRowMenu('net')}
                >
                  Merge into NET
                </Button>
                <Button
                  type="button"
                  role="menuitem"
                  className="report-page-menu-item"
                  onClick={() => runRowMenu('colour_rows')}
                >
                  {selectedRowIds.length > 1
                    ? `Colour ${selectedRowIds.length} rows`
                    : 'Colour row'}
                </Button>
              </>
            )
          ) : null}
          {!rowMenu.renaming && rowMenu.columnId && rowMenu.rowId !== '__header__' ? (
            <>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => formatMenuCell({ fill: '#1E6B58' })}
              >
                Fill cell Accent green
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => formatMenuCell({ fill: '#A15C12' })}
              >
                Fill cell Amber
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => formatMenuCell({ bold: true })}
              >
                Bold cell
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => formatMenuCell({ borderColor: '#1B1C1A', borderWidthPt: 2 })}
              >
                Strong border
              </Button>
            </>
          ) : null}
          {!rowMenu.renaming && rowMenu.columnId ? (
            <>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => sortMenuColumn('desc')}
              >
                Sort by this column, high to low
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => sortMenuColumn('asc')}
              >
                Sort by this column, low to high
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => runRowMenu('hide_column')}
              >
                Hide column
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => colourMenuColumn('column')}
              >
                Colour column
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => colourMenuColumn('above')}
              >
                Colour cells above this column
              </Button>
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => colourMenuColumn('below')}
              >
                Colour cells below this column
              </Button>
            </>
          ) : null}
          {!rowMenu.renaming &&
          (menuTable.tableEdits.hiddenRowIds.length > 0 ||
            menuTable.tableEdits.hiddenColumnIds.length > 0) ? (
            <Button
              type="button"
              role="menuitem"
              className="report-page-menu-item"
              onClick={() => runRowMenu('unhide')}
            >
              Show hidden rows and columns
            </Button>
          ) : null}
        </div>
      ) : null}

      {pageMenu ? (
        <div
          className="report-page-menu"
          style={{ left: pageMenu.x, top: pageMenu.y }}
          role="menu"
          aria-label="Page actions"
          onClick={event => event.stopPropagation()}
        >
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item"
            onClick={() => {
              const next = duplicatePage(document, pageMenu.pageId);
              const created = next.pages.find(
                item => !document.pages.some(existing => existing.id === item.id)
              );
              commit(next);
              if (created) setPageId(created.id);
              setPageMenu(null);
            }}
          >
            Duplicate page
          </Button>
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item"
            onClick={() => {
              setPageId(pageMenu.pageId);
              setLayoutPickerMode('change');
              setAddPageOpen(true);
              setPageMenu(null);
            }}
          >
            Change layout…
          </Button>
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item"
            onClick={() => {
              commit(savePageAsTemplate(document, pageMenu.pageId));
              setSaveNote('Page saved as template');
              setPageMenu(null);
            }}
          >
            Save page as template
          </Button>
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item"
            onClick={() => {
              const target = document.pages.find(item => item.id === pageMenu.pageId);
              if (!target) return;
              commit(
                setPageHidden(document, pageMenu.pageId, {
                  hideFromExport: !target.hideFromExport,
                })
              );
              setPageMenu(null);
            }}
          >
            {document.pages.find(item => item.id === pageMenu.pageId)?.hideFromExport
              ? 'Show in export'
              : 'Hide from export'}
          </Button>
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item"
            onClick={() => {
              const target = document.pages.find(item => item.id === pageMenu.pageId);
              if (!target) return;
              commit(
                setPageHidden(document, pageMenu.pageId, {
                  hideFromPublish: !target.hideFromPublish,
                })
              );
              setPageMenu(null);
            }}
          >
            {document.pages.find(item => item.id === pageMenu.pageId)?.hideFromPublish
              ? 'Show in published version'
              : 'Hide from published version'}
          </Button>
          <div className="report-page-menu-section" role="group" aria-label="Section">
            <p className="report-action-menu-heading">Section</p>
            {sectionNames(document.pages).map(name => (
              <Button
                key={name}
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => {
                  commit(groupPagesIntoSection(document, [pageMenu.pageId], name));
                  setPageMenu(null);
                }}
              >
                Move to {name}
              </Button>
            ))}
            {document.pages.find(item => item.id === pageMenu.pageId)?.section ? (
              <Button
                type="button"
                role="menuitem"
                className="report-page-menu-item"
                onClick={() => {
                  commit(groupPagesIntoSection(document, [pageMenu.pageId], ''));
                  setPageMenu(null);
                }}
              >
                Remove from section
              </Button>
            ) : null}
            <Input
              value={sectionDraft}
              aria-label="New section name"
              placeholder="New section…"
              onChange={event => setSectionDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key !== 'Enter') return;
                const name = sectionDraft.trim();
                if (!name) return;
                commit(groupPagesIntoSection(document, [pageMenu.pageId], name));
                setSectionDraft('');
                setPageMenu(null);
              }}
            />
          </div>
          <Button
            type="button"
            role="menuitem"
            className="report-page-menu-item danger"
            disabled={document.pages.length <= 1}
            onClick={() => {
              if (document.pages.length <= 1) return;
              const next = deletePage(document, pageMenu.pageId);
              if (!next.pages.length) return;
              commit(next);
              setPageId(next.pages[0]?.id || '');
              setSelectedId(null);
              setPageMenu(null);
            }}
          >
            Remove page
          </Button>
        </div>
      ) : null}

      {actionMenu ? (
        <ReportActionMenu
          x={actionMenu.x}
          y={actionMenu.y}
          context={actionContext}
          snapOn={snapOn}
          onRun={runAction}
          onClose={() => setActionMenu(null)}
        />
      ) : null}

      {reportInspect ? (
        <ProvenanceInspectorPanel
          inspector={reportInspect}
          setup={reportSetup}
          onClose={() => {
            setReportInspect(null);
            setReportSetup(null);
            setReportCommentAnchor('');
            setReportCommentRunId('');
          }}
          onComment={() =>
            setReportCommentAnchor(`${reportInspect.value} · ${reportInspect.context}`)
          }
        />
      ) : null}
      {reportCommentAnchor && projectId && datasetId && reportCommentRunId ? (
        <CellCommentDock
          projectId={projectId}
          datasetId={datasetId}
          runId={reportCommentRunId}
          anchorLabel={reportCommentAnchor}
          onClose={() => setReportCommentAnchor('')}
        />
      ) : null}
    </div>
  );
}

function DefaultLabelsEditor({
  labels,
  onChange,
}: {
  labels: DefaultLabels;
  onChange: (labels: DefaultLabels) => void;
}) {
  return (
    <div className="report-editor-labels">
      <label className="report-editor-field">
        <span>NET</span>
        <Input
          value={labels.net}
          onChange={event => onChange({ ...labels, net: event.target.value })}
        />
      </label>
      <label className="report-editor-field">
        <span>Total</span>
        <Input
          value={labels.total}
          onChange={event => onChange({ ...labels, total: event.target.value })}
        />
      </label>
    </div>
  );
}
