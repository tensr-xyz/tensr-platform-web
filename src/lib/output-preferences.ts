import {
  DEFAULT_OUTPUT_STYLE,
  getOutputStyle,
  OUTPUT_STYLES,
  resolveOutputStyleId,
  type OutputStyleId,
} from '@/lib/output-styles';

const STORAGE_KEY = 'tensr.outputPreferences';
const STYLE_KEY = 'tensr.outputStyle';
/** Per-result decimal overrides (run id → places or null for style default). TEN-251 C5. */
const RESULT_DECIMALS_KEY = 'tensr.resultDecimals';

export type OutputPreferences = {
  apaFormat: boolean;
  /**
   * Decimal places for the run. `null` means follow the chosen academic style
   * (APA/Harvard/MLA/Chicago = 2, SPSS-style = 3). An explicit number still wins.
   */
  decimalPlaces: number | null;
  includeCharts: boolean;
};

const DEFAULTS: OutputPreferences = {
  apaFormat: true,
  decimalPlaces: null,
  includeCharts: true,
};

export function loadOutputPreferences(): OutputPreferences {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<OutputPreferences>;
    return {
      apaFormat: parsed.apaFormat ?? DEFAULTS.apaFormat,
      decimalPlaces:
        typeof parsed.decimalPlaces === 'number'
          ? parsed.decimalPlaces
          : parsed.decimalPlaces === null
            ? null
            : DEFAULTS.decimalPlaces,
      includeCharts: parsed.includeCharts ?? DEFAULTS.includeCharts,
    };
  } catch {
    return DEFAULTS;
  }
}

/** The decimals a screen should print: the override, or the style's default. */
export function resolvedDecimalPlaces(
  prefs: Pick<OutputPreferences, 'decimalPlaces'>,
  style?: OutputStyleId | string | null
): number {
  if (typeof prefs.decimalPlaces === 'number' && Number.isFinite(prefs.decimalPlaces)) {
    return Math.max(0, Math.min(6, Math.round(prefs.decimalPlaces)));
  }
  return getOutputStyle(style).defaultDecimals;
}

/** Decimal places control: style default first, then 0–4 overrides (setup, card, export). */
export function decimalPlaceOptions(
  styleId: OutputStyleId,
  projectPlaces?: number | null
): { value: string; label: string }[] {
  const style = OUTPUT_STYLES[styleId] ?? OUTPUT_STYLES[DEFAULT_OUTPUT_STYLE];
  const project =
    typeof projectPlaces === 'number' && Number.isFinite(projectPlaces)
      ? Math.max(0, Math.min(6, Math.round(projectPlaces)))
      : null;
  return [
    {
      value: '',
      label:
        project === null
          ? `${style.label} default (${style.defaultDecimals})`
          : `Project default (${project})`,
    },
    ...[0, 1, 2, 3, 4].map(places => ({
      value: String(places),
      label: String(places),
    })),
  ];
}

export const OUTPUT_PREFERENCES_EVENT = 'tensr-output-preferences';

export function saveOutputPreferences(prefs: OutputPreferences): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new Event(OUTPUT_PREFERENCES_EVENT));
}

const OUTPUT_ALIAS_PAIRS = [
  ['apa_format', 'apaFormat'],
  ['include_charts', 'includeCharts'],
  ['decimal_places', 'decimalPlaces'],
] as const;

/** The body the setup modal posts. One name per output field. */
export function analyzeRunBody(
  formBody: Record<string, unknown>,
  prefs: OutputPreferences
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    ...formBody,
    ...outputPreferencesToBody(prefs),
  };
  for (const [name, alias] of OUTPUT_ALIAS_PAIRS) {
    if (
      Object.prototype.hasOwnProperty.call(body, name) &&
      Object.prototype.hasOwnProperty.call(body, alias)
    ) {
      delete body[alias];
    }
  }
  return body;
}

/** Merged into every analyze POST body from the setup modal. */
export function outputPreferencesToBody(prefs: OutputPreferences): Record<string, unknown> {
  const body: Record<string, unknown> = {
    apaFormat: prefs.apaFormat,
    includeCharts: prefs.includeCharts,
  };
  // Omit decimals when following the style so the API applies the style default.
  if (typeof prefs.decimalPlaces === 'number') {
    body.decimalPlaces = prefs.decimalPlaces;
  }
  return body;
}

type StoredStyles = { fallback?: string; projects?: Record<string, string> };

function readStyles(): StoredStyles {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STYLE_KEY);
    return raw ? (JSON.parse(raw) as StoredStyles) : {};
  } catch {
    return {};
  }
}

/** The academic style for a project. APA 7 until someone picks another. */
export function loadOutputStyle(projectId?: string | null): OutputStyleId {
  const stored = readStyles();
  const own = projectId ? stored.projects?.[projectId] : undefined;
  return resolveOutputStyleId(own) ?? resolveOutputStyleId(stored.fallback) ?? DEFAULT_OUTPUT_STYLE;
}

/**
 * The style a person picked for a project (or for every project), or null when none was picked.
 * `loadOutputStyle` reads APA 7 then; the assistant must not treat that default as a request.
 */
export function chosenOutputStyle(projectId?: string | null): OutputStyleId | null {
  const stored = readStyles();
  const own = projectId ? stored.projects?.[projectId] : undefined;
  return resolveOutputStyleId(own) ?? resolveOutputStyleId(stored.fallback) ?? null;
}

/** Make a style the default for a project (or for every project when none is named). */
export function saveOutputStyle(style: OutputStyleId, projectId?: string | null): void {
  if (typeof window === 'undefined') return;
  const stored = readStyles();
  const next: StoredStyles = projectId
    ? { ...stored, projects: { ...(stored.projects ?? {}), [projectId]: style } }
    : { ...stored, fallback: style };
  window.localStorage.setItem(STYLE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(OUTPUT_PREFERENCES_EVENT));
}

/** Save a project's style here and on the project, so it follows the person to another device. */
export function saveProjectOutputStyle(style: OutputStyleId, projectId?: string | null): void {
  saveOutputStyle(style, projectId);
  if (!projectId || typeof fetch === 'undefined') return;
  void import('@/lib/flow-api')
    .then(({ flowJson }) =>
      flowJson(`/api/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({ output_style: style }),
      })
    )
    .catch(() => undefined);
}

/** Adopt the style the project carries on the server, once it has loaded. */
export function adoptProjectOutputStyle(projectId: string, serverStyle: unknown): void {
  const id = resolveOutputStyleId(serverStyle);
  if (!id || typeof window === 'undefined') return;
  const stored = readStyles();
  const own = resolveOutputStyleId(stored.projects?.[projectId]);
  // A project that never chose a style reads APA 7 from the server; keep a local choice over it.
  if (own === id || (id === DEFAULT_OUTPUT_STYLE && own)) return;
  saveOutputStyle(id, projectId);
}

/** The project the person is looking at, from the address, for screens that have no project prop. */
export function projectIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  return window.location.pathname.match(/\/flow\/p\/([^/]+)/)?.[1] ?? null;
}

type StoredResultDecimals = Record<string, number | null>;

function readResultDecimals(): StoredResultDecimals {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RESULT_DECIMALS_KEY);
    return raw ? (JSON.parse(raw) as StoredResultDecimals) : {};
  } catch {
    return {};
  }
}

/**
 * Decimal places saved for one result. `null` means follow the style; `undefined` means
 * nothing was saved for this run yet.
 */
export function loadResultDecimals(runId?: string | null): number | null | undefined {
  if (!runId || typeof window === 'undefined') return undefined;
  const stored = readResultDecimals();
  if (!Object.prototype.hasOwnProperty.call(stored, runId)) return undefined;
  const value = stored[runId];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(6, Math.round(value)));
  }
  return null;
}

/** Remember the decimals chosen on a card or in the export dialog for that result. */
export function saveResultDecimals(runId: string | null | undefined, places: number | null): void {
  if (!runId || typeof window === 'undefined') return;
  const stored = readResultDecimals();
  stored[runId] = typeof places === 'number' ? Math.max(0, Math.min(6, Math.round(places))) : null;
  window.localStorage.setItem(RESULT_DECIMALS_KEY, JSON.stringify(stored));
  window.dispatchEvent(new Event(OUTPUT_PREFERENCES_EVENT));
}
