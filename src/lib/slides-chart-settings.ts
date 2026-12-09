/** Slides chart type + palette that export to native PowerPoint charts. */

import { CHART_COLOURBLIND_SAFE } from '@/lib/chart-theme';

/** PPTX-backed kinds (labels for authors; aliases match export_office). */
export const SLIDES_CHART_TYPES = [
  { id: '', label: 'Auto' },
  { id: 'bar', label: 'Bar' },
  { id: 'column', label: 'Column' },
  { id: 'sorted_bar', label: 'Ranked' },
  { id: 'stacked_bar', label: 'Stacked' },
  { id: 'pyramid', label: 'Pyramid' },
] as const;

export type SlidesChartTypeId = (typeof SLIDES_CHART_TYPES)[number]['id'];

const CHART_TYPE_ALIASES: Record<string, string> = {
  bar: 'bar',
  horizontal: 'bar',
  horizontal_bar: 'bar',
  column: 'column',
  clustered_column: 'column',
  vertical: 'column',
  sorted_bar: 'sorted_bar',
  ranked: 'sorted_bar',
  sorted: 'sorted_bar',
  stacked_bar: 'stacked_bar',
  stacked: 'stacked_bar',
  mean_bar: 'mean_bar',
  mean: 'mean_bar',
  pyramid: 'pyramid',
  data_pyramid: 'pyramid',
  population_pyramid: 'pyramid',
  age_pyramid: 'pyramid',
};

export type SlidesChartPaletteMode = 'theme' | 'colourblind' | 'custom';

/** Okabe–Ito when the author picks Colourblind-safe on a Slides chart. */
export const SLIDES_COLOURBLIND_PALETTE = [...CHART_COLOURBLIND_SAFE];

export function normalizeSlidesChartType(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!key || key === 'auto' || key === 'default') return null;
  return CHART_TYPE_ALIASES[key] || null;
}

export function normalizeSlidesChartPalette(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const item of raw) {
    const hex = String(item || '')
      .trim()
      .replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(hex)) out.push(`#${hex.toUpperCase()}`);
  }
  return out.length ? out : null;
}

export function slidesChartPaletteMode(
  palette: string[] | null | undefined
): Exclude<SlidesChartPaletteMode, 'custom'> | 'custom' {
  if (!palette || !palette.length) return 'theme';
  const normalised = palette.map(c => c.replace(/^#/, '').toUpperCase());
  const colourblind = SLIDES_COLOURBLIND_PALETTE.map(c => c.replace(/^#/, '').toUpperCase());
  if (
    normalised.length === colourblind.length &&
    normalised.every((hex, index) => hex === colourblind[index])
  ) {
    return 'colourblind';
  }
  return 'custom';
}

export function slidesChartTypeLabel(type: string | null | undefined): string {
  const id = normalizeSlidesChartType(type) || '';
  return SLIDES_CHART_TYPES.find(option => option.id === id)?.label || 'Auto';
}
