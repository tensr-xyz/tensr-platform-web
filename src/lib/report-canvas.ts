import {
  DEFAULT_GRID_STEP,
  normalizeReportDocument,
  type ReportDocument,
  type ReportFrame,
  type ReportObject,
  type ReportPage,
} from '@/lib/report-document';

/**
 * Pure layout maths for the Report slide canvas: drag, resize, snap, guides,
 * zoom, selection, the action list behind the right-click menu and shortcuts,
 * and page ordering. Frames are fractions of the page (0..1).
 */

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export const MIN_OBJECT_SIZE = 0.03;
export const GUIDE_THRESHOLD = 0.008;
export const BASE_PAGE_PX = 820;
export const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

export type SnapOptions = { snap?: boolean; gridStep?: number };

export type CanvasGuide = { axis: 'x' | 'y'; position: number };

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

function gridStepOf(options?: SnapOptions): number {
  const step = options?.gridStep;
  return typeof step === 'number' && Number.isFinite(step) && step > 0 ? step : DEFAULT_GRID_STEP;
}

function snapTo(value: number, step: number): number {
  return round(Math.round(value / step) * step);
}

function boundsOf(frames: ReportFrame[]): ReportFrame {
  const left = Math.min(...frames.map(frame => frame.x));
  const top = Math.min(...frames.map(frame => frame.y));
  const right = Math.max(...frames.map(frame => frame.x + frame.w));
  const bottom = Math.max(...frames.map(frame => frame.y + frame.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function selectionBounds(frames: ReportFrame[]): ReportFrame | null {
  return frames.length ? boundsOf(frames) : null;
}

export type FloatingToolbarPlacement = {
  /** Pixels from the page's left and top edges. */
  left: number;
  top: number;
  side: 'above' | 'below' | 'inside';
};

/**
 * Where the floating toolbar sits next to the selection. It prefers the space
 * above, flips below when the selection is at the top of the page, and sits
 * inside the selection when it fills the page. Always kept on the page and
 * lined up with the selection's right edge.
 */
export function floatingToolbarPlacement(
  bounds: ReportFrame,
  page: { w: number; h: number },
  bar: { w: number; h: number },
  gap = 8
): FloatingToolbarPlacement {
  const objTop = bounds.y * page.h;
  const objRight = (bounds.x + bounds.w) * page.w;
  const objBottom = (bounds.y + bounds.h) * page.h;
  const left = round(clamp(objRight - bar.w, 0, page.w - bar.w));
  const above = objTop - gap - bar.h;
  if (above >= 0) return { left, top: round(above), side: 'above' };
  const below = objBottom + gap;
  if (below + bar.h <= page.h) return { left, top: round(below), side: 'below' };
  return { left, top: round(clamp(objTop + gap, 0, page.h - bar.h)), side: 'inside' };
}

/** Edges of other objects (and the page) a moving frame may line up with. */
function guideTargets(others: ReportFrame[]): { x: number[]; y: number[] } {
  const x = [0, 0.5, 1];
  const y = [0, 0.5, 1];
  for (const frame of others) {
    x.push(frame.x, frame.x + frame.w / 2, frame.x + frame.w);
    y.push(frame.y, frame.y + frame.h / 2, frame.y + frame.h);
  }
  return { x, y };
}

function nearestShift(
  edges: number[],
  targets: number[],
  threshold: number
): { shift: number; position: number } | null {
  let best: { shift: number; position: number } | null = null;
  for (const edge of edges) {
    for (const target of targets) {
      const shift = target - edge;
      if (Math.abs(shift) > threshold) continue;
      if (!best || Math.abs(shift) < Math.abs(best.shift)) best = { shift, position: target };
    }
  }
  return best;
}

/**
 * Move a group of frames by (dx, dy). The group stays on the page and keeps its
 * shape. With snap on the group's top-left lands on the grid, and its edges and
 * centre pull to nearby objects and the page edges. Guides are returned either
 * way so the canvas can draw them.
 */
export function dragFrames(
  starts: Record<string, ReportFrame>,
  dx: number,
  dy: number,
  options?: SnapOptions & { others?: ReportFrame[]; threshold?: number }
): { frames: Record<string, ReportFrame>; guides: CanvasGuide[] } {
  const ids = Object.keys(starts);
  if (!ids.length) return { frames: {}, guides: [] };
  const box = boundsOf(ids.map(id => starts[id]!));
  const minDx = -box.x;
  const maxDx = 1 - (box.x + box.w);
  const minDy = -box.y;
  const maxDy = 1 - (box.y + box.h);
  let shiftX = clamp(dx, minDx, maxDx);
  let shiftY = clamp(dy, minDy, maxDy);

  const threshold = options?.threshold ?? GUIDE_THRESHOLD;
  const targets = guideTargets(options?.others || []);
  const moved = { x: box.x + shiftX, y: box.y + shiftY, w: box.w, h: box.h };
  const hitX = nearestShift(
    [moved.x, moved.x + moved.w / 2, moved.x + moved.w],
    targets.x,
    threshold
  );
  const hitY = nearestShift(
    [moved.y, moved.y + moved.h / 2, moved.y + moved.h],
    targets.y,
    threshold
  );

  if (options?.snap) {
    const step = gridStepOf(options);
    shiftX = hitX ? shiftX + hitX.shift : snapTo(box.x + shiftX, step) - box.x;
    shiftY = hitY ? shiftY + hitY.shift : snapTo(box.y + shiftY, step) - box.y;
    shiftX = clamp(shiftX, minDx, maxDx);
    shiftY = clamp(shiftY, minDy, maxDy);
  }

  const guides: CanvasGuide[] = [];
  const finalBox = { x: box.x + shiftX, y: box.y + shiftY, w: box.w, h: box.h };
  const finalX = nearestShift(
    [finalBox.x, finalBox.x + finalBox.w / 2, finalBox.x + finalBox.w],
    targets.x,
    1e-4
  );
  const finalY = nearestShift(
    [finalBox.y, finalBox.y + finalBox.h / 2, finalBox.y + finalBox.h],
    targets.y,
    1e-4
  );
  if (finalX) guides.push({ axis: 'x', position: round(finalX.position) });
  if (finalY) guides.push({ axis: 'y', position: round(finalY.position) });

  const frames: Record<string, ReportFrame> = {};
  for (const id of ids) {
    const start = starts[id]!;
    frames[id] = { ...start, x: round(start.x + shiftX), y: round(start.y + shiftY) };
  }
  return { frames, guides };
}

/** One frame moved by (dx, dy). */
export function dragFrame(
  start: ReportFrame,
  dx: number,
  dy: number,
  options?: SnapOptions & { others?: ReportFrame[]; threshold?: number }
): { frame: ReportFrame; guides: CanvasGuide[] } {
  const { frames, guides } = dragFrames({ only: start }, dx, dy, options);
  return { frame: frames.only!, guides };
}

/**
 * Resize from one of the eight handles. The opposite edge stays put, the box
 * never gets smaller than the minimum or leaves the page, and with snap on the
 * moving edges land on the grid. `keepAspect` holds the starting ratio.
 */
export function resizeFrame(
  start: ReportFrame,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: SnapOptions & { minSize?: number; keepAspect?: boolean; pageAspect?: number }
): ReportFrame {
  const min = options?.minSize ?? MIN_OBJECT_SIZE;
  const step = gridStepOf(options);
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;

  if (handle.includes('w')) left = start.x + dx;
  if (handle.includes('e')) right = start.x + start.w + dx;
  if (handle.includes('n')) top = start.y + dy;
  if (handle.includes('s')) bottom = start.y + start.h + dy;

  if (options?.snap) {
    if (handle.includes('w')) left = snapTo(left, step);
    if (handle.includes('e')) right = snapTo(right, step);
    if (handle.includes('n')) top = snapTo(top, step);
    if (handle.includes('s')) bottom = snapTo(bottom, step);
  }

  if (handle.includes('w')) left = clamp(left, 0, start.x + start.w - min);
  if (handle.includes('e')) right = clamp(right, start.x + min, 1);
  if (handle.includes('n')) top = clamp(top, 0, start.y + start.h - min);
  if (handle.includes('s')) bottom = clamp(bottom, start.y + min, 1);

  if (options?.keepAspect && start.w > 0 && start.h > 0) {
    // Page fractions are not square, so compare real proportions.
    const pageAspect = options.pageAspect && options.pageAspect > 0 ? options.pageAspect : 16 / 9;
    const ratio = (start.w * pageAspect) / start.h;
    const width = right - left;
    const height = bottom - top;
    const byWidth = (width * pageAspect) / ratio;
    const useWidth = handle === 'e' || handle === 'w' ? true : Math.abs(dx) >= Math.abs(dy);
    if (useWidth) {
      const nextHeight = clamp(byWidth, min, 1);
      if (handle.includes('n')) top = clamp(bottom - nextHeight, 0, bottom - min);
      else bottom = clamp(top + nextHeight, top + min, 1);
    } else {
      const nextWidth = clamp((height * ratio) / pageAspect, min, 1);
      if (handle.includes('w')) left = clamp(right - nextWidth, 0, right - min);
      else right = clamp(left + nextWidth, left + min, 1);
    }
  }

  return { x: round(left), y: round(top), w: round(right - left), h: round(bottom - top) };
}

export function toggleSelection(current: string[], id: string, additive: boolean): string[] {
  if (!additive) return [id];
  return current.includes(id) ? current.filter(item => item !== id) : [...current, id];
}

export function objectsInRect(page: Pick<ReportPage, 'objects'>, rect: ReportFrame): string[] {
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.w;
  const bottom = rect.y + rect.h;
  return page.objects
    .filter(obj => !obj.hidden)
    .filter(obj => {
      const f = obj.frame;
      return f.x < right && f.x + f.w > left && f.y < bottom && f.y + f.h > top;
    })
    .map(obj => obj.id);
}

export function rectFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number }
): ReportFrame {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

export function clampZoom(zoom: number): number {
  const first = ZOOM_LEVELS[0] ?? 0.25;
  const last = ZOOM_LEVELS[ZOOM_LEVELS.length - 1] ?? 2;
  if (!Number.isFinite(zoom)) return 1;
  return clamp(zoom, first, last);
}

/** Next zoom stop in a direction; `current` may be any value, including fit. */
export function stepZoom(current: number, direction: 1 | -1): number {
  const value = clampZoom(current);
  if (direction > 0) return ZOOM_LEVELS.find(level => level > value + 1e-6) ?? value;
  const lower = ZOOM_LEVELS.filter(level => level < value - 1e-6);
  return lower[lower.length - 1] ?? value;
}

/**
 * Width in pixels of the largest 16:9 page that fits the stage with some air.
 * `viewport` caps the stage when its box grows with the page (a stage with no height of
 * its own would otherwise read its own growth as room and keep enlarging the page), and
 * the page never fits larger than the biggest zoom stop.
 */
export function fitPageWidth(
  stage: { width: number; height: number },
  options?: {
    padding?: number;
    aspect?: number;
    viewport?: { width: number; height: number } | null;
  }
): number {
  const padding = options?.padding ?? 56;
  const aspect = options?.aspect ?? 16 / 9;
  const viewport = options?.viewport;
  const stageWidth =
    viewport && viewport.width > 0 ? Math.min(stage.width, viewport.width) : stage.width;
  const stageHeight =
    viewport && viewport.height > 0 ? Math.min(stage.height, viewport.height) : stage.height;
  const width = Math.max(120, stageWidth - padding);
  const height = Math.max(120, stageHeight - padding);
  const largest = BASE_PAGE_PX * (ZOOM_LEVELS[ZOOM_LEVELS.length - 1] ?? 2);
  return Math.floor(Math.min(width, height * aspect, largest));
}

export function zoomLabel(zoom: number | 'fit'): string {
  return zoom === 'fit' ? 'Fit' : `${Math.round(zoom * 100)}%`;
}

/** The drag type a saved table carries from the tray to the slide. */
export const SAVED_TABLE_DRAG_TYPE = 'application/x-tensr-saved-table';

/** The drag type a pinned analysis output carries from the tray to the slide. */
export const PINNED_OUTPUT_DRAG_TYPE = 'application/x-tensr-pinned-output';

export type PinnedOutputOption = {
  id: string;
  runId: string;
  label: string;
};

/**
 * Pins that come from an analysis run (not a saved-table stub) and can be
 * dropped onto a slide. Labels are the finding headline the user reads —
 * never the run id. Saved-table stubs use a `table:` run id and stay out;
 * the Saved tables tray already covers those.
 */
export function pinnedOutputOptions(
  pins: Array<{
    id?: string;
    runId?: string;
    run_id?: string;
    headline?: string;
    title?: string;
  }>
): PinnedOutputOption[] {
  const out: PinnedOutputOption[] = [];
  const seen = new Set<string>();
  for (const pin of pins) {
    const runId = String(pin.runId || pin.run_id || '').trim();
    if (!runId || runId.startsWith('table:') || seen.has(runId)) continue;
    seen.add(runId);
    const label = String(pin.headline || pin.title || '').trim() || 'Pinned output';
    const id = String(pin.id || '').trim() || `pin-${runId}`;
    out.push({ id, runId, label });
  }
  return out;
}

/**
 * Where a table dropped on the page lands: centred on the drop point and kept
 * on the page. The point and the size are shares of the page.
 */
export function frameAtDrop(
  point: { x: number; y: number },
  size: { w: number; h: number }
): ReportFrame {
  const w = clamp(size.w, 0.05, 1);
  const h = clamp(size.h, 0.05, 1);
  const x = clamp(point.x - w / 2, 0, 1 - w);
  const y = clamp(point.y - h / 2, 0, 1 - h);
  return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

/** Saved tables whose name contains every word typed, in any order. */
export function filterSavedTables<T extends { label: string }>(items: T[], query: string): T[] {
  const words = String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return items;
  return items.filter(item => {
    const label = item.label.toLowerCase();
    return words.every(word => label.includes(word));
  });
}

/** A web address an image may load from. Anything else is refused. */
export function normalizeImageAddress(raw: string): string | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- actions */

export type LayoutActionGroup = 'Edit' | 'Arrange' | 'Insert' | 'View' | 'Page';

export type LayoutActionId =
  | 'copy'
  | 'paste'
  | 'duplicate'
  | 'delete'
  | 'hide'
  | 'select_all'
  | 'bring_forward'
  | 'send_backward'
  | 'bring_to_front'
  | 'send_to_back'
  | 'align_left'
  | 'align_center'
  | 'align_right'
  | 'align_top'
  | 'align_middle'
  | 'align_bottom'
  | 'distribute_horizontal'
  | 'distribute_vertical'
  | 'insert_text'
  | 'insert_table'
  | 'insert_chart'
  | 'insert_image'
  | 'insert_rectangle'
  | 'insert_ellipse'
  | 'insert_line'
  | 'insert_arrow'
  | 'insert_callout'
  | 'insert_calc_sum'
  | 'insert_calc_average'
  | 'insert_calc_count'
  | 'insert_calc_max'
  | 'insert_calc_min'
  | 'insert_calc_divide'
  | 'insert_calc_any_of'
  | 'insert_calc_grid'
  | 'zoom_in'
  | 'zoom_out'
  | 'zoom_fit'
  | 'full_screen'
  | 'toggle_snap'
  | 'hide_page_export'
  | 'hide_page_publish'
  | 'duplicate_page'
  | 'add_page';

export type LayoutAction = {
  id: LayoutActionId;
  label: string;
  group: LayoutActionGroup;
  shortcut?: string;
  keywords?: string;
  /** Selected objects needed before the action is available. */
  needs?: 'selection' | 'two' | 'three' | 'clipboard';
};

export const LAYOUT_ACTIONS: LayoutAction[] = [
  { id: 'copy', label: 'Copy', group: 'Edit', shortcut: '⌘C', needs: 'selection' },
  { id: 'paste', label: 'Paste', group: 'Edit', shortcut: '⌘V', needs: 'clipboard' },
  {
    id: 'duplicate',
    label: 'Duplicate',
    group: 'Edit',
    shortcut: '⌘D',
    needs: 'selection',
    keywords: 'clone',
  },
  {
    id: 'delete',
    label: 'Delete',
    group: 'Edit',
    shortcut: '⌫',
    needs: 'selection',
    keywords: 'remove',
  },
  {
    id: 'hide',
    label: 'Hide object',
    group: 'Edit',
    shortcut: '⇧⌘H',
    needs: 'selection',
    keywords: 'show',
  },
  { id: 'select_all', label: 'Select all', group: 'Edit', shortcut: '⌘A' },
  {
    id: 'bring_forward',
    label: 'Bring forward',
    group: 'Arrange',
    shortcut: '⌘]',
    needs: 'selection',
    keywords: 'order layer',
  },
  {
    id: 'send_backward',
    label: 'Send backward',
    group: 'Arrange',
    shortcut: '⌘[',
    needs: 'selection',
    keywords: 'order layer',
  },
  {
    id: 'bring_to_front',
    label: 'Bring to front',
    group: 'Arrange',
    shortcut: '⇧⌘]',
    needs: 'selection',
    keywords: 'order layer top',
  },
  {
    id: 'send_to_back',
    label: 'Send to back',
    group: 'Arrange',
    shortcut: '⇧⌘[',
    needs: 'selection',
    keywords: 'order layer bottom',
  },
  { id: 'align_left', label: 'Align left', group: 'Arrange', needs: 'two' },
  { id: 'align_center', label: 'Align centre', group: 'Arrange', needs: 'two', keywords: 'center' },
  { id: 'align_right', label: 'Align right', group: 'Arrange', needs: 'two' },
  { id: 'align_top', label: 'Align top', group: 'Arrange', needs: 'two' },
  { id: 'align_middle', label: 'Align middle', group: 'Arrange', needs: 'two' },
  { id: 'align_bottom', label: 'Align bottom', group: 'Arrange', needs: 'two' },
  {
    id: 'distribute_horizontal',
    label: 'Distribute horizontally',
    group: 'Arrange',
    needs: 'three',
    keywords: 'space evenly',
  },
  {
    id: 'distribute_vertical',
    label: 'Distribute vertically',
    group: 'Arrange',
    needs: 'three',
    keywords: 'space evenly',
  },
  { id: 'insert_text', label: 'Insert text box', group: 'Insert' },
  { id: 'insert_table', label: 'Insert table', group: 'Insert' },
  {
    id: 'insert_chart',
    label: 'Insert chart',
    group: 'Insert',
    keywords: 'pyramid data pyramid graph',
  },
  { id: 'insert_image', label: 'Insert image…', group: 'Insert', keywords: 'picture photo logo' },
  { id: 'insert_rectangle', label: 'Insert rectangle', group: 'Insert', keywords: 'shape box' },
  { id: 'insert_ellipse', label: 'Insert ellipse', group: 'Insert', keywords: 'shape circle oval' },
  { id: 'insert_line', label: 'Insert line', group: 'Insert', keywords: 'shape' },
  { id: 'insert_arrow', label: 'Insert arrow', group: 'Insert', keywords: 'shape pointer' },
  {
    id: 'insert_callout',
    label: 'Insert callout',
    group: 'Insert',
    keywords: 'shape speech bubble note',
  },
  {
    id: 'insert_calc_sum',
    label: 'Insert Sum',
    group: 'Insert',
    keywords: 'calculation total add',
  },
  {
    id: 'insert_calc_average',
    label: 'Insert Average',
    group: 'Insert',
    keywords: 'calculation mean',
  },
  {
    id: 'insert_calc_count',
    label: 'Insert Count',
    group: 'Insert',
    keywords: 'calculation',
  },
  {
    id: 'insert_calc_max',
    label: 'Insert Max',
    group: 'Insert',
    keywords: 'calculation maximum',
  },
  {
    id: 'insert_calc_min',
    label: 'Insert Min',
    group: 'Insert',
    keywords: 'calculation minimum',
  },
  {
    id: 'insert_calc_divide',
    label: 'Insert Divide',
    group: 'Insert',
    keywords: 'calculation ratio',
  },
  {
    id: 'insert_calc_any_of',
    label: 'Insert Any of',
    group: 'Insert',
    keywords: 'calculation',
  },
  {
    id: 'insert_calc_grid',
    label: 'Insert calculation grid',
    group: 'Insert',
    keywords: 'spreadsheet autofill formula',
  },
  { id: 'zoom_in', label: 'Zoom in', group: 'View', shortcut: '⌘+' },
  { id: 'zoom_out', label: 'Zoom out', group: 'View', shortcut: '⌘−' },
  { id: 'zoom_fit', label: 'Fit page to window', group: 'View', shortcut: '⌘0', keywords: 'zoom' },
  { id: 'full_screen', label: 'Full screen', group: 'View', keywords: 'present' },
  { id: 'toggle_snap', label: 'Snap to grid', group: 'View', keywords: 'grid guides' },
  { id: 'hide_page_export', label: 'Hide page from export', group: 'Page', keywords: 'show' },
  {
    id: 'hide_page_publish',
    label: 'Hide page from published version',
    group: 'Page',
    keywords: 'show publishing',
  },
  { id: 'duplicate_page', label: 'Duplicate page', group: 'Page', keywords: 'clone slide' },
  { id: 'add_page', label: 'Add page', group: 'Page', keywords: 'new slide' },
];

export type ActionContext = {
  selectionCount: number;
  clipboardCount: number;
};

export function actionEnabled(action: LayoutAction, context: ActionContext): boolean {
  if (action.needs === 'selection') return context.selectionCount >= 1;
  if (action.needs === 'two') return context.selectionCount >= 2;
  if (action.needs === 'three') return context.selectionCount >= 3;
  if (action.needs === 'clipboard') return context.clipboardCount >= 1;
  return true;
}

/**
 * Filter the action list for the right-click search box. Every word typed has
 * to appear in the label, group or keywords; label starts rank first.
 * Unavailable actions stay in the list (greyed) so people can see they exist.
 */
export function searchActions(
  query: string,
  actions: LayoutAction[] = LAYOUT_ACTIONS
): LayoutAction[] {
  const words = String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [...actions];
  const scored: { action: LayoutAction; score: number; index: number }[] = [];
  actions.forEach((action, index) => {
    const label = action.label.toLowerCase();
    const haystack =
      `${label} ${action.group.toLowerCase()} ${action.keywords || ''}`.toLowerCase();
    if (!words.every(word => haystack.includes(word))) return;
    const first = words[0] || '';
    const score = label.startsWith(first) ? 0 : label.includes(first) ? 1 : 2;
    scored.push({ action, score, index });
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).map(item => item.action);
}

export type KeyLike = {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

export type ShortcutResult =
  | { kind: 'action'; id: LayoutActionId }
  | { kind: 'nudge'; dx: number; dy: number; big: boolean }
  | { kind: 'clear' }
  | null;

/** Keyboard shortcuts for the canvas. Returns null for keys we leave alone. */
export function shortcutFor(event: KeyLike): ShortcutResult {
  const key = String(event.key || '');
  const mod = Boolean(event.metaKey || event.ctrlKey);
  const shift = Boolean(event.shiftKey);
  if (event.altKey) return null;
  if (!mod) {
    if (key === 'Delete' || key === 'Backspace') return { kind: 'action', id: 'delete' };
    if (key === 'Escape') return { kind: 'clear' };
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[key];
    if (arrow) return { kind: 'nudge', dx: arrow[0], dy: arrow[1], big: shift };
    return null;
  }
  const lower = key.toLowerCase();
  if (lower === 'c' && !shift) return { kind: 'action', id: 'copy' };
  if (lower === 'v' && !shift) return { kind: 'action', id: 'paste' };
  if (lower === 'd' && !shift) return { kind: 'action', id: 'duplicate' };
  if (lower === 'a' && !shift) return { kind: 'action', id: 'select_all' };
  if (lower === 'h' && shift) return { kind: 'action', id: 'hide' };
  if (key === ']' || key === '}') {
    return { kind: 'action', id: shift ? 'bring_to_front' : 'bring_forward' };
  }
  if (key === '[' || key === '{') {
    return { kind: 'action', id: shift ? 'send_to_back' : 'send_backward' };
  }
  if (key === '=' || key === '+') return { kind: 'action', id: 'zoom_in' };
  if (key === '-' || key === '_') return { kind: 'action', id: 'zoom_out' };
  if (key === '0') return { kind: 'action', id: 'zoom_fit' };
  return null;
}

/** Arrow-key nudge: one grid step, or five with shift. */
export function nudgeDistance(big: boolean): number {
  return big ? 0.02 : 0.005;
}

/* ------------------------------------------------------------------ pages */

/**
 * Move a page so it sits before `beforePageId` (or last when null).
 * Section membership stays on the page: drag reorder never drops a page out of
 * its section (use the page menu to change section).
 */
export function movePage(
  document: ReportDocument | unknown,
  pageId: string,
  beforePageId: string | null
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const moving = doc.pages.find(page => page.id === String(pageId));
  if (!moving) return doc;
  if (beforePageId && String(beforePageId) === moving.id) return doc;
  const rest = doc.pages.filter(page => page.id !== moving.id);
  let index = beforePageId ? rest.findIndex(page => page.id === String(beforePageId)) : rest.length;
  if (index < 0) index = rest.length;
  const next: ReportPage = { ...moving };
  const pages = [...rest];
  pages.splice(index, 0, next);
  return { ...doc, pages };
}

export type PageSectionRow =
  | { type: 'section'; section: string; pageCount: number; collapsed: boolean }
  | { type: 'page'; page: ReportPage; index: number };

/**
 * Pages in order with a heading row wherever the section changes. Pages in a collapsed
 * section keep their place in the numbering but are not listed.
 */
export function pageTreeRows(
  pages: ReportPage[],
  indices?: number[],
  collapsedSections: string[] = []
): PageSectionRow[] {
  const rows: PageSectionRow[] = [];
  let last: string | null | undefined;
  pages.forEach((page, i) => {
    const section = page.section || null;
    if (section !== last) {
      if (section) {
        const count = pages.filter(other => (other.section || null) === section).length;
        rows.push({
          type: 'section',
          section,
          pageCount: count,
          collapsed: collapsedSections.includes(section),
        });
      }
      last = section;
    }
    if (section && collapsedSections.includes(section)) return;
    rows.push({ type: 'page', page, index: indices ? (indices[i] ?? i) : i });
  });
  return rows;
}

/** Collapse a section, or open it again. */
export function toggleSectionCollapsed(collapsed: string[], section: string): string[] {
  return collapsed.includes(section)
    ? collapsed.filter(item => item !== section)
    : [...collapsed, section];
}

export function sectionNames(pages: ReportPage[]): string[] {
  const seen: string[] = [];
  for (const page of pages) {
    if (page.section && !seen.includes(page.section)) seen.push(page.section);
  }
  return seen;
}

/**
 * How much a table book says is significant: the number of cells carrying a
 * significance letter. Books without letters score zero.
 */
export function significanceScoreFromBook(book: unknown): number {
  if (!book || typeof book !== 'object') return 0;
  const letters = (book as { letters?: unknown }).letters;
  if (!Array.isArray(letters)) return 0;
  return letters.filter(item => {
    if (!item || typeof item !== 'object') return false;
    return String((item as { letters?: unknown }).letters || '').trim() !== '';
  }).length;
}

/** Page score = sum over its table objects; pages with no table book are left unscored. */
export function pageSignificanceScores(
  pages: ReportPage[],
  bookFor: (obj: ReportObject) => unknown | undefined
): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const page of pages) {
    let total = 0;
    let found = false;
    for (const obj of page.objects) {
      if (obj.kind !== 'table' || obj.hidden) continue;
      const book = bookFor(obj);
      if (book === undefined || book === null) continue;
      found = true;
      total += significanceScoreFromBook(book);
    }
    if (found) scores[page.id] = total;
  }
  return scores;
}
