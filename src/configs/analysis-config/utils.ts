import { analysisSearchBlob, type AnalysisKey } from '@/lib/analysis-definitions';
import { CHOICE_MODELLING_MENU_NAMES, choiceModellingEnabled } from '@/lib/feature-flags';
import { ANALYSIS_COMPONENTS, MENU_ITEMS } from './index';
import { COMING_SOON_SECTIONS, PALETTE_CATALOG } from './palette-catalog';
import { PRODUCTION_ANALYSIS_LABELS } from './production-menu';
import { getMenuItemComponent, isDialogMenuItem } from './menu-registry';

export interface AnalysisItem {
  name: string;
  category: string;
  section: string;
  analysisKey?: AnalysisKey;
  component: ReturnType<typeof getMenuItemComponent> | undefined;
  searchBlob?: string;
  hint?: string;
}

const PALETTE_HINTS: Record<string, string> = {
  'Merge Datasets':
    'Stack or append rows from another file, or join on a key. Use this to stack or append.',
  'Fuse Waves':
    'Stack waves of one survey and keep which wave each row came from. Use this for waves, not a key join.',
  'Fuse Datasets':
    'Join files on a respondent key. Use this when the same people are in more than one file.',
  'Pivot table':
    'Excel-style pivot of counts, sums, means, and percents. Same weights and letters as a banner.',
  Conjoint:
    'Choice-based conjoint. CBC, MNL, or individual utilities, with part-worths and willingness to pay.',
  'Full survey analysis':
    'One run: data check, tables of the key questions by your groups, open-end codes and a draft Report.',
  MaxDiff: 'Best-worst design and scores: counts, logit, and 0-100 rescaled scores.',
};

export const DATA_TAB_VALUE = 'data';
export const PLUGINS_TAB_VALUE = 'plugins';

/** SPSS-style top-level menu tabs for ⌘K (matches menubar families). */
export const PALETTE_TAB_LABELS: Record<string, string> = {
  data: 'Data',
  analyze: 'Analyze',
  transform: 'Transform',
  visualization: 'Charts',
  ml_ai: 'Machine Learning',
  multivariate: 'Multivariate & SEM',
};

/** Shipped palette tabs. Time series stays in code, off this bar (TEN-166 C6 enables ML). */
export const ACTIVE_PALETTE_TABS = [
  DATA_TAB_VALUE,
  'analyze',
  'transform',
  'visualization',
  'ml_ai',
  'multivariate',
] as const;

/** Post-launch families — visible in the tab bar but not selectable (launch plan v2). */
export const COMING_SOON_PALETTE_TABS = [] as const;

export const PALETTE_TAB_ORDER = [...ACTIVE_PALETTE_TABS, ...COMING_SOON_PALETTE_TABS] as const;

export { COMING_SOON_SECTIONS };

const PALETTE_MENU_KEYS = ACTIVE_PALETTE_TABS;

/** Prefer this label when multiple menu names map to the same API op. */
const PREFERRED_MENU_NAME_FOR_OP: Partial<Record<AnalysisKey, string>> = {
  descriptives: 'Descriptives',
  correlation: 'Bivariate Correlations',
  chi_square: 'Chi-square',
  linear_regression: 'Linear Regression',
  logistic_regression: 'Binary Logistic Regression',
  partial_correlation: 'Partial Correlation',
  pca: 'Principal Component Analysis',
  bartlett_sphericity: 'Bartlett Test of Sphericity',
  poisson_regression: 'Poisson Regression',
  quasi_poisson_regression: 'Quasi-Poisson Regression',
  multinomial_logit: 'Multinomial Logit',
};

function mergedSections(menuKey: string): Record<string, string[]> {
  const production = MENU_ITEMS[menuKey as keyof typeof MENU_ITEMS]?.sections ?? {};
  const catalog = PALETTE_CATALOG[menuKey]?.sections ?? {};
  const merged: Record<string, string[]> = {};

  for (const [sectionName, names] of Object.entries(production)) {
    merged[sectionName] = [...names];
  }
  for (const [sectionName, names] of Object.entries(catalog)) {
    if (merged[sectionName]) {
      const existing = new Set(merged[sectionName]);
      for (const name of names) {
        if (!existing.has(name)) merged[sectionName].push(name);
      }
    } else {
      merged[sectionName] = [...names];
    }
  }

  return merged;
}

/** All section titles for a palette tab, including coming-soon browse-only sections. */
export function getPaletteTabSectionNames(menuKey: string): string[] {
  return Object.keys(mergedSections(menuKey));
}

/**
 * Merge filtered launch items with empty placeholders so coming-soon sections
 * and tabs still appear in ⌘K even when they have no launchable items.
 */
export function getPaletteTabContent(
  grouped: Record<string, Record<string, AnalysisItem[]>>,
  menuKey: string
): Record<string, AnalysisItem[]> {
  const sections: Record<string, AnalysisItem[]> = {};
  for (const sectionName of getPaletteTabSectionNames(menuKey)) {
    sections[sectionName] = [];
  }
  for (const [sectionName, items] of Object.entries(grouped[menuKey] ?? {})) {
    sections[sectionName] = items;
  }
  return sections;
}

function isLaunchableMenuName(name: string): boolean {
  return isDialogMenuItem(name) || name in PRODUCTION_ANALYSIS_LABELS;
}

/** Extra ⌘K phrases for dialog/menu labels that are not on an AnalysisKey. */
function paletteSearchBlob(menuName: string): string | undefined {
  const blobs: Record<string, string> = {
    'Full survey analysis':
      'analyse this survey analyze whole survey research agent one click first pass report',
    'Custom Tables': 'banner custom tables stub nested banner crosstab cross-tab cross tab xtab',
    'Banner Book': 'banner book crosstab cross-tab cross tab xtab',
    'Rake Weights': 'rake raking ipf weight cases rim',
    'Cell weighting': 'poststratify cell weighting post-stratification',
    'Export R script': 'r script haven sav pipeline export',
    'Save as recipe': 'save recipe analysis history',
    Recipes: 'recipes run on this dataset export r script',
    'Merge Datasets': 'merge datasets stack append add cases add rows join',
    'Summary tables': 'summary tables one way frequencies all questions missing',
    'Interesting tables': 'interesting tables identify interesting crosstabs ranked significance',
    'Standout stats': 'standout standout stats audience profile index scan',
    'Table of differences': 'table of differences wave vs wave segment vs total significance',
    'Table of means': 'table of means numeric questions average by group',
    Sentiment: 'text analysis sentiment score answers positive neutral negative emotion',
    Classifier: 'text analysis classifier custom labels score answers emotion intent mentions',
    'List of items': 'text analysis list of items brands multi-response',
    'Entity extraction': 'text analysis entity extraction brands places',
    Keywords: 'text analysis keyword phrase extraction',
    'Topic view': 'text analysis topic model view themes',
    'Across waves': 'text analysis across waves theme trends',
    'First theme': 'text analysis first theme save main theme only',
    Map: 'text analysis advanced map co-occurrence word map linked words',
    'Predictive Tree': 'text analysis advanced predictive tree word tree outcome',
    'Text PCA': 'text analysis advanced text pca principal components',
    'Term Document Matrix': 'text analysis advanced term document matrix tdm',
    'Tidied Text': 'text analysis advanced tidied text stemmed stop words',
    'Setup Text Analysis': 'text analysis advanced setup stemming spelling stop words',
    'Driver Analysis':
      'drivers key drivers shapley pls ridge random forest jaccard hierarchical bayes hb importance',
    'Shapley Drivers': 'shapley shapley regression drivers key drivers relative importance',
    'PLS Drivers': 'pls partial least squares drivers key drivers',
    'Ridge Drivers': 'ridge ridge regression drivers key drivers',
    'Random Forest Drivers': 'random forest drivers key drivers tree importance',
    'Jaccard Drivers': 'jaccard jaccard coefficient drivers themes coded open end',
    'Hierarchical Bayes Drivers':
      'hb hierarchical bayes bayesian drivers stacked brands key drivers',
    'Van Westendorp': 'pricing price psm price sensitivity meter van westendorp acceptable price',
    'Gabor-Granger': 'pricing price gabor granger gabor-granger price ladder demand revenue',
    'Correspondence Analysis':
      'mapping perceptual map brand map correspondence map moonplot supplementary points correspondence analysis',
  };
  return blobs[menuName];
}

/** Mode-variant menu names that share one API op but must both appear in ⌘K. */
const MODE_VARIANT_OPS = new Set<AnalysisKey>(['gradient_boosting', 'neural_network_mlp']);

function paletteItemName(menuName: string, op?: AnalysisKey): string {
  if (op && PREFERRED_MENU_NAME_FOR_OP[op]) {
    return PREFERRED_MENU_NAME_FOR_OP[op]!;
  }
  return menuName;
}

/**
 * All analyses and data tools for ⌘K / analysis panel.
 * Grouped like SPSS: top-level menu (Analyze, Data, …) → sections (Compare Means, …) → items.
 */
export function getAllAnalysisItems(): AnalysisItem[] {
  const items: AnalysisItem[] = [];
  const seenOps = new Set<AnalysisKey>();
  const seenNames = new Set<string>();

  for (const menuKey of PALETTE_MENU_KEYS) {
    const sections = mergedSections(menuKey);
    for (const [sectionName, names] of Object.entries(sections)) {
      if (COMING_SOON_SECTIONS.has(sectionName)) {
        continue;
      }

      for (const menuName of names) {
        if (!choiceModellingEnabled() && CHOICE_MODELLING_MENU_NAMES.has(menuName)) {
          continue;
        }
        const op = PRODUCTION_ANALYSIS_LABELS[menuName as keyof typeof PRODUCTION_ANALYSIS_LABELS];
        const displayName = paletteItemName(menuName, op);

        if (op) {
          const preferred = PREFERRED_MENU_NAME_FOR_OP[op];
          if (preferred && menuName !== preferred && menuName !== displayName) {
            if (names.includes(preferred)) continue;
          }
          // Mode variants (GB Class/Reg, MLP Class/Reg) share an op — keep both labels.
          if (seenOps.has(op) && !MODE_VARIANT_OPS.has(op)) continue;
          if (!MODE_VARIANT_OPS.has(op)) seenOps.add(op);
          else if (seenNames.has(displayName)) continue;
        }

        if (seenNames.has(displayName) || !isLaunchableMenuName(menuName)) continue;
        seenNames.add(displayName);

        const component =
          getMenuItemComponent(menuName) ??
          (menuName in ANALYSIS_COMPONENTS
            ? ANALYSIS_COMPONENTS[menuName as keyof typeof ANALYSIS_COMPONENTS]
            : undefined);

        items.push({
          name: displayName,
          category: menuKey,
          section: sectionName,
          analysisKey: op,
          component,
          searchBlob: paletteSearchBlob(menuName),
          hint: PALETTE_HINTS[menuName],
        });
      }
    }
  }

  return items;
}

/**
 * Words researchers type for an analysis that are not in its menu name.
 * Compared with hyphens, spaces and case ignored (see normalizeSearchText).
 */
export const ANALYSIS_SEARCH_ALIASES: Partial<Record<AnalysisKey, string[]>> = {
  ttest_independent: [
    't-test',
    'ttest',
    't test',
    'student',
    'students t',
    'independent t',
    'two-sample t',
    'two sample t',
    'welch',
    'compare two groups',
  ],
  ttest_paired: [
    't-test',
    'ttest',
    't test',
    'student',
    'students t',
    'paired t',
    'dependent t',
    'repeated t',
    'before after',
    'pre post',
  ],
  ttest_one_sample: ['t-test', 'ttest', 't test', 'one-sample t', 'single sample t'],
  chi_square: [
    'chi-square',
    'chi square',
    'chi2',
    'chisq',
    'chi squared',
    'crosstab',
    'cross-tab',
    'xtab',
    'contingency',
    'pearson chi',
  ],
  fishers_exact: ['fisher', 'fishers exact', 'exact test', 'crosstab'],
  anova_oneway: [
    'anova',
    'one-way anova',
    'f test',
    'f-test',
    'analysis of variance',
    'compare means',
  ],
  anova_twoway: ['anova', 'two-way anova', 'factorial anova', 'analysis of variance'],
  anova_threeway: ['anova', 'three-way anova', 'factorial anova', 'analysis of variance'],
  anova_repeated: ['anova', 'rm anova', 'repeated measures', 'within subjects'],
  manova: ['anova', 'manova', 'multivariate anova'],
  correlation: [
    'correlation',
    'correlate',
    'corr',
    'pearson',
    'spearman',
    'kendall',
    'pearson r',
    'rho',
  ],
  partial_correlation: ['correlation', 'partial corr', 'pearson'],
  linear_regression: ['regression', 'ols', 'linear model', 'lm', 'least squares', 'predict'],
  stepwise_regression: ['regression', 'stepwise', 'ols'],
  neural_network_mlp: [
    'deep learning',
    'deep-learning',
    'neural network',
    'neural net',
    'mlp',
    'multilayer perceptron',
  ],
  generalized_linear_model: [
    'glm',
    'generalized',
    'generalised',
    'family',
    'gaussian',
    'binomial',
    'poisson',
    'quasi-poisson',
    'gamma',
    'multinomial',
    'regression',
  ],
  logistic_regression: ['regression', 'logit', 'logistic', 'binary outcome', 'glm'],
  multinomial_logit: [
    'regression',
    'multinomial',
    'mlogit',
    'multinomial logit',
    'polytomous',
    'glm',
  ],
  poisson_regression: ['regression', 'poisson', 'count model', 'glm'],
  quasi_poisson_regression: [
    'regression',
    'quasi-poisson',
    'quasipoisson',
    'overdispersion',
    'count model',
    'glm',
  ],
  ordinal_regression: ['regression', 'ordinal', 'ordered logit', 'proportional odds'],
  mann_whitney_u: [
    'mann-whitney',
    'mann whitney',
    'mwu',
    'u test',
    'wilcoxon rank sum',
    'rank-sum',
    'nonparametric t',
  ],
  wilcoxon_signed_rank: ['wilcoxon', 'signed rank', 'nonparametric paired'],
  kruskal_wallis: ['kruskal', 'kruskal-wallis', 'nonparametric anova', 'h test'],
  descriptives: ['descriptive', 'summary statistics', 'summary stats', 'mean', 'median', 'sd'],
  kaplan_meier: [
    'km',
    'kaplan',
    'kaplan meier',
    'kaplan-meier',
    'survival',
    'survival curve',
    'survival curves',
    'survival analysis',
    'life table',
  ],
  cox_proportional_hazards: ['cox', 'survival', 'proportional hazards', 'survival analysis'],
  nelson_aalen: ['nelson', 'aalen', 'survival', 'survival analysis'],
  efa: ['efa', 'factor analysis', 'exploratory factor', 'exploratory factor analysis'],
  pca: ['pca', 'principal components'],
  confirmatory_factor_analysis: ['cfa', 'confirmatory', 'confirmatory factor analysis'],
  structural_equation_modelling: [
    'sem',
    'structural equation',
    'structural equation modelling',
    'structural equation modeling',
  ],
  multidimensional_scaling: ['mds', 'mapping', 'perceptual map', 'multidimensional scaling'],
  mca: ['mca', 'multiple correspondence', 'mapping', 'perceptual map'],
  tsne: ['tsne', 't-sne', 't sne', 'mapping', 'perceptual map'],
};

/** Lower-case and drop hyphens, spaces and punctuation: "T-Test" and "t test" both give "ttest". */
export function normalizeSearchText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function searchTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Everything an item can be found by: name, section, tab, hints, the op label and aliases. */
export function analysisSearchText(item: AnalysisItem): string[] {
  const tabLabel = PALETTE_TAB_LABELS[item.category] ?? item.category;
  return [
    item.name,
    item.section,
    tabLabel,
    item.searchBlob,
    item.hint,
    item.analysisKey ? analysisSearchBlob(item.analysisKey) : '',
    item.analysisKey ?? '',
    item.analysisKey ? item.analysisKey.replace(/_/g, ' ') : '',
    item.analysisKey ? item.analysisKey.replace(/_/g, '-') : '',
    ...(item.analysisKey ? (ANALYSIS_SEARCH_ALIASES[item.analysisKey] ?? []) : []),
  ].filter((part): part is string => Boolean(part));
}

/**
 * True when the query matches the haystack, ignoring hyphens, spaces and case.
 * "independent t" matches word by word; "ttest" matches "T Test" squashed together.
 */
export function searchTextMatches(haystack: string | string[], query: string): boolean {
  const squashedQuery = normalizeSearchText(query);
  if (!squashedQuery) return true;
  const parts = Array.isArray(haystack) ? haystack : [haystack];
  if (parts.some(part => normalizeSearchText(part).includes(squashedQuery))) return true;
  const tokens = searchTokens(query);
  if (tokens.length < 2) return false;
  const words = parts.flatMap(searchTokens);
  return tokens.every((token, index) => {
    const last = index === tokens.length - 1;
    // Short words ("t") must start a word; the last word may be half typed.
    return words.some(word =>
      token.length < 3 || last ? word.startsWith(token) : word.includes(token)
    );
  });
}

/**
 * Filter analysis items by search term
 */
export function filterAnalysisItems(items: AnalysisItem[], searchTerm: string): AnalysisItem[] {
  if (!searchTerm.trim()) {
    return items;
  }
  return items.filter(item => searchTextMatches(analysisSearchText(item), searchTerm));
}

/** Exact and prefix name matches come before a hit that only shares a word in the search text. */
export function rankAnalysisItems(items: AnalysisItem[], query: string): AnalysisItem[] {
  const needle = normalizeSearchText(query);
  if (!needle) return items;
  const score = (item: AnalysisItem) => {
    const name = normalizeSearchText(item.name);
    if (name === needle) return 0;
    if (name.startsWith(needle)) return 1;
    if (name.includes(needle)) return 2;
    return 3;
  };
  return [...items].sort(
    (left, right) =>
      score(left) - score(right) ||
      // Prefer the shorter menu name on a tie so "Generalized Linear Model"
      // ranks above "Generalized Linear Mixed Model (GLMM)" for "generalized".
      left.name.length - right.name.length ||
      left.name.localeCompare(right.name)
  );
}

/**
 * Group analysis items by SPSS menu (category) and section
 */
export function groupAnalysisItems(
  items: AnalysisItem[]
): Record<string, Record<string, AnalysisItem[]>> {
  const grouped: Record<string, Record<string, AnalysisItem[]>> = {};

  items.forEach(item => {
    if (!grouped[item.category]) {
      grouped[item.category] = {};
    }
    if (!grouped[item.category][item.section]) {
      grouped[item.category][item.section] = [];
    }
    grouped[item.category][item.section].push(item);
  });

  return grouped;
}
