/**
 * Persist Tables chart-view styling across reload (TEN-146 C7).
 * Keyed by the saved table spec so a new run_id on save or reload keeps the choices.
 */

import type { BannerConditionalColour } from '@/lib/chart-banner-axis-settings';
import type { BannerErrorBarMode, BannerTrendMode } from '@/lib/chart-banner-overlays';
import type { ChartDataLabelDecimals, ChartDataLabelPosition } from '@/lib/chart-data-labels';

export type ChartViewSettings = {
  /** Tables chart type, kept across reload with the other view choices. */
  chartKind?: string;
  dataLabels?: boolean | null;
  labelPosition?: ChartDataLabelPosition;
  labelDecimals?: ChartDataLabelDecimals;
  annotation?: string;
  pinnedNotes?: { label: string; text: string }[];
  legend?: boolean;
  sort?: 'table' | 'desc' | 'asc';
  title?: string;
  answersTitle?: string;
  valuesTitle?: string;
  errorBars?: BannerErrorBarMode;
  trendLine?: BannerTrendMode;
  secondaryY?: boolean;
  endPointLabels?: boolean;
  conditionalColour?: BannerConditionalColour;
};

const PREFIX = 'tensr-chart-view:';
/** Project-wide chart style. A new chart with no saved view of its own uses this. */
export const CHART_DEFAULT_KEY = 'default-style';

function storageKey(id: string): string {
  return `${PREFIX}${id}`;
}

/**
 * Stable chart-settings key. A table open or Save table mints a new run_id;
 * the spec id does not change, so labels and the annotation survive reload.
 */
export function chartViewSettingsKey(input: {
  specId?: string | null;
  runId?: string | null;
}): string | undefined {
  const spec = String(input.specId || '').trim();
  if (spec) return `table:${spec}`;
  const run = String(input.runId || '').trim();
  return run || undefined;
}

export function loadChartViewSettings(id: string | null | undefined): ChartViewSettings | null {
  const key = String(id || '').trim();
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChartViewSettings;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveChartViewSettings(
  id: string | null | undefined,
  settings: ChartViewSettings
): void {
  const key = String(id || '').trim();
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(settings));
  } catch {
    // Quota / private mode — styling still works for the session.
  }
}

export function loadDefaultChartStyle(): ChartViewSettings | null {
  return loadChartViewSettings(CHART_DEFAULT_KEY);
}

export function saveDefaultChartStyle(settings: ChartViewSettings): void {
  saveChartViewSettings(CHART_DEFAULT_KEY, settings);
}

/** Pure merge used by tests and the UI: stored values fill gaps, live overrides win. */
export function mergeChartViewSettings(
  stored: ChartViewSettings | null | undefined,
  live: ChartViewSettings
): ChartViewSettings {
  return { ...(stored || {}), ...live };
}
