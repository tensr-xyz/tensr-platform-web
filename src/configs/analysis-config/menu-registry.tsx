import { lazy, Suspense, type ReactNode } from 'react';
import { createAnalysisLauncher } from '@/components/templates/analysis/analysis-launcher';
import type { AnalysisKey } from '@/lib/analysis-definitions';
import { PRODUCTION_ANALYSIS_LABELS } from './production-menu';
import { FullSurveyAnalysisMenuDialog } from '@/components/flow/survey-analysis';

type AnalysisComponent = ({ children }: { children: ReactNode }) => React.JSX.Element | null;

const LazyFilePickerWrapper: AnalysisComponent = ({ children }) => {
  const Picker = lazy(() =>
    import('@/components/molecules/file-picker').then(m => ({ default: m.FilePickerWrapper }))
  );
  return (
    <Suspense fallback={null}>
      <Picker>{children}</Picker>
    </Suspense>
  );
};

import { ExportDialog } from '@/components/templates/data';
import { MergeDatasetDialog } from '@/components/templates/data/merge-datasets';
import { HandleMissingDataDialog } from '@/components/templates/data/handle-missing-data';
import { VariableSetsDialog } from '@/components/templates/data/variable-sets';
import FindDuplicatesDialog from '@/components/templates/data/find-duplicates';
import { StandardizeVariablesDialog } from '@/components/templates/transform/standardize-variables';
import { BinVariablesDialog } from '@/components/templates/transform/bin-variables';
import { RecodeVariablesDialog } from '@/components/templates/transform/recode-variables';
import { RankCasesDialog } from '@/components/templates/transform/rank-cases';
import ComputeVariablesDialog from '@/components/templates/transform/compute-variable';
import ShiftValuesDialog from '@/components/templates/transform/shift-values';
import { CustomTablesDialog } from '@/components/templates/analysis/custom-tables';
import { PivotTableDialog } from '@/components/templates/analysis/pivot-table';
import { ChoiceModellingDialog } from '@/components/templates/analysis/choice-modelling';
import { BannerBookDialog } from '@/components/templates/analysis/banner-book';
import { RakeWeightsDialog } from '@/components/templates/data/rake-weights';
import { CellWeightsDialog } from '@/components/templates/data/cell-weights';
import { PipelineScriptDialog } from '@/components/templates/data/pipeline-script';
import { RecipesDialog, SaveAsRecipeDialog } from '@/components/templates/data/recipes';
import {
  LagCasesDialog,
  LeadCasesDialog,
} from '@/components/templates/transform/lag-lead-variables';
import { DataQualityReportDialog } from '@/components/templates/data/data-quality-report';
import {
  BulkTranscribePaletteDialog,
  BulkTranslatePaletteDialog,
} from '@/components/flow/markets-bulk-palette-dialog';
import { FindOutliersDialog } from '@/components/templates/data/find-outliers';
import { HandleOutliersDialog } from '@/components/templates/data/handle-outliers';
import { FixDataTypesDialog } from '@/components/templates/data/fix-data-types';
import { FuseDatasetsDialog } from '@/components/templates/data/fuse-datasets';
import { ChartBuilderDialog } from '@/components/templates/visualization/chart-builder';
import {
  MddImportDialog,
  QPackIngestDialog,
  QualtricsDefinitionDialog,
  QuantumAxisDialog,
  SpsTranslateDialog,
  TripleSImportDialog,
  WincrossJobImportDialog,
} from '@/components/templates/data/intake';
import {
  createTechniqueDialog,
  TECHNIQUE_CONFIGS,
} from '@/components/templates/analysis/techniques';
import {
  BatchTablesDialog,
  CorrespondenceDialog,
  DriversDialog,
  FuseWavesDialog,
  CalibratedPurchaseIntentDialog,
  FunnelDialog,
  GaborGrangerDialog,
  MaxDiffDialog,
  NpsDialog,
  OpenTextCodingDialog,
  ShareOfWalletDialog,
  TurfDialog,
  ConvertAlchemerChoiceDialog,
  VanWestendorpDialog,
} from '@/components/templates/analysis/agency-dialogs';
import { InterestingTablesDialog } from '@/components/flow/interesting-tables-dialog';
import { StandoutStatsDialog } from '@/components/flow/standout-stats-dialog';
import { TableOfDifferencesDialog } from '@/components/flow/table-of-differences-dialog';
import { TableOfMeansDialog } from '@/components/flow/table-of-means-dialog';
import { SummaryTablesMenuDialog } from '@/components/flow/summary-tables-menu-dialog';
import {
  ClassifierScoreAnswersMenuDialog,
  SentimentScoreAnswersMenuDialog,
} from '@/components/flow/score-answers-menu-dialog';
import {
  MapTextAdvancedMenuDialog,
  PredictiveTreeTextAdvancedMenuDialog,
  SetupTextAnalysisMenuDialog,
  TermDocumentTextAdvancedMenuDialog,
  TextPcaTextAdvancedMenuDialog,
  TidiedTextTextAdvancedMenuDialog,
} from '@/components/flow/text-advanced-menu-dialog';
import {
  AcrossWavesMenuDialog,
  EntityExtractionMenuDialog,
  KeywordsMenuDialog,
  ListItemsMenuDialog,
  TopicViewMenuDialog,
} from '@/components/flow/text-extras-menu-dialog';
import { FirstThemeMenuDialog } from '@/components/flow/first-theme-menu-dialog';

const chartMenuItem = (name: string): AnalysisComponent => {
  const ChartMenuItem = ({ children }: { children: ReactNode }) => (
    <ChartBuilderDialog chartMenuName={name}>{children}</ChartBuilderDialog>
  );
  ChartMenuItem.displayName = `ChartMenuItem(${name})`;
  return ChartMenuItem;
};

const techniqueMenuEntries = Object.fromEntries(
  Object.keys(TECHNIQUE_CONFIGS).map(label => [label, createTechniqueDialog(label)])
) as Record<string, AnalysisComponent>;

/**
 * Technique dialogs first; development agency dialogs overwrite shared labels
 * (Custom Tables, Batch Tables, Fuse Waves, Rake, Survey techniques, …).
 */
const DIALOG_MENU: Record<string, AnalysisComponent> = {
  ...techniqueMenuEntries,
  'Import Data': LazyFilePickerWrapper,
  'Export Data': ExportDialog,
  'Merge Datasets': MergeDatasetDialog,
  'Fuse Waves': FuseWavesDialog,
  'Fuse Datasets': FuseDatasetsDialog,
  'Handle Missing Data': HandleMissingDataDialog,
  'Variable Sets': VariableSetsDialog,
  'Find Duplicates': FindDuplicatesDialog,
  'Find Outliers': FindOutliersDialog,
  'Handle Outliers': HandleOutliersDialog,
  'Fix Data Types': FixDataTypesDialog,
  'Standardize Variables': StandardizeVariablesDialog,
  'Standardize Values': StandardizeVariablesDialog,
  'Visual Binning': BinVariablesDialog,
  'Recode Variables': RecodeVariablesDialog,
  'Compute Variable': ComputeVariablesDialog,
  'Shift Values': ShiftValuesDialog,
  'Custom Tables': CustomTablesDialog,
  'Pivot table': PivotTableDialog,
  Conjoint: ({ children }) => <ChoiceModellingDialog mode="cbc">{children}</ChoiceModellingDialog>,
  MaxDiff: ({ children }) => (
    <ChoiceModellingDialog mode="maxdiff">{children}</ChoiceModellingDialog>
  ),
  'Convert Alchemer choice data': ConvertAlchemerChoiceDialog,
  'Banner Book': BannerBookDialog,
  'Rake Weights': RakeWeightsDialog,
  'Cell weighting': CellWeightsDialog,
  'Export R script': PipelineScriptDialog,
  'Save as recipe': SaveAsRecipeDialog,
  Recipes: RecipesDialog,
  'Batch Tables': BatchTablesDialog,
  'Full survey analysis': FullSurveyAnalysisMenuDialog,
  'Open-text coding': OpenTextCodingDialog,
  Sentiment: SentimentScoreAnswersMenuDialog,
  Classifier: ClassifierScoreAnswersMenuDialog,
  'List of items': ListItemsMenuDialog,
  'Entity extraction': EntityExtractionMenuDialog,
  Keywords: KeywordsMenuDialog,
  'Topic view': TopicViewMenuDialog,
  'Across waves': AcrossWavesMenuDialog,
  'First theme': FirstThemeMenuDialog,
  Map: MapTextAdvancedMenuDialog,
  'Predictive Tree': PredictiveTreeTextAdvancedMenuDialog,
  'Text PCA': TextPcaTextAdvancedMenuDialog,
  'Term Document Matrix': TermDocumentTextAdvancedMenuDialog,
  'Tidied Text': TidiedTextTextAdvancedMenuDialog,
  'Setup Text Analysis': SetupTextAnalysisMenuDialog,
  TURF: TurfDialog,
  'Driver Analysis': DriversDialog,
  'Shapley Drivers': DriversDialog,
  'PLS Drivers': DriversDialog,
  'Ridge Drivers': DriversDialog,
  'Random Forest Drivers': DriversDialog,
  'Jaccard Drivers': DriversDialog,
  'Hierarchical Bayes Drivers': DriversDialog,
  'Correspondence Analysis': CorrespondenceDialog,
  'Van Westendorp': VanWestendorpDialog,
  'Gabor-Granger': GaborGrangerDialog,
  NPS: NpsDialog,
  'Calibrated purchase intent': CalibratedPurchaseIntentDialog,
  'Share of wallet': ShareOfWalletDialog,
  'Brand Funnel': FunnelDialog,
  'Summary tables': SummaryTablesMenuDialog,
  'Interesting tables': InterestingTablesDialog,
  'Standout stats': StandoutStatsDialog,
  'Table of differences': TableOfDifferencesDialog,
  'Table of means': TableOfMeansDialog,
  // Legacy alias — production menu keeps a single MaxDiff entry.
  'MaxDiff (counting / MNL)': MaxDiffDialog,
  'Lag Cases': LagCasesDialog,
  'Lead Cases': LeadCasesDialog,
  'Rank Cases': RankCasesDialog,
  'Data Quality Report': DataQualityReportDialog,
  'Bulk translate to English': BulkTranslatePaletteDialog,
  'Bulk transcribe': BulkTranscribePaletteDialog,
  'WinCross Job Import': WincrossJobImportDialog,
  'Qualtrics Definition': QualtricsDefinitionDialog,
  'QPack Ingest': QPackIngestDialog,
  'Triple-S Import': TripleSImportDialog,
  'MDD Import': MddImportDialog,
  'SPS Translate': SpsTranslateDialog,
  'Quantum Axis': QuantumAxisDialog,
  'Bar Chart': chartMenuItem('Bar Chart'),
  'Line Chart': chartMenuItem('Line Chart'),
  'Scatter Chart': chartMenuItem('Scatter Chart'),
  Histogram: chartMenuItem('Histogram'),
  Boxplot: chartMenuItem('Boxplot'),
  'Pie Chart': chartMenuItem('Pie Chart'),
  'Area Chart': chartMenuItem('Area Chart'),
  'Violin Plot': chartMenuItem('Violin Plot'),
  'Density Plot': chartMenuItem('Density Plot'),
  Sankey: chartMenuItem('Sankey'),
  'Bump Chart': chartMenuItem('Bump Chart'),
  Stream: chartMenuItem('Stream'),
  Sparklines: chartMenuItem('Sparklines'),
  'Time Window': chartMenuItem('Time Window'),
  Venn: chartMenuItem('Venn'),
  Palm: chartMenuItem('Palm'),
  'Parallel Coordinates': chartMenuItem('Parallel Coordinates'),
  'Labelled Scatter': chartMenuItem('Labelled Scatter'),
  'Labelled Bubble': chartMenuItem('Labelled Bubble'),
  Pyramid: chartMenuItem('Pyramid'),
  Mekko: chartMenuItem('Mekko'),
  'Diverging Bar': chartMenuItem('Diverging Bar'),
  'Bar with Skews': chartMenuItem('Bar with Skews'),
  'Bean Plot': chartMenuItem('Bean Plot'),
  '2D Histogram': chartMenuItem('2D Histogram'),
  'Categorised Histogram': chartMenuItem('Categorised Histogram'),
  'Bar Crosstab': chartMenuItem('Bar Crosstab'),
  'Bar Race': chartMenuItem('Bar Race'),
};

const ML_MENU_INITIAL_BODY: Record<string, Record<string, unknown>> = {
  'Gradient Boosting (Classification)': { mode: 'classification' },
  'Gradient Boosting (Regression)': { mode: 'regression' },
  'Neural Network MLP (Classification)': { mode: 'classification' },
  'Neural Network MLP (Regression)': { mode: 'regression' },
};

/** Dialog menu names that open with a field already chosen (TEN-166 driver methods). */
const DIALOG_INITIAL_BODY: Record<string, Record<string, unknown>> = {
  'Shapley Drivers': { method: 'shapley' },
  'PLS Drivers': { method: 'pls' },
  'Ridge Drivers': { method: 'ridge' },
  'Random Forest Drivers': { method: 'random_forest' },
  'Jaccard Drivers': { method: 'jaccard' },
  'Hierarchical Bayes Drivers': { method: 'hb' },
};

export function getDialogInitialBody(name: string): Record<string, unknown> | null {
  return DIALOG_INITIAL_BODY[name] ?? null;
}

export function getAnalysisOpForMenuName(name: string): AnalysisKey | undefined {
  if (name in DIALOG_MENU) return undefined;
  return PRODUCTION_ANALYSIS_LABELS[name];
}

export function isDialogMenuItem(name: string): boolean {
  return name in DIALOG_MENU;
}

export function dialogMenuNames(): string[] {
  return Object.keys(DIALOG_MENU);
}

export function getMenuItemComponent(name: string): AnalysisComponent {
  if (DIALOG_MENU[name]) return DIALOG_MENU[name];

  const op = getAnalysisOpForMenuName(name);
  if (op) return createAnalysisLauncher(op, ML_MENU_INITIAL_BODY[name] ?? null);

  return () => null;
}

export const ANALYSIS_OP_BY_MENU_NAME = PRODUCTION_ANALYSIS_LABELS;
