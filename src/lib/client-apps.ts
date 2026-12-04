/** Client page apps: widgets, values, what re-runs on a change, and build-time checks (TEN-173). */

export type AppWidgetType =
  | 'heading'
  | 'text'
  | 'callout'
  | 'kpi'
  | 'image'
  | 'control'
  | 'output'
  | 'html';

export type AppWidget = {
  id: string;
  type: AppWidgetType;
  label: string;
  visible_to_groups: string[];
  content?: string;
  level?: number;
  tone?: 'info' | 'success' | 'warning';
  caption?: string;
  url?: string;
  alt?: string;
  control?: 'select' | 'buttons' | 'checkbox' | 'text' | 'number';
  variable?: string;
  options?: string[];
  default?: string | boolean;
  run_id?: string;
  uses?: string[];
  /** Output only: which control narrows which data column. Owner-side; viewers never get it. */
  filter_by?: OutputFilter[];
  html?: string;
  js?: string;
};

export type OutputFilter = { variable: string; column: string };

export type AppGraphNode = { id: string; type: string; reads: string[]; writes: string[] };

export type AppGraph = {
  nodes: AppGraphNode[];
  edges: { from: string; to: string; variable: string }[];
  order: string[];
  cycles: string[];
};

export type AppIssue = {
  widget_id: string | null;
  severity: 'error' | 'warning';
  message: string;
};

export type ClientApp = {
  id: string;
  title: string;
  access: 'public' | 'signed_in';
  css: string;
  js: string;
  widgets: AppWidget[];
  graph?: AppGraph;
  diagnostics?: AppIssue[];
  updated_at?: string;
};

/** The respondents a login group may see: one data column and the answers it keeps. */
export type GroupDataFilter = { column: string; values: string[] };

export type LoginGroup = {
  id: string;
  label: string;
  member_user_ids: string[];
  data_filters?: GroupDataFilter[];
};

/** What the server says about the numbers a viewer may see. */
export type DataRestriction = 'open' | 'groups' | 'blocked';

/** Re-run results for output widgets, by widget id, from the published app's view route. */
export type OutputResults = {
  runs: Record<string, Record<string, unknown>>;
  hidden: Record<string, string>;
};

export type AppValue = string | boolean;
export type AppValues = Record<string, AppValue>;

export const SLOW_STEP_MS = 1000;

export const WIDGET_LIBRARY: { type: AppWidgetType; label: string; hint: string }[] = [
  { type: 'heading', label: 'Heading', hint: 'A title for a section' },
  { type: 'text', label: 'Text', hint: 'A paragraph of explanation' },
  { type: 'callout', label: 'Callout', hint: 'A highlighted note' },
  { type: 'kpi', label: 'Big number', hint: 'One headline figure with a caption' },
  { type: 'output', label: 'Output', hint: 'A table or chart from your Outputs' },
  { type: 'control', label: 'Control', hint: 'A drop-down, buttons, tick box or entry box' },
  { type: 'image', label: 'Image', hint: 'A logo or picture' },
  { type: 'html', label: 'Custom code', hint: 'Your own HTML, CSS and JavaScript' },
];

export function widgetTypeLabel(type: string): string {
  return WIDGET_LIBRARY.find(item => item.type === type)?.label || 'Widget';
}

/** Name a person reads for a widget: its label, else its kind. */
export function widgetName(widget: Pick<AppWidget, 'label' | 'type'>): string {
  return widget.label.trim() || widgetTypeLabel(widget.type);
}

export function newWidgetId(): string {
  return `w-${Math.random().toString(36).slice(2, 10)}`;
}

export function newWidget(type: AppWidgetType): AppWidget {
  const base: AppWidget = { id: newWidgetId(), type, label: '', visible_to_groups: [] };
  switch (type) {
    case 'heading':
      return { ...base, content: 'A new heading', level: 2 };
    case 'text':
      return { ...base, content: 'Write what the reader should know.' };
    case 'callout':
      return { ...base, content: 'A note for the reader.', tone: 'info' };
    case 'kpi':
      return { ...base, content: '0%', caption: 'What this number is' };
    case 'image':
      return { ...base, url: '', alt: '' };
    case 'control':
      return {
        ...base,
        label: 'Choice',
        variable: 'Choice',
        control: 'select',
        options: ['First', 'Second'],
        default: 'First',
      };
    case 'output':
      return { ...base, run_id: '', uses: [] };
    default:
      return { ...base, html: '<div id="out"></div>', js: '' };
  }
}

/** Starting value of every control, by the label other widgets use. */
export function controlDefaults(widgets: AppWidget[]): AppValues {
  const values: AppValues = {};
  for (const widget of widgets) {
    if (widget.type !== 'control') continue;
    const name = (widget.variable || '').trim();
    if (!name) continue;
    if (widget.control === 'checkbox') {
      values[name] = Boolean(widget.default);
    } else {
      const first = widget.options?.[0] ?? '';
      values[name] = String(widget.default ?? '') || (widget.control === 'text' ? '' : first);
    }
  }
  return values;
}

const ALL_CHOICES = new Set(['', 'all', '(all)', '*']);

/** True when a control's value means "everyone": nothing to narrow. */
export function isAllChoice(value: AppValue | undefined): boolean {
  if (typeof value === 'boolean') return true;
  return ALL_CHOICES.has(
    String(value ?? '')
      .trim()
      .toLowerCase()
  );
}

/**
 * Output widgets whose numbers differ from the saved output right now: they read a control
 * that is set to something other than "all". Used on open, so the first view is already narrowed.
 */
export function outputsToNarrow(widgets: AppWidget[], values: AppValues): string[] {
  const narrowing = new Set(
    widgets
      .filter(widget => widget.type === 'control' && widget.control !== 'checkbox')
      .map(widget => (widget.variable || '').trim())
      .filter(name => name && !isAllChoice(values[name]))
  );
  return widgets
    .filter(
      widget => widget.type === 'output' && (widget.uses || []).some(name => narrowing.has(name))
    )
    .map(widget => widget.id);
}

/** Ids of the output widgets in a list of widget ids. */
export function onlyOutputs(widgets: AppWidget[], ids: string[]): string[] {
  const outputs = new Set(widgets.filter(widget => widget.type === 'output').map(w => w.id));
  return ids.filter(id => outputs.has(id));
}

/**
 * Link a control to the data column it narrows on an output (or clear the link with null).
 * The output also reads the control, so only it re-runs when the control changes.
 */
export function linkOutputFilter(
  widget: Pick<AppWidget, 'filter_by' | 'uses'>,
  variable: string,
  column: string | null
): Pick<AppWidget, 'filter_by' | 'uses'> {
  const others = (widget.filter_by || []).filter(row => row.variable !== variable);
  const filter_by = column ? [...others, { variable, column }] : others;
  const uses = (widget.uses || []).filter(name => name !== variable);
  return { filter_by, uses: column ? [...uses, variable] : uses };
}

/** Only text answers go to the server; tick boxes never narrow an output. */
export function narrowingValues(values: AppValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === 'string') out[name] = value;
  }
  return out;
}

/** Fill `{{Label}}` placeholders. An unknown label is left visible so a gap is easy to spot. */
export function fillPlaceholders(text: string, values: AppValues): string {
  return text.replace(/\{\{\s*([^{}]{1,80}?)\s*\}\}/g, (whole, name: string) => {
    if (!(name in values)) return whole;
    const value = values[name];
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
  });
}

/**
 * Widgets to re-run after these values change, in run order. Anything not in the list keeps
 * what it already drew. Mirrors `affected_widgets` in the API.
 */
export function affectedWidgetIds(graph: AppGraph | undefined, changed: string[]): string[] {
  if (!graph) return [];
  const changedSet = new Set(changed);
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const dirty = new Set<string>();
  const queue = graph.nodes
    .filter(node => node.reads.some(name => changedSet.has(name)))
    .map(node => node.id);
  while (queue.length) {
    const id = queue.pop() as string;
    if (dirty.has(id)) continue;
    dirty.add(id);
    for (const name of nodes.get(id)?.writes || []) {
      for (const [other, node] of nodes) {
        if (!dirty.has(other) && other !== id && node.reads.includes(name)) queue.push(other);
      }
    }
  }
  const ordered = graph.order.filter(id => dirty.has(id));
  const rest = [...dirty].filter(id => !ordered.includes(id)).sort();
  return [...ordered, ...rest];
}

/** Keep only the names whose value actually changed. */
export function changedNames(before: AppValues, after: AppValues): string[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names].filter(name => before[name] !== after[name]);
}

/** A syntax problem in custom code, in words, or null when it parses. Browser only. */
export function codeSyntaxProblem(code: string): string | null {
  if (!code.trim()) return null;
  try {
    // Parsed, never run. The code itself only ever runs inside the sandboxed frame.
    new Function(code);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'could not be read';
    return `JavaScript problem: ${message}.`;
  }
}

/** Prefix every selector so the app's CSS styles the app and nothing around it. */
export function scopeCss(css: string, scope: string): string {
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/gi, '');
  let out = '';
  let index = 0;
  while (index < cleaned.length) {
    const open = cleaned.indexOf('{', index);
    if (open === -1) break;
    const selector = cleaned.slice(index, open).trim();
    let depth = 1;
    let end = open + 1;
    while (end < cleaned.length && depth > 0) {
      if (cleaned[end] === '{') depth += 1;
      else if (cleaned[end] === '}') depth -= 1;
      end += 1;
    }
    const body = cleaned.slice(open + 1, end - 1);
    if (selector.startsWith('@media') || selector.startsWith('@supports')) {
      out += `${selector}{${scopeCss(body, scope)}}`;
    } else if (selector.startsWith('@')) {
      out += `${selector}{${body}}`;
    } else if (selector) {
      const scoped = selector
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)
        .map(part => (/^(html|body|:root)$/i.test(part) ? scope : `${scope} ${part}`))
        .join(',');
      out += `${scoped}{${body}}`;
    }
    index = end;
  }
  return out;
}

export type WidgetTimings = Record<string, number>;

/** Problems for the builder that need the browser: parse errors, runtime errors, slow steps. */
export function browserIssues(
  widgets: AppWidget[],
  appJs: string,
  timings: WidgetTimings,
  runtimeErrors: Record<string, string>
): AppIssue[] {
  const issues: AppIssue[] = [];
  const appProblem = codeSyntaxProblem(appJs);
  if (appProblem) issues.push({ widget_id: null, severity: 'error', message: appProblem });
  for (const widget of widgets) {
    if (widget.type === 'html') {
      const problem = codeSyntaxProblem(widget.js || '');
      if (problem) {
        issues.push({
          widget_id: widget.id,
          severity: 'error',
          message: `${widgetName(widget)}: ${problem} It is skipped on the published app until fixed.`,
        });
      }
    }
    const runtime = runtimeErrors[widget.id];
    if (runtime) {
      issues.push({
        widget_id: widget.id,
        severity: 'error',
        message: `${widgetName(widget)} stopped with: ${runtime}`,
      });
    }
    const ms = timings[widget.id];
    if (typeof ms === 'number' && ms >= SLOW_STEP_MS) {
      issues.push({
        widget_id: widget.id,
        severity: 'warning',
        message: `${widgetName(widget)} is slow: ${(ms / 1000).toFixed(1)} s.`,
      });
    }
  }
  return issues;
}

/** Issues from the server and the browser, one list per widget. */
export function issuesByWidget(issues: AppIssue[]): Record<string, AppIssue[]> {
  const out: Record<string, AppIssue[]> = {};
  for (const issue of issues) {
    const key = issue.widget_id || '';
    (out[key] ||= []).push(issue);
  }
  return out;
}

export function issueSummary(issues: AppIssue[], timings: WidgetTimings): string {
  const problems = issues.filter(issue => issue.severity === 'error').length;
  const slowest = Math.max(0, ...Object.values(timings));
  const parts: string[] = [];
  if (problems) parts.push(problems === 1 ? '1 problem' : `${problems} problems`);
  const warnings = issues.length - problems;
  if (warnings) parts.push(warnings === 1 ? '1 warning' : `${warnings} warnings`);
  if (slowest >= SLOW_STEP_MS) parts.push(`slowest step ${(slowest / 1000).toFixed(1)} s`);
  return parts.join(' · ') || 'No problems found';
}

/** Which widgets a viewer in this login group sees. An empty list means everyone. */
export function visibleToGroup(widget: AppWidget, groupIds: string[] | null): boolean {
  if (!widget.visible_to_groups.length) return true;
  if (!groupIds) return true; // "Everyone" preview shows the whole app
  return widget.visible_to_groups.some(id => groupIds.includes(id));
}

/**
 * The page a custom-code widget runs in. It is sandboxed: no cookies, no parent page, only
 * the `Tensr` helper to read and set values.
 */
export function widgetFrameDocument(opts: {
  widgetId: string;
  html: string;
  js: string;
  appJs: string;
  css: string;
  values: AppValues;
}): string {
  const safe = (text: string) => text.replace(/<\/(script)/gi, '<\\/$1');
  const boot = `
    var __id = ${JSON.stringify(opts.widgetId)};
    var __values = ${safe(JSON.stringify(opts.values))};
    var __listeners = [];
    window.Tensr = {
      get: function (name) { return __values[name]; },
      set: function (name, value) {
        __values[name] = value;
        parent.postMessage({ type: 'tensr:set', id: __id, name: name, value: value }, '*');
      },
      onChange: function (fn) { __listeners.push(fn); }
    };
    window.addEventListener('message', function (event) {
      var data = event.data || {};
      if (data.type !== 'tensr:values') return;
      __values = data.values || {};
      __listeners.forEach(function (fn) { try { fn(__values); } catch (e) { report(e); } });
    });
    function report(error) {
      parent.postMessage({ type: 'tensr:error', id: __id, message: String(error && error.message || error) }, '*');
    }
    window.addEventListener('error', function (event) { report(event.error || event.message); });
  `;
  const run = `
    var __t0 = performance.now();
    try {
      ${safe(opts.appJs)}
      ${safe(opts.js)}
    } catch (error) { report(error); }
    parent.postMessage({ type: 'tensr:rendered', id: __id, ms: Math.round(performance.now() - __t0) }, '*');
  `;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px system-ui,sans-serif;color:#1B1C1A;margin:0}${opts.css.replace(
    /<\/style/gi,
    '<\\/style'
  )}</style></head><body>${opts.html}<script>${boot}</script><script>${run}</script></body></html>`;
}

export function appBasePath(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/client-apps`;
}
