/** Tables significance options (Paper 9b). Labels only — never codes in UI copy. */

export type SigShowAs = 'letters' | 'arrows' | 'off';
export type SigConfidence = 90 | 95 | 99;
export type SigMcc = 'none' | 'bonferroni' | 'fdr';
export type SigMeansPostHoc = 'tukey' | 'fisher_lsd' | 'dunnett' | 'duncan' | 'snk';
export type SigTail = 'two_tailed' | 'one_tailed';
export type SigVarianceFormula = 'sample' | 'population';
export type SigWeightMethod = 'q_taylor_srs' | 'q_kish_ess' | 'typed_deff' | 'q_unweighted_n';
export type SigPreset = '' | 'spss' | 'quantum' | 'survey_reporter';

export type TableSignificanceSettings = {
  showAs: SigShowAs;
  confidence: SigConfidence;
  multipleComparison: SigMcc;
  meansPostHoc: SigMeansPostHoc;
  dunnettControl: string;
  asProjectDefault: boolean;
  tail: SigTail;
  rowComparisons: boolean;
  compareColumnIds: string[];
  comparePairs: [string, string][];
  includeNet: boolean;
  cellVsRest: boolean;
  combinedPValues: boolean;
  finitePopulation: string;
  varianceFormula: SigVarianceFormula;
  minTestBase: string;
  besselMeans: boolean;
  equalVarianceBase: string;
  twoLetterLevels: boolean;
  untestedSymbol: string;
  weightMethod: SigWeightMethod;
  typedDesignEffect: string;
  testingPreset: SigPreset;
};

export const DEFAULT_TABLE_SIGNIFICANCE: TableSignificanceSettings = {
  showAs: 'letters',
  confidence: 95,
  // Displayr column comparisons default to no MCC (Q defaults to FDR).
  multipleComparison: 'none',
  meansPostHoc: 'tukey',
  dunnettControl: '',
  asProjectDefault: false,
  tail: 'two_tailed',
  rowComparisons: false,
  compareColumnIds: [],
  comparePairs: [],
  includeNet: false,
  cellVsRest: false,
  combinedPValues: false,
  finitePopulation: '',
  varianceFormula: 'sample',
  minTestBase: '',
  besselMeans: true,
  equalVarianceBase: '',
  twoLetterLevels: true,
  untestedSymbol: '',
  weightMethod: 'q_taylor_srs',
  typedDesignEffect: '',
  testingPreset: '',
};

export const MCC_OPTIONS: { value: SigMcc; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'bonferroni', label: 'Bonferroni' },
  { value: 'fdr', label: 'False discovery rate' },
];

export const MEANS_POST_HOC_OPTIONS: { value: SigMeansPostHoc; label: string }[] = [
  { value: 'tukey', label: 'Tukey HSD' },
  { value: 'fisher_lsd', label: 'Fisher LSD' },
  { value: 'dunnett', label: 'Dunnett (vs a control)' },
  { value: 'duncan', label: 'Duncan' },
  { value: 'snk', label: 'SNK' },
];

const STORAGE_PREFIX = 'tensr-table-significance:';

export function alphaFromConfidence(confidence: SigConfidence): number {
  if (confidence === 90) return 0.1;
  if (confidence === 99) return 0.01;
  return 0.05;
}

export function confidenceFromAlpha(alpha: unknown): SigConfidence {
  const value = typeof alpha === 'number' ? alpha : Number(alpha);
  if (value === 0.1) return 90;
  if (value === 0.01) return 99;
  return 95;
}

export function showAsFromDisplay(display: unknown, comparisonType?: unknown): SigShowAs {
  const shown = String(display || '')
    .trim()
    .toLowerCase();
  if (!shown || shown === 'none') return 'off';
  if (shown === 'cell_comparisons' || shown === 'arrows') return 'arrows';
  if (
    String(comparisonType || '')
      .trim()
      .toLowerCase() === 'subgroup_vs_total' &&
    shown !== 'column_letters'
  ) {
    return 'arrows';
  }
  return 'letters';
}

export function displayFromShowAs(
  showAs: SigShowAs
): 'column_letters' | 'cell_comparisons' | 'none' {
  if (showAs === 'off') return 'none';
  if (showAs === 'arrows') return 'cell_comparisons';
  return 'column_letters';
}

export function comparisonTypeFromShowAs(
  showAs: SigShowAs
): 'column_pair' | 'subgroup_vs_total' | 'cell_vs_row_complement' {
  if (showAs === 'arrows') return 'subgroup_vs_total';
  // Letters keep pairwise column tests (engine still runs them for letter placement).
  return 'cell_vs_row_complement';
}

export function mccLabel(method: SigMcc): string {
  if (method === 'bonferroni') return 'Bonferroni';
  if (method === 'fdr') return 'False discovery rate';
  return 'None';
}

export function meansPostHocLabel(method: SigMeansPostHoc): string {
  return MEANS_POST_HOC_OPTIONS.find(option => option.value === method)?.label || 'Tukey HSD';
}

/** Toolbar chip: "Significance · 95% letters". */
export function significanceToolbarLabel(settings: TableSignificanceSettings): string {
  if (settings.showAs === 'off') return 'Significance · Off';
  if (settings.showAs === 'arrows') {
    return `Significance · ${settings.confidence}% arrows`;
  }
  return `Significance · ${settings.confidence}% letters`;
}

export function significanceRequestFields(
  settings: TableSignificanceSettings
): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    significance_display: displayFromShowAs(settings.showAs),
    significance_alpha: alphaFromConfidence(settings.confidence),
    multiple_comparison: settings.multipleComparison,
    comparison_type: comparisonTypeFromShowAs(settings.showAs),
    means_post_hoc: settings.meansPostHoc,
  };
  if (settings.meansPostHoc === 'dunnett' && settings.dunnettControl.trim()) {
    fields.post_hoc_control = settings.dunnettControl.trim();
  }
  fields.significance_tail = settings.tail;
  fields.row_comparisons = settings.rowComparisons;
  fields.compare_column_ids = settings.compareColumnIds;
  fields.compare_pairs = settings.comparePairs;
  fields.include_net_in_comparisons = settings.includeNet;
  fields.cell_vs_rest = settings.cellVsRest;
  fields.combined_p_values = settings.combinedPValues;
  fields.variance_formula = settings.varianceFormula;
  fields.letter_levels = settings.twoLetterLevels ? 2 : 1;
  if (settings.finitePopulation.trim())
    fields.finite_population = Number(settings.finitePopulation);
  if (settings.minTestBase.trim()) fields.min_test_base = Number(settings.minTestBase);
  if (settings.equalVarianceBase.trim()) {
    fields.equal_variance_base = Number(settings.equalVarianceBase);
  }
  if (settings.untestedSymbol.trim()) fields.untested_symbol = settings.untestedSymbol.trim();
  if (settings.testingPreset) fields.testing_preset = settings.testingPreset;
  const varianceMode =
    settings.weightMethod === 'typed_deff' ? 'q_taylor_srs' : settings.weightMethod;
  const extraDeff =
    settings.weightMethod === 'typed_deff' && settings.typedDesignEffect.trim()
      ? Number(settings.typedDesignEffect)
      : 1;
  fields.convention = {
    variance_mode: varianceMode,
    extra_deff: extraDeff,
    bessel_means: settings.besselMeans,
  };
  return fields;
}

export function settingsFromSpec(
  spec: Record<string, unknown> | null | undefined,
  fallback: TableSignificanceSettings = DEFAULT_TABLE_SIGNIFICANCE
): TableSignificanceSettings {
  if (!spec || typeof spec !== 'object') return { ...fallback };
  const means = String(spec.means_post_hoc || fallback.meansPostHoc).toLowerCase();
  const mcc = String(spec.multiple_comparison || fallback.multipleComparison).toLowerCase();
  return {
    showAs: showAsFromDisplay(spec.significance_display, spec.comparison_type),
    confidence: confidenceFromAlpha(
      spec.significance_alpha ?? alphaFromConfidence(fallback.confidence)
    ),
    multipleComparison: (['none', 'bonferroni', 'fdr'].includes(mcc)
      ? mcc
      : fallback.multipleComparison) as SigMcc,
    meansPostHoc: (['tukey', 'fisher_lsd', 'dunnett', 'duncan', 'snk'].includes(means)
      ? means
      : fallback.meansPostHoc) as SigMeansPostHoc,
    dunnettControl: String(spec.post_hoc_control || fallback.dunnettControl || ''),
    asProjectDefault: fallback.asProjectDefault,
    tail: spec.significance_tail === 'one_tailed' ? 'one_tailed' : fallback.tail,
    rowComparisons: Boolean(spec.row_comparisons),
    compareColumnIds: Array.isArray(spec.compare_column_ids)
      ? spec.compare_column_ids.map(String)
      : [],
    comparePairs: Array.isArray(spec.compare_pairs)
      ? spec.compare_pairs
          .filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length >= 2)
          .map(pair => [String(pair[0]), String(pair[1])] as [string, string])
      : [],
    includeNet: Boolean(spec.include_net_in_comparisons),
    cellVsRest: Boolean(spec.cell_vs_rest),
    combinedPValues: Boolean(spec.combined_p_values),
    finitePopulation:
      spec.finite_population == null || spec.finite_population === ''
        ? ''
        : String(spec.finite_population),
    varianceFormula: spec.variance_formula === 'population' ? 'population' : 'sample',
    minTestBase: spec.min_test_base ? String(spec.min_test_base) : '',
    besselMeans:
      spec.convention && typeof spec.convention === 'object'
        ? (spec.convention as { bessel_means?: boolean }).bessel_means !== false
        : fallback.besselMeans,
    equalVarianceBase: spec.equal_variance_base ? String(spec.equal_variance_base) : '',
    twoLetterLevels: spec.letter_levels == null ? true : Number(spec.letter_levels) >= 2,
    untestedSymbol: String(spec.untested_symbol || ''),
    weightMethod: weightMethodFromSpec(spec, fallback.weightMethod),
    typedDesignEffect: typedDeffFromSpec(spec),
    testingPreset:
      spec.testing_preset === 'spss' ||
      spec.testing_preset === 'quantum' ||
      spec.testing_preset === 'survey_reporter'
        ? spec.testing_preset
        : '',
  };
}

function weightMethodFromSpec(
  spec: Record<string, unknown>,
  fallback: SigWeightMethod
): SigWeightMethod {
  const convention =
    spec.convention && typeof spec.convention === 'object'
      ? (spec.convention as { variance_mode?: string; extra_deff?: number })
      : null;
  if (convention?.extra_deff != null && Number(convention.extra_deff) !== 1) return 'typed_deff';
  const mode = String(convention?.variance_mode || '');
  if (mode === 'q_kish_ess' || mode === 'q_unweighted_n' || mode === 'q_taylor_srs') return mode;
  return fallback;
}

function typedDeffFromSpec(spec: Record<string, unknown>): string {
  const convention =
    spec.convention && typeof spec.convention === 'object'
      ? (spec.convention as { extra_deff?: number })
      : null;
  if (convention?.extra_deff == null || Number(convention.extra_deff) === 1) return '';
  return String(convention.extra_deff);
}

export function loadProjectSignificance(
  projectId: string | undefined
): TableSignificanceSettings | null {
  if (!projectId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${projectId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TableSignificanceSettings>;
    return {
      ...DEFAULT_TABLE_SIGNIFICANCE,
      ...parsed,
      showAs:
        parsed.showAs === 'letters' || parsed.showAs === 'arrows' || parsed.showAs === 'off'
          ? parsed.showAs
          : DEFAULT_TABLE_SIGNIFICANCE.showAs,
      confidence:
        parsed.confidence === 90 || parsed.confidence === 95 || parsed.confidence === 99
          ? parsed.confidence
          : DEFAULT_TABLE_SIGNIFICANCE.confidence,
      multipleComparison:
        parsed.multipleComparison === 'none' ||
        parsed.multipleComparison === 'bonferroni' ||
        parsed.multipleComparison === 'fdr'
          ? parsed.multipleComparison
          : DEFAULT_TABLE_SIGNIFICANCE.multipleComparison,
      meansPostHoc:
        parsed.meansPostHoc &&
        ['tukey', 'fisher_lsd', 'dunnett', 'duncan', 'snk'].includes(parsed.meansPostHoc)
          ? parsed.meansPostHoc
          : DEFAULT_TABLE_SIGNIFICANCE.meansPostHoc,
      dunnettControl: typeof parsed.dunnettControl === 'string' ? parsed.dunnettControl : '',
      asProjectDefault: true,
    };
  } catch {
    return null;
  }
}

export function saveProjectSignificance(
  projectId: string | undefined,
  settings: TableSignificanceSettings
): void {
  if (!projectId || typeof window === 'undefined') return;
  window.localStorage.setItem(
    `${STORAGE_PREFIX}${projectId}`,
    JSON.stringify({ ...settings, asProjectDefault: true })
  );
}

export function clearProjectSignificance(projectId: string | undefined): void {
  if (!projectId || typeof window === 'undefined') return;
  window.localStorage.removeItem(`${STORAGE_PREFIX}${projectId}`);
}

type SigTest = {
  stub_row_id?: string;
  left?: string;
  right?: string;
  significant?: boolean;
  p_adjusted?: number | null;
};

type SigCell = {
  banner_id?: string;
  percent?: number | null;
  mean?: number | null;
};

/** ↑ / ↓ when the cell differs from the total (arrows mode). */
export function arrowForCell(
  book: Record<string, unknown> | null | undefined,
  rowId: string,
  bannerId: string
): '' | '↑' | '↓' {
  if (!book || bannerId === 'total') return '';
  const previousWave =
    String((book.significance_pairs as { mode?: string } | undefined)?.mode || '') ===
    'previous_wave';
  if (
    !previousWave &&
    showAsFromDisplay(
      book.significance_display,
      (book.spec as { comparison_type?: string } | undefined)?.comparison_type
    ) !== 'arrows'
  ) {
    return '';
  }
  if (String(book.significance_display || '') === 'none') return '';
  const testsBlock = book.tests;
  const items: SigTest[] = Array.isArray(testsBlock)
    ? (testsBlock as SigTest[])
    : Array.isArray((testsBlock as { items?: SigTest[] } | undefined)?.items)
      ? (testsBlock as { items: SigTest[] }).items
      : Array.isArray(book.cell_comparisons)
        ? (book.cell_comparisons as SigTest[])
        : [];
  const hit = items.find(test => {
    if (test.stub_row_id !== rowId || test.significant !== true) return false;
    if (previousWave) {
      // The later wave carries the arrow. Pair order is previous, then current.
      return test.right === bannerId && Boolean(test.left) && test.left !== 'total';
    }
    return test.left === bannerId && (test.right === 'total' || test.right == null);
  });
  if (!hit) return '';
  const rows = (book.rows as { id?: string; cells?: SigCell[] }[]) || [];
  const row = rows.find(item => item.id === rowId);
  const cell = (row?.cells || []).find(item => item.banner_id === bannerId);
  const baselineId = previousWave ? String(hit.left || '') : 'total';
  const baseline = (row?.cells || []).find(item => item.banner_id === baselineId);
  const cellLevel =
    typeof cell?.mean === 'number'
      ? cell.mean
      : typeof cell?.percent === 'number'
        ? cell.percent
        : null;
  const baselineLevel =
    typeof baseline?.mean === 'number'
      ? baseline.mean
      : typeof baseline?.percent === 'number'
        ? baseline.percent
        : null;
  if (cellLevel == null || baselineLevel == null) return '↑';
  if (cellLevel === baselineLevel) return '↑';
  return cellLevel > baselineLevel ? '↑' : '↓';
}

/** Stricter uppercase cutoff for a two-level letter display (matches API defaults). */
export function stricterLetterConfidence(confidence: SigConfidence): SigConfidence {
  if (confidence === 90) return 95;
  if (confidence === 99) return 99;
  return 99;
}

/** Footnote key when lowercase and uppercase letters both appear (TEN-40). */
export function letterCaseKeyLine(
  book: Record<string, unknown> | null | undefined,
  confidence: SigConfidence
): string {
  const levelsRaw =
    typeof book?.letter_levels === 'number'
      ? book.letter_levels
      : typeof (book?.spec as { letter_levels?: number } | undefined)?.letter_levels === 'number'
        ? (book?.spec as { letter_levels: number }).letter_levels
        : 2;
  if (levelsRaw <= 1) return '';
  const upperRaw =
    typeof book?.letter_upper_alpha === 'number'
      ? book.letter_upper_alpha
      : typeof (book?.spec as { letter_upper_alpha?: number } | undefined)?.letter_upper_alpha ===
          'number'
        ? (book?.spec as { letter_upper_alpha: number }).letter_upper_alpha
        : null;
  const upperConfidence =
    upperRaw != null ? confidenceFromAlpha(upperRaw) : stricterLetterConfidence(confidence);
  if (upperConfidence === confidence) {
    return `Letters mark a difference at ${confidence}%.`;
  }
  return `Lowercase letters mark a difference at ${confidence}%; uppercase at ${upperConfidence}%.`;
}

/** Footnote line matching the 9b artboard tone. */
export function significanceFootnoteLine(
  book: Record<string, unknown> | null | undefined,
  settings?: TableSignificanceSettings | null
): string {
  if (!book) return '';
  const showAs =
    settings?.showAs ??
    showAsFromDisplay(
      book.significance_display,
      (book.spec as { comparison_type?: string } | undefined)?.comparison_type
    );
  const namedEarly = String(book.letter_test || '').trim();
  const pairedEarly =
    Boolean(book.paired_within_items) || namedEarly.toLowerCase().startsWith('paired');
  const alpha =
    settings != null
      ? alphaFromConfidence(settings.confidence)
      : typeof book.significance_alpha === 'number'
        ? book.significance_alpha
        : typeof (book.spec as { significance_alpha?: number } | undefined)?.significance_alpha ===
            'number'
          ? (book.spec as { significance_alpha: number }).significance_alpha
          : 0.05;
  const confidence = confidenceFromAlpha(alpha);
  // Paired item tables always name McNemar, even when column-letter chrome is off
  // or no lettered cell survived (TEN-190).
  if (showAs === 'off' && !pairedEarly) return '';
  const mccRaw = String(
    settings?.multipleComparison ||
      (book.tests as { mcc?: { default?: string } } | undefined)?.mcc?.default ||
      book.mcc ||
      (book.spec as { multiple_comparison?: string } | undefined)?.multiple_comparison ||
      'fdr'
  ).toLowerCase();
  const mcc = (['none', 'bonferroni', 'fdr'].includes(mccRaw) ? mccRaw : 'fdr') as SigMcc;
  const meansRaw = String(
    settings?.meansPostHoc ||
      book.means_post_hoc ||
      (book.spec as { means_post_hoc?: string } | undefined)?.means_post_hoc ||
      'tukey'
  ).toLowerCase();
  const means = (
    ['tukey', 'fisher_lsd', 'dunnett', 'duncan', 'snk'].includes(meansRaw) ? meansRaw : 'tukey'
  ) as SigMeansPostHoc;
  const columns = ((book.banner_columns as { id?: string }[]) || []).filter(
    column => column.id && column.id !== 'total'
  ).length;
  const previousWaveEarly =
    String((book.significance_pairs as { mode?: string } | undefined)?.mode || '') ===
      'previous_wave' ||
    /previous wave/i.test(namedEarly) ||
    /kish effective base/i.test(namedEarly);
  // Wave arrows compare with the previous wave, not the total.
  if (previousWaveEarly && !pairedEarly && (showAs === 'arrows' || showAs === 'letters')) {
    if (namedEarly) return namedEarly;
    return `Arrows: higher or lower than the previous wave at ${confidence}%`;
  }
  // Arrows vs total always describe the chosen confidence — never a stale McNemar line.
  if (showAs === 'arrows' && !pairedEarly) {
    const correction =
      mcc === 'none'
        ? ''
        : mcc === 'bonferroni'
          ? `, Bonferroni-corrected${columns ? ` across ${columns} columns` : ''}`
          : ', FDR-corrected';
    return `Arrows: higher or lower than the total at ${confidence}%${correction}`;
  }
  const named = namedEarly;
  if (pairedEarly) {
    // Rebuild from the live confidence so a hard-coded engine string cannot drift.
    return `Paired McNemar test at ${confidence}%. A letter marks a value significantly higher than that column.`;
  }
  const previousWave =
    String((book.significance_pairs as { mode?: string } | undefined)?.mode || '') ===
      'previous_wave' ||
    /previous wave/i.test(namedEarly) ||
    /kish effective base/i.test(namedEarly);
  // Engine already names independent wave tests + Kish base (TEN-150) — keep that line.
  if (previousWave && namedEarly) {
    return namedEarly;
  }
  // Prefer the engine letter_test when it already explains lowercase vs uppercase (TEN-40),
  // or when it names a row test or a test against the rest of the row (TEN-165).
  if (
    named &&
    (/lowercase letters mark/i.test(named) ||
      /row proportions test/i.test(named) ||
      /against the rest of the row/i.test(named))
  ) {
    return named;
  }
  const correction =
    mcc === 'none'
      ? ''
      : mcc === 'bonferroni'
        ? `, Bonferroni-corrected${columns ? ` across ${columns} columns` : ''}`
        : ', FDR-corrected';
  const caseKey = letterCaseKeyLine(book, confidence);
  if (caseKey) {
    const meansBit = ` · Means: ${meansPostHocLabel(means)}`;
    const mccBit =
      correction && mcc !== 'none'
        ? mcc === 'bonferroni'
          ? `, Bonferroni-corrected${columns ? ` across ${columns} columns` : ''}`
          : ', FDR-corrected'
        : '';
    return `${caseKey.replace(/\.$/, '')}${mccBit}. A letter marks a value significantly higher than that column${meansBit}`;
  }
  return `Letters: higher than that column at ${confidence}%${correction} · Means: ${meansPostHocLabel(means)}`;
}
