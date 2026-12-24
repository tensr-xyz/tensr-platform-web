/** TEN-196 C1 — project house table settings (testing, decimals, styles, label text, rules). */

import {
  DEFAULT_TABLE_SIGNIFICANCE,
  type SigConfidence,
  type SigMcc,
  type SigMeansPostHoc,
  type SigShowAs,
  type TableSignificanceSettings,
} from '@/lib/table-significance';
import { normalizeTableStyle, type TableStyle } from '@/lib/table-presentation';

export type ProjectTableSettings = {
  testing?: {
    show_as?: SigShowAs;
    confidence?: SigConfidence;
    multiple_comparison?: SigMcc;
    means_post_hoc?: SigMeansPostHoc;
    post_hoc_control?: string;
  };
  decimals?: {
    decimal_places?: number;
    by_statistic?: Record<string, number>;
  };
  table_style?: Partial<TableStyle> | Record<string, unknown>;
  label_text?: {
    text_for_missing?: string;
    text_for_small?: { value?: number; text?: string; statistic?: string };
  };
  rules?: Array<Record<string, unknown>>;
};

export function normalizeProjectTableSettings(raw: unknown): ProjectTableSettings {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: ProjectTableSettings = {};
  const testing = src.testing;
  if (testing && typeof testing === 'object') {
    const t = testing as Record<string, unknown>;
    const show = String(t.show_as || t.showAs || '').toLowerCase();
    const confidence = Number(t.confidence);
    const mcc = String(t.multiple_comparison || t.multipleComparison || 'none').toLowerCase();
    const post = String(t.means_post_hoc || t.meansPostHoc || 'tukey').toLowerCase();
    out.testing = {
      show_as:
        show === 'letters' || show === 'arrows' || show === 'off'
          ? show
          : DEFAULT_TABLE_SIGNIFICANCE.showAs,
      confidence:
        confidence === 90 || confidence === 95 || confidence === 99
          ? (confidence as SigConfidence)
          : DEFAULT_TABLE_SIGNIFICANCE.confidence,
      multiple_comparison: (['none', 'bonferroni', 'fdr'].includes(mcc) ? mcc : 'none') as SigMcc,
      means_post_hoc: (['tukey', 'fisher_lsd', 'dunnett', 'duncan', 'snk'].includes(post)
        ? post
        : 'tukey') as SigMeansPostHoc,
      post_hoc_control: typeof t.post_hoc_control === 'string' ? t.post_hoc_control : '',
    };
  }
  const decimals = src.decimals;
  if (decimals && typeof decimals === 'object') {
    const d = decimals as Record<string, unknown>;
    const places = d.decimal_places ?? d.decimalPlaces;
    const next: ProjectTableSettings['decimals'] = {};
    if (typeof places === 'number' && Number.isFinite(places)) {
      next.decimal_places = Math.max(0, Math.min(6, Math.round(places)));
    }
    if (d.by_statistic && typeof d.by_statistic === 'object') {
      next.by_statistic = Object.fromEntries(
        Object.entries(d.by_statistic as Record<string, unknown>)
          .filter(([, v]) => typeof v === 'number')
          .map(([k, v]) => [k, Math.max(0, Math.min(6, Math.round(v as number)))])
      );
    }
    if (next.decimal_places != null || next.by_statistic) out.decimals = next;
  } else if (typeof decimals === 'number' && Number.isFinite(decimals)) {
    out.decimals = { decimal_places: Math.max(0, Math.min(6, Math.round(decimals))) };
  }
  if (src.table_style && typeof src.table_style === 'object') {
    out.table_style = normalizeTableStyle(src.table_style);
  }
  if (src.label_text && typeof src.label_text === 'object') {
    out.label_text = src.label_text as ProjectTableSettings['label_text'];
  }
  if (Array.isArray(src.rules) && src.rules.length) {
    out.rules = src.rules.filter(row => row && typeof row === 'object') as Array<
      Record<string, unknown>
    >;
  }
  return out;
}

/** Tables significance state from a project's saved house testing settings. */
export function significanceFromTableSettings(
  settings: ProjectTableSettings | null | undefined
): TableSignificanceSettings | null {
  const testing = settings?.testing;
  if (!testing) return null;
  return {
    ...DEFAULT_TABLE_SIGNIFICANCE,
    showAs: testing.show_as || DEFAULT_TABLE_SIGNIFICANCE.showAs,
    confidence: testing.confidence || DEFAULT_TABLE_SIGNIFICANCE.confidence,
    multipleComparison:
      testing.multiple_comparison || DEFAULT_TABLE_SIGNIFICANCE.multipleComparison,
    meansPostHoc: testing.means_post_hoc || DEFAULT_TABLE_SIGNIFICANCE.meansPostHoc,
    dunnettControl: testing.post_hoc_control || '',
    asProjectDefault: true,
  };
}

/** Decimal places the Tables toolbar should show. */
export function digitsFromTableSettings(
  settings: ProjectTableSettings | null | undefined,
  fallback = 0
): number {
  const places = settings?.decimals?.decimal_places;
  if (typeof places === 'number' && Number.isFinite(places)) {
    return Math.max(0, Math.min(6, Math.round(places)));
  }
  return fallback;
}

/** Body fragment to PATCH when Tables saves house testing. */
export function tableSettingsPatchFromSignificance(settings: TableSignificanceSettings): {
  table_settings: ProjectTableSettings;
} {
  return {
    table_settings: {
      testing: {
        show_as: settings.showAs,
        confidence: settings.confidence,
        multiple_comparison: settings.multipleComparison,
        means_post_hoc: settings.meansPostHoc,
        post_hoc_control: settings.dunnettControl || '',
      },
    },
  };
}

/** Body fragment to PATCH when Tables changes the decimal toolbar. */
export function tableSettingsPatchFromDigits(digits: number): {
  table_settings: ProjectTableSettings;
} {
  return {
    table_settings: {
      decimals: { decimal_places: Math.max(0, Math.min(6, Math.round(digits))) },
    },
  };
}

/** Labels shown on the Save as template Keep list for C1 parts. */
export const TABLE_SETTINGS_KEEP_LABELS = [
  'Testing settings',
  'Decimals',
  'Table styles',
  'Label text',
  'Rules',
] as const;

export function keepListNamesC1Settings(
  parts: Array<{ label?: string }> | null | undefined
): boolean {
  const labels = new Set((parts || []).map(part => String(part.label || '').trim()));
  return TABLE_SETTINGS_KEEP_LABELS.every(label => labels.has(label));
}
