import { PRODUCTION_MENU_ITEMS, PRODUCTION_ANALYSIS_LABELS } from './production-menu';
import {
  ACTIVE_PALETTE_TABS,
  getAllAnalysisItems,
  filterAnalysisItems,
  rankAnalysisItems,
} from './utils';
import { COMING_SOON_SECTIONS } from './palette-catalog';
import { isDialogMenuItem, getAnalysisOpForMenuName } from './menu-registry';
import { RETIRED_FROM_UI_OPS } from '@/lib/retired-from-ui';

/** Labels that open the wrong wizard, a blocked form, or a missing endpoint. */
const DEAD_OR_MISLEADING_LABELS = [
  'Count Values',
  'Heatmap',
  'Latent Class Analysis (LCA, unvalidated)',
  'Choice simulator',
  'Reliability Analysis',
  'RM ANOVA',
  'Mixed between/within ANOVA',
];

const REQUIRED_DIALOG_LABELS = ['Compute Variable', 'Rake Weights'];

function flattenMenuLabels(): string[] {
  const labels: string[] = [];
  for (const item of Object.values(PRODUCTION_MENU_ITEMS)) {
    for (const names of Object.values(item.sections)) {
      labels.push(...names);
    }
  }
  return labels;
}

describe('production menu false-door sweep', () => {
  it('does not advertise dead or miswired labels in the production catalog', () => {
    const labels = flattenMenuLabels();
    for (const dead of DEAD_OR_MISLEADING_LABELS) {
      expect(labels).not.toContain(dead);
    }
  });

  it('does not surface those labels in the ⌘K palette', () => {
    const names = getAllAnalysisItems().map(item => item.name);
    for (const dead of DEAD_OR_MISLEADING_LABELS) {
      expect(names).not.toContain(dead);
    }
  });

  it('does not show coming-soon section badges', () => {
    expect([...COMING_SOON_SECTIONS]).toEqual([]);
  });

  it('keeps validated LCA on the multivariate menu without the unvalidated suffix', () => {
    const labels = flattenMenuLabels();
    expect(labels).toContain('Latent Class Analysis (LCA)');
    expect(labels).not.toContain('Latent Class Analysis (LCA, unvalidated)');
    expect(PRODUCTION_ANALYSIS_LABELS['Latent Class Analysis (LCA)']).toBe('latent_class_analysis');
    expect(getAnalysisOpForMenuName('Latent Class Analysis (LCA)')).toBe('latent_class_analysis');
  });

  it('restored compute and shift are real dialogs wired in the catalog', () => {
    const labels = flattenMenuLabels();
    for (const name of REQUIRED_DIALOG_LABELS) {
      expect(labels).toContain(name);
      expect(isDialogMenuItem(name)).toBe(true);
      expect(getAllAnalysisItems().some(item => item.name === name)).toBe(true);
    }
  });

  it('puts Rake Weights under Data as a real form, not Weight Cases', () => {
    expect(PRODUCTION_MENU_ITEMS.data.sections['Data preparation']).toContain('Rake Weights');
    expect(PRODUCTION_MENU_ITEMS.transform.sections.Transform).not.toContain('Rake Weights');
    expect(flattenMenuLabels()).not.toContain('Weight Cases');
    expect(isDialogMenuItem('Rake Weights')).toBe(true);
    expect(getAnalysisOpForMenuName('Rake Weights')).toBeUndefined();
    expect(
      filterAnalysisItems(getAllAnalysisItems(), 'rake').some(i => i.name === 'Rake Weights')
    ).toBe(true);
  });

  it('puts Custom Tables under Analyze → Tables as a dialog, not Chi-square', () => {
    expect(PRODUCTION_MENU_ITEMS.analyze.sections['Tables']).toEqual([
      'Custom Tables',
      'Banner Book',
      'Chi-square',
      'Pivot table',
      'Summary tables',
      'Interesting tables',
      'Table of differences',
      'Table of means',
    ]);
    expect(PRODUCTION_MENU_ITEMS.analyze.sections['Descriptive Statistics']).toEqual([
      'Descriptives',
      'Frequencies',
      'Batch Tables',
    ]);
    expect(isDialogMenuItem('Custom Tables')).toBe(true);
    expect(isDialogMenuItem('Batch Tables')).toBe(true);
    expect(isDialogMenuItem('Fuse Waves')).toBe(true);
    expect(getAnalysisOpForMenuName('Custom Tables')).toBeUndefined();
    const item = getAllAnalysisItems().find(i => i.name === 'Custom Tables');
    expect(item?.section).toBe('Tables');
    expect(item?.category).toBe('analyze');
    expect(
      filterAnalysisItems(getAllAnalysisItems(), 'banner').some(i => i.name === 'Custom Tables')
    ).toBe(true);
    for (const query of ['crosstab', 'cross-tab', 'xtab']) {
      const names = filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);
      expect(names).toEqual(expect.arrayContaining(['Custom Tables', 'Banner Book']));
    }
  });

  it('wires Legacy import dialogs under Data', () => {
    const legacy = PRODUCTION_MENU_ITEMS.data.sections['Legacy import'];
    expect(legacy).toEqual(['Triple-S Import']);
    for (const name of legacy) {
      expect(isDialogMenuItem(name)).toBe(true);
      expect(getAnalysisOpForMenuName(name)).toBeUndefined();
    }
  });

  it('restores formerly retired ops on the Analyze menu', () => {
    const labels = flattenMenuLabels();
    expect(labels).toContain('Stepwise Regression');
    expect(labels).toContain('McNemar Test');
    expect(labels).not.toContain('Loglinear Analysis');
    expect(labels).toContain('Open-text coding');
    expect(getAnalysisOpForMenuName('Stepwise Regression')).toBe('stepwise_regression');
    expect(getAnalysisOpForMenuName('McNemar Test')).toBe('mcnemar');
    // Open-text coding stays an agency dialog on development (Q scorecard).
    expect(isDialogMenuItem('Open-text coding')).toBe(true);
    expect(getAnalysisOpForMenuName('Open-text coding')).toBeUndefined();
  });

  it('puts survival and machine learning on the palette and keeps time series off', () => {
    const names = getAllAnalysisItems().map(item => item.name);
    expect(names).toContain('Kaplan–Meier');
    expect(names).toContain('Cox Proportional Hazards');
    expect(names).toContain('Nelson–Aalen');
    expect(getAnalysisOpForMenuName('Kaplan–Meier')).toBe('kaplan_meier');
    expect(getAnalysisOpForMenuName('Cox Proportional Hazards')).toBe('cox_proportional_hazards');
    expect(getAnalysisOpForMenuName('Nelson–Aalen')).toBe('nelson_aalen');
    expect(names).not.toContain('ARIMA / SARIMA');
    expect(names).toContain('Support Vector Machines (Classification)');
    expect(names).toContain('Random Forest Regression');
    expect(names).toContain('Gradient Boosting (Classification)');
    expect(names).toContain('Neural Network MLP (Classification)');
    expect(names).not.toContain('Verbatim Coding');
    expect(names).toContain('Pie Chart');
    expect(names).toContain('Area Chart');
    expect(names).toContain('Density Plot');
    expect(names).toContain('Violin Plot');
    expect(names).toContain('Sankey');
    expect(names).toContain('Bump Chart');
    expect(names).toContain('Stream');
    expect(names).toContain('Sparklines');
    expect(names).toContain('Time Window');
    expect(names).toContain('Venn');
    expect(names).toContain('Palm');
    expect(names).toContain('Parallel Coordinates');
    expect(names).toContain('Labelled Scatter');
    expect(names).toContain('Labelled Bubble');
    expect(names).toContain('Pyramid');
    expect(names).toContain('Mekko');
    expect(names).toContain('Diverging Bar');
    expect(names).toContain('Bar with Skews');
    expect(names).toContain('Bean Plot');
    expect(names).toContain('2D Histogram');
    expect(names).toContain('Categorised Histogram');
    expect(names).toContain('Bar Crosstab');
    expect(names).toContain('Bar Race');
    expect(names).not.toContain('Moses Test');
    expect(ACTIVE_PALETTE_TABS).not.toContain('time_series');
    expect(ACTIVE_PALETTE_TABS).toContain('ml_ai');
  });

  it('exposes both gradient-boosting mode labels on the Machine Learning menu', () => {
    const names = getAllAnalysisItems().map(item => item.name);
    expect(names).toContain('Gradient Boosting (Classification)');
    expect(names).toContain('Gradient Boosting (Regression)');
  });

  it('every remaining catalog label launches a dialog or a real analysis op', () => {
    for (const label of flattenMenuLabels()) {
      const launchable = isDialogMenuItem(label) || getAnalysisOpForMenuName(label) != null;
      expect({ label, launchable }).toEqual({ label, launchable: true });
    }
  });

  it('catalog labels are unique', () => {
    const labels = flattenMenuLabels();
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('catalog analysis ops are unique except explicit mode variants', () => {
    const ops = flattenMenuLabels()
      .map(label => getAnalysisOpForMenuName(label))
      .filter((op): op is NonNullable<typeof op> => op != null);
    const counts = new Map<string, number>();
    for (const op of ops) {
      counts.set(op, (counts.get(op) ?? 0) + 1);
    }
    const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([op]) => op);
    expect(duplicates.sort()).toEqual(['gradient_boosting', 'neural_network_mlp']);
  });

  it('does not map a menu label to an op retired from the UI', () => {
    for (const [label, op] of Object.entries(PRODUCTION_ANALYSIS_LABELS)) {
      expect({ label, op, retired: RETIRED_FROM_UI_OPS.has(op) }).toEqual({
        label,
        op,
        retired: false,
      });
    }
  });

  it('⌘K items never launch an op retired from the UI', () => {
    for (const item of getAllAnalysisItems()) {
      if (!item.analysisKey) continue;
      expect({
        name: item.name,
        op: item.analysisKey,
        retired: RETIRED_FROM_UI_OPS.has(item.analysisKey),
      }).toEqual({
        name: item.name,
        op: item.analysisKey,
        retired: false,
      });
    }
  });

  it('finds Merge Datasets for stack and append, and says when to fuse', () => {
    for (const query of ['stack', 'append']) {
      const names = filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);
      expect(names).toContain('Merge Datasets');
    }
    const merge = getAllAnalysisItems().find(item => item.name === 'Merge Datasets');
    const waves = getAllAnalysisItems().find(item => item.name === 'Fuse Waves');
    expect(merge?.hint).toMatch(/stack or append/i);
    expect(waves?.hint).toMatch(/waves/i);
    expect(getAllAnalysisItems().some(item => item.name === 'Fuse Datasets')).toBe(false);
  });

  it('shows choice modelling unless the flag is off', () => {
    const previousFlag = process.env.NEXT_PUBLIC_CHOICE_MODELLING_ENABLED;
    delete process.env.NEXT_PUBLIC_CHOICE_MODELLING_ENABLED;
    const shown = ['Conjoint', 'MaxDiff', 'Choice Simulator'];
    try {
      const names = getAllAnalysisItems().map(item => item.name);
      for (const name of shown) expect(names).toContain(name);
      expect(names).toContain('Merge Datasets');
      process.env.NEXT_PUBLIC_CHOICE_MODELLING_ENABLED = 'false';
      const offNames = getAllAnalysisItems().map(item => item.name);
      for (const name of shown) expect(offNames).not.toContain(name);
      expect(offNames).toContain('Merge Datasets');
    } finally {
      if (previousFlag === undefined) delete process.env.NEXT_PUBLIC_CHOICE_MODELLING_ENABLED;
      else process.env.NEXT_PUBLIC_CHOICE_MODELLING_ENABLED = previousFlag;
    }
  });

  it('ranks the analysis named by the query ahead of one that only shares a word', () => {
    const ranked = rankAnalysisItems(
      filterAnalysisItems(getAllAnalysisItems(), 'frequencies'),
      'frequencies'
    );
    expect(ranked[0]?.name).toBe('Frequencies');
    expect(ranked.some(item => item.name === 'McNemar Test')).toBe(true);
  });
});
