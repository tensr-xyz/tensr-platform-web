/**
 * Persist Tables chart-view styling across reload (TEN-146 C7).
 * Keyed by the table run / spec id so each table keeps its own choices.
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

function storageKey(id: string): string {
  return `${PREFIX}${id}`;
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

/** Pure merge used by tests and the UI: stored values fill gaps, live overrides win. */
export function mergeChartViewSettings(
  stored: ChartViewSettings | null | undefined,
  live: ChartViewSettings
): ChartViewSettings {
  return { ...(stored || {}), ...live };
}
