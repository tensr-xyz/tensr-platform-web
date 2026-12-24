import type { AnalysisReport, DatasetPreview, SchemaColumn } from '@/lib/analysis-report-types';
import { isListedColumn, isWeightColumn, schemaColumnSlotType } from '@/lib/analysis-column-types';
import { columnKind } from '@/lib/column-kind';

export type AnalysisKey =
  | 'descriptives'
  | 'frequencies'
  | 'correlation'
  | 'ttest_independent'
  | 'ttest_paired'
  | 'ttest_one_sample'
  | 'anova_oneway'
  | 'mann_whitney_u'
  | 'kruskal_wallis'
  | 'wilcoxon_signed_rank'
  | 'wilcoxon_one_sample'
  | 'f_test_variances'
  | 'friedman'
  | 'kolmogorov_smirnov'
  | 'reliability_cronbach'
  | 'partial_correlation'
  | 'pca'
  | 'bartlett_sphericity'
  | 'anova_twoway'
  | 'anova_repeated'
  | 'stepwise_regression'
  | 'poisson_regression'
  | 'quasi_poisson_regression'
  | 'multinomial_logit'
  | 'generalized_linear_model'
  | 'compare_models'
  | 'ensemble_models'
  | 'model_simulator'
  | 'propensity_weights'
  | 'cohens_kappa'
  | 'efa'
  | 'discriminant_analysis'
  | 'cluster_analysis'
  | 'hierarchical_cluster'
  | 'mixed_mode_cluster'
  | 'segment_comparison'
  | 'penalty_analysis'
  | 'quad_map'
  | 'segment_typing'
  | 'manova'
  | 'ancova'
  | 'decision_tree'
  | 'linear_regression'
  | 'logistic_regression'
  | 'chi_square'
  | 'banner_table'
  | 'shapiro_wilk'
  | 'sign_test'
  | 'probit_regression'
  | 'mcnemar'
  | 'negative_binomial_regression'
  | 'ordinal_regression'
  | 'median_test'
  | 'runs_test'
  | 'jonckheere_terpstra'
  | 'moses_test'
  | 'cochrans_q'
  | 'canonical_correlation'
  | 'distance_matrix'
  | 'scatterplot_matrix'
  | 'mca'
  | 'tsne'
  | 'multidimensional_scaling'
  | 'hotelling_t2'
  | 'lilliefors_ks'
  | 'random_forest_classification'
  | 'random_forest_regression'
  | 'svm_classification'
  | 'gradient_boosting'
  | 'neural_network_mlp'
  | 'dbscan'
  | 'arima_sarima'
  | 'exponential_smoothing'
  | 'stl_decomposition'
  | 'stationarity_tests'
  | 'autocorrelation'
  | 'kaplan_meier'
  | 'cox_proportional_hazards'
  | 'nelson_aalen'
  | 'linear_mixed_model'
  | 'generalized_linear_mixed_model'
  | 'multilevel_modelling'
  | 'latent_class_analysis'
  | 'confirmatory_factor_analysis'
  | 'structural_equation_modelling'
  | 'fleiss_kappa'
  | 'weighted_kappa'
  | 'kendalls_w'
  | 'fishers_exact'
  | 'odds_ratio'
  | 'relative_risk'
  | 'goodman_kruskal_gamma'
  | 'somers_d'
  | 'goodman_kruskal_lambda'
  | 'mantel_haenszel'
  | 'cochran_armitage'
  | 'loglinear'
  | 'hierarchical_regression'
  | 'anova_mixed'
  | 'anova_threeway'
  | 'moderation_analysis'
  | 'mixed_model'
  | 'gee'
  | 'reliability'
  | 'rm_anova'
  | 'mixed_anova'
  | 'network'
  | 'code_open_text';

export type KolmogorovTestType = 'normality' | 'two_sample';

export function analysisDisplayName(op: string): string {
  const known = ANALYSIS_LABELS[op as AnalysisKey];
  return known || op.replace(/_/g, ' ');
}

export const ANALYSIS_LABELS: Record<AnalysisKey, string> = {
  descriptives: 'Descriptive statistics',
  frequencies: 'Frequencies',
  correlation: 'Bivariate Correlations',
  ttest_independent: 'Independent-Samples T Test',
  ttest_paired: 'Paired-Samples T Test',
  ttest_one_sample: 'One-Sample T Test',
  anova_oneway: 'One-Way ANOVA',
  mann_whitney_u: 'Mann-Whitney U',
  kruskal_wallis: 'Kruskal-Wallis H',
  wilcoxon_signed_rank: 'Wilcoxon Signed-Rank',
  wilcoxon_one_sample: 'One-Sample Wilcoxon',
  f_test_variances: 'F-Test of Two Variances',
  friedman: 'Friedman Test',
  kolmogorov_smirnov: 'Kolmogorov-Smirnov',
  reliability_cronbach: 'Reliability Analysis',
  partial_correlation: 'Partial Correlation',
  pca: 'Principal Component Analysis',
  mca: 'Multiple Correspondence Analysis',
  tsne: 't-SNE',
  distance_matrix: 'Distance Matrix',
  scatterplot_matrix: 'Scatterplot Matrix',
  bartlett_sphericity: 'Bartlett Test of Sphericity',
  anova_twoway: 'Two-Way ANOVA',
  anova_repeated: 'Repeated Measures ANOVA',
  stepwise_regression: 'Stepwise Regression',
  poisson_regression: 'Poisson Regression',
  quasi_poisson_regression: 'Quasi-Poisson Regression',
  multinomial_logit: 'Multinomial Logit',
  generalized_linear_model: 'Generalized Linear Model',
  compare_models: 'Compare Models',
  ensemble_models: 'Ensemble of Models',
  model_simulator: 'Model Simulator',
  propensity_weights: 'Propensity Weights',
  cohens_kappa: "Cohen's Kappa",
  efa: 'Exploratory Factor Analysis',
  discriminant_analysis: 'Discriminant Analysis',
  cluster_analysis: 'Cluster Analysis',
  hierarchical_cluster: 'Hierarchical Cluster Analysis',
  mixed_mode_cluster: 'Mixed-mode Cluster',
  segment_comparison: 'Segment Comparison Table',
  penalty_analysis: 'Penalty Analysis',
  quad_map: 'Importance vs Performance Quad Map',
  segment_typing: 'Segment Typing Tool',
  manova: 'Multivariate ANOVA',
  ancova: 'ANCOVA',
  decision_tree: 'Decision Tree Classification',
  linear_regression: 'Linear Regression',
  logistic_regression: 'Binary Logistic Regression',
  chi_square: 'Chi-square',
  banner_table: 'Custom Tables',
  shapiro_wilk: 'Shapiro–Wilk Test',
  sign_test: 'Sign Test',
  probit_regression: 'Probit Regression',
  mcnemar: 'McNemar Test',
  negative_binomial_regression: 'Negative Binomial Regression',
  ordinal_regression: 'Ordinal Regression',
  median_test: 'Median Test',
  runs_test: 'Runs Test',
  jonckheere_terpstra: 'Jonckheere–Terpstra',
  moses_test: 'Moses Test',
  cochrans_q: "Cochran's Q",
  canonical_correlation: 'Canonical Correlation',
  multidimensional_scaling: 'Multidimensional Scaling (MDS)',
  hotelling_t2: "Hotelling's T²",
  lilliefors_ks: 'Lilliefors K–S',
  random_forest_classification: 'Random Forest Classification',
  random_forest_regression: 'Random Forest Regression',
  svm_classification: 'Support Vector Machine Classification',
  gradient_boosting: 'Gradient Boosting',
  neural_network_mlp: 'Neural Network (MLP)',
  dbscan: 'DBSCAN Clustering',
  arima_sarima: 'ARIMA / SARIMA',
  exponential_smoothing: 'Exponential Smoothing (Holt-Winters)',
  stl_decomposition: 'Seasonal Decomposition (STL)',
  stationarity_tests: 'Stationarity Tests (ADF + KPSS)',
  autocorrelation: 'Autocorrelation (ACF / PACF)',
  kaplan_meier: 'Kaplan-Meier',
  cox_proportional_hazards: 'Cox Proportional Hazards',
  nelson_aalen: 'Nelson-Aalen Estimator',
  linear_mixed_model: 'Linear Mixed Model (LMM)',
  generalized_linear_mixed_model: 'Generalized Linear Mixed Model (GLMM)',
  multilevel_modelling: 'Multilevel Modelling (HLM)',
  latent_class_analysis: 'Latent Class Analysis (LCA)',
  confirmatory_factor_analysis: 'Confirmatory Factor Analysis (CFA)',
  structural_equation_modelling: 'Structural Equation Modelling (SEM)',
  fleiss_kappa: "Fleiss' Kappa",
  weighted_kappa: 'Weighted Kappa',
  kendalls_w: "Kendall's W",
  fishers_exact: "Fisher's Exact Test",
  odds_ratio: 'Odds Ratio',
  relative_risk: 'Relative Risk',
  goodman_kruskal_gamma: 'Goodman-Kruskal Gamma',
  somers_d: "Somers' D",
  goodman_kruskal_lambda: 'Goodman-Kruskal Lambda',
  mantel_haenszel: 'Mantel-Haenszel Trend Test',
  cochran_armitage: 'Cochran-Armitage Trend Test',
  loglinear: 'Loglinear Analysis',
  hierarchical_regression: 'Hierarchical Multiple Regression',
  anova_mixed: 'Mixed ANOVA',
  anova_threeway: 'Three-Way ANOVA',
  moderation_analysis: 'Moderation Analysis',
  mixed_model: 'Mixed Model',
  gee: 'GEE (clustered binary)',
  reliability: 'Reliability',
  rm_anova: 'Repeated Measures ANOVA',
  mixed_anova: 'Mixed ANOVA',
  network: 'Network',
  code_open_text: 'Open-text coding',
};

export const SPSS_MENU_PATHS: Record<AnalysisKey, string> = {
  descriptives: 'Analyze → Descriptive Statistics → Descriptives',
  frequencies: 'Analyze → Descriptive Statistics → Frequencies',
  correlation: 'Analyze → Correlate → Bivariate',
  ttest_independent: 'Analyze → Compare Means → Independent-Samples T Test',
  ttest_paired: 'Analyze → Compare Means → Paired-Samples T Test',
  ttest_one_sample: 'Analyze → Compare Means → One-Sample T Test',
  anova_oneway: 'Analyze → Compare Means → One-Way ANOVA',
  mann_whitney_u: 'Analyze → Nonparametric Tests → 2 Independent Samples',
  kruskal_wallis: 'Analyze → Nonparametric Tests → K Independent Samples',
  wilcoxon_signed_rank: 'Analyze → Nonparametric Tests → 2 Related Samples',
  wilcoxon_one_sample: 'Analyze → Nonparametric Tests → One-Sample Wilcoxon',
  f_test_variances: 'Analyze → Compare Means → F-Test of Two Variances',
  friedman: 'Analyze → Nonparametric Tests → K Related Samples',
  kolmogorov_smirnov: 'Analyze → Nonparametric Tests → K-S',
  reliability_cronbach: 'Analyze → Scale → Reliability Analysis',
  partial_correlation: 'Analyze → Correlate → Partial',
  pca: 'Analyze → Dimension Reduction → PCA',
  mca: 'Analyze → Dimension Reduction → Multiple Correspondence Analysis',
  tsne: 'Analyze → Dimension Reduction → t-SNE',
  distance_matrix: 'Analyze → Correlate → Distance Matrix',
  scatterplot_matrix: 'Analyze → Correlate → Scatterplot Matrix',
  bartlett_sphericity: 'Analyze → Dimension Reduction → Bartlett Test of Sphericity',
  anova_twoway: 'Analyze → General Linear Model → Univariate',
  anova_repeated: 'Analyze → General Linear Model → Repeated Measures',
  stepwise_regression: 'Analyze → Regression → Linear → Stepwise',
  poisson_regression: 'Analyze → Regression → Poisson',
  quasi_poisson_regression: 'Analyze → Regression → Quasi-Poisson',
  multinomial_logit: 'Analyze → Regression → Multinomial Logistic',
  generalized_linear_model: 'Analyze → Regression → Generalized Linear Model',
  compare_models: 'Analyze → Machine Learning → Compare Models',
  ensemble_models: 'Analyze → Machine Learning → Ensemble of Models',
  model_simulator: 'Analyze → Machine Learning → Model Simulator',
  propensity_weights: 'Analyze → Machine Learning → Propensity Weights',
  cohens_kappa: 'Analyze → Descriptive Statistics → Crosstabs → Kappa',
  efa: 'Analyze → Dimension Reduction → Factor',
  discriminant_analysis: 'Analyze → Classify → Discriminant',
  cluster_analysis: 'Analyze → Classify → Hierarchical Cluster',
  hierarchical_cluster: 'Analyze → Classify → Hierarchical Cluster',
  mixed_mode_cluster: 'Analyze → Classify → Hierarchical Cluster',
  segment_comparison: 'Analyze → Segments → Segment Comparison Table',
  segment_typing: 'Analyze → Segments → Segment Typing Tool',
  penalty_analysis: 'Analyze → Key Driver Analysis → Penalty Analysis',
  quad_map: 'Analyze → Key Driver Analysis → Quad Map',
  manova: 'Analyze → General Linear Model → Multivariate',
  ancova: 'Analyze → General Linear Model → Univariate',
  decision_tree: 'Analyze → Classify → Tree',
  linear_regression: 'Analyze → Regression → Linear',
  logistic_regression: 'Analyze → Regression → Binary Logistic',
  chi_square: 'Analyze → Descriptive Statistics → Crosstabs',
  banner_table: 'Analyze → Tables → Custom Tables',
  shapiro_wilk: 'Analyze → Nonparametric Tests → Normality',
  sign_test: 'Analyze → Nonparametric Tests → Related Samples',
  probit_regression: 'Analyze → Regression → Probit',
  mcnemar: 'Analyze → Descriptive Statistics → Crosstabs',
  negative_binomial_regression: 'Analyze → Regression → Negative Binomial',
  ordinal_regression: 'Analyze → Regression → Ordinal',
  median_test: 'Analyze → Compare Means → Median Test',
  runs_test: 'Analyze → Nonparametric Tests → Runs',
  jonckheere_terpstra: 'Analyze → Nonparametric Tests → Jonckheere–Terpstra',
  moses_test: 'Analyze → Nonparametric Tests → Moses',
  cochrans_q: 'Analyze → Nonparametric Tests → Cochran',
  canonical_correlation: 'Analyze → Correlate → Canonical',
  multidimensional_scaling: 'Analyze → Scale → Multidimensional Scaling',
  hotelling_t2: 'Analyze → Compare Means → Hotelling',
  lilliefors_ks: 'Analyze → Nonparametric Tests → Normality',
  random_forest_classification: 'ML → Classification → Random Forest',
  random_forest_regression: 'ML → Regression → Random Forest',
  svm_classification: 'ML → Classification → SVM',
  gradient_boosting: 'ML → Gradient Boosting',
  neural_network_mlp: 'ML → Neural Network',
  dbscan: 'ML → Clustering → DBSCAN',
  arima_sarima: 'Time series → Forecasting → ARIMA / SARIMA',
  exponential_smoothing: 'Time series → Forecasting → Holt-Winters',
  stl_decomposition: 'Time series → Decomposition → STL',
  stationarity_tests: 'Time series → Diagnostics → Stationarity',
  autocorrelation: 'Time series → Diagnostics → ACF / PACF',
  kaplan_meier: 'Analyze → Survival → Kaplan-Meier',
  cox_proportional_hazards: 'Analyze → Survival → Cox PH',
  nelson_aalen: 'Analyze → Survival → Nelson-Aalen',
  linear_mixed_model: 'Multivariate → Mixed Models → LMM',
  generalized_linear_mixed_model: 'Multivariate → Mixed Models → GLMM',
  multilevel_modelling: 'Multivariate → Mixed Models → HLM',
  latent_class_analysis: 'Multivariate → Latent Class Analysis',
  confirmatory_factor_analysis: 'Multivariate → CFA',
  structural_equation_modelling: 'Multivariate → SEM',
  fleiss_kappa: 'Analyze → Scale → Fleiss Kappa',
  weighted_kappa: 'Analyze → Scale → Weighted Kappa',
  kendalls_w: 'Analyze → Scale → Kendall W',
  fishers_exact: 'Analyze → Descriptive Statistics → Crosstabs → Exact',
  odds_ratio: 'Analyze → Descriptive Statistics → Odds Ratio',
  relative_risk: 'Analyze → Descriptive Statistics → Relative Risk',
  goodman_kruskal_gamma: 'Analyze → Correlate → Gamma',
  somers_d: 'Analyze → Correlate → Somers D',
  goodman_kruskal_lambda: 'Analyze → Correlate → Lambda',
  mantel_haenszel: 'Analyze → Correlate → Mantel-Haenszel Trend',
  cochran_armitage: 'Analyze → Correlate → Cochran-Armitage Trend',
  loglinear: 'Analyze → Loglinear → General',
  hierarchical_regression: 'Analyze → Regression → Linear → Hierarchical',
  anova_mixed: 'Analyze → General Linear Model → Mixed ANOVA',
  anova_threeway: 'Analyze → General Linear Model → Three-Way ANOVA',
  moderation_analysis: 'Analyze → Regression → Moderation',
  mixed_model: 'Analyze → Mixed Models → Mixed Model',
  gee: 'Analyze → Generalized Linear Models → GEE',
  reliability: 'Analyze → Scale → Reliability Analysis',
  rm_anova: 'Analyze → General Linear Model → Repeated Measures',
  mixed_anova: 'Analyze → General Linear Model → Mixed ANOVA',
  network: 'Analyze → Network → Centrality',
  code_open_text: 'Analyze → Text → Code open text',
};

/** Category ids for the command palette (display order). */
export const PALETTE_CATEGORY_ORDER = [
  'describe',
  'compare',
  'relationships',
  'prediction',
  'frequencies',
] as const;
export type PaletteCategoryId = (typeof PALETTE_CATEGORY_ORDER)[number];

export const PALETTE_CATEGORY_TITLES: Record<PaletteCategoryId, string> = {
  describe: 'Describe data',
  compare: 'Compare groups',
  relationships: 'Relationships',
  prediction: 'Prediction',
  frequencies: 'Frequencies',
};

export const ANALYSIS_PALETTE_CATEGORY: Record<AnalysisKey, PaletteCategoryId> = {
  descriptives: 'describe',
  frequencies: 'frequencies',
  ttest_independent: 'compare',
  ttest_paired: 'compare',
  ttest_one_sample: 'compare',
  anova_oneway: 'compare',
  mann_whitney_u: 'compare',
  kruskal_wallis: 'compare',
  wilcoxon_signed_rank: 'compare',
  wilcoxon_one_sample: 'compare',
  f_test_variances: 'compare',
  friedman: 'compare',
  kolmogorov_smirnov: 'compare',
  reliability_cronbach: 'describe',
  partial_correlation: 'relationships',
  distance_matrix: 'relationships',
  scatterplot_matrix: 'relationships',
  pca: 'describe',
  mca: 'describe',
  tsne: 'describe',
  bartlett_sphericity: 'describe',
  anova_twoway: 'compare',
  anova_repeated: 'compare',
  stepwise_regression: 'prediction',
  poisson_regression: 'prediction',
  quasi_poisson_regression: 'prediction',
  multinomial_logit: 'prediction',
  generalized_linear_model: 'prediction',
  compare_models: 'prediction',
  ensemble_models: 'prediction',
  model_simulator: 'prediction',
  propensity_weights: 'prediction',
  cohens_kappa: 'frequencies',
  efa: 'describe',
  discriminant_analysis: 'compare',
  cluster_analysis: 'describe',
  hierarchical_cluster: 'describe',
  mixed_mode_cluster: 'describe',
  segment_comparison: 'describe',
  segment_typing: 'describe',
  penalty_analysis: 'relationships',
  quad_map: 'relationships',
  manova: 'compare',
  ancova: 'compare',
  decision_tree: 'prediction',
  correlation: 'relationships',
  linear_regression: 'prediction',
  logistic_regression: 'prediction',
  chi_square: 'frequencies',
  banner_table: 'frequencies',
  shapiro_wilk: 'compare',
  sign_test: 'compare',
  probit_regression: 'prediction',
  mcnemar: 'frequencies',
  negative_binomial_regression: 'prediction',
  ordinal_regression: 'prediction',
  median_test: 'compare',
  runs_test: 'compare',
  jonckheere_terpstra: 'compare',
  moses_test: 'compare',
  cochrans_q: 'compare',
  canonical_correlation: 'relationships',
  multidimensional_scaling: 'describe',
  hotelling_t2: 'compare',
  lilliefors_ks: 'compare',
  random_forest_classification: 'prediction',
  random_forest_regression: 'prediction',
  svm_classification: 'prediction',
  gradient_boosting: 'prediction',
  neural_network_mlp: 'prediction',
  dbscan: 'describe',
  arima_sarima: 'prediction',
  exponential_smoothing: 'prediction',
  stl_decomposition: 'describe',
  stationarity_tests: 'describe',
  autocorrelation: 'describe',
  kaplan_meier: 'prediction',
  cox_proportional_hazards: 'prediction',
  nelson_aalen: 'prediction',
  linear_mixed_model: 'prediction',
  generalized_linear_mixed_model: 'prediction',
  multilevel_modelling: 'prediction',
  latent_class_analysis: 'describe',
  confirmatory_factor_analysis: 'describe',
  structural_equation_modelling: 'relationships',
  fleiss_kappa: 'frequencies',
  weighted_kappa: 'frequencies',
  kendalls_w: 'frequencies',
  fishers_exact: 'frequencies',
  odds_ratio: 'frequencies',
  relative_risk: 'frequencies',
  goodman_kruskal_gamma: 'relationships',
  somers_d: 'relationships',
  goodman_kruskal_lambda: 'relationships',
  mantel_haenszel: 'relationships',
  cochran_armitage: 'relationships',
  loglinear: 'frequencies',
  hierarchical_regression: 'prediction',
  anova_mixed: 'compare',
  anova_threeway: 'compare',
  moderation_analysis: 'prediction',
  mixed_model: 'prediction',
  gee: 'prediction',
  reliability: 'describe',
  rm_anova: 'compare',
  mixed_anova: 'compare',
  network: 'relationships',
  code_open_text: 'describe',
};

export const HISTORY_LIMIT = 20;
export const MAX_OPEN_DATASET_TABS = 8;

export type HistoryEntry = {
  id: string;
  iso: string;
  op: AnalysisKey;
  body: Record<string, unknown>;
  result: Record<string, unknown>;
  report: AnalysisReport;
};

export function isAnalysisKey(v: string | null | undefined): v is AnalysisKey {
  return !!v && v in ANALYSIS_LABELS;
}

export function parseCols(s: string): string[] | undefined {
  const p = s
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);
  return p.length ? p : undefined;
}

export type ConfidenceLevelKey = '0.9' | '0.95' | '0.99';

export type AnovaPostHocKey = 'none' | 'tukey' | 'bonferroni' | 'scheffe' | 'games_howell';

export type AnalysisFormSetters = {
  setSelectedCols: (cols: string[]) => void;
  setGroupCol: (s: string) => void;
  setValueCol: (s: string) => void;
  setDepCol: (s: string) => void;
  setIndependentCols: (cols: string[]) => void;
  setChiA: (s: string) => void;
  setChiB: (s: string) => void;
  setAnovaPostHoc: (v: AnovaPostHocKey) => void;
  setCorrelationMethod: (v: 'pearson' | 'spearman' | 'kendall') => void;
  setConfidenceLevel: (v: ConfidenceLevelKey) => void;
  setPairedBeforeCol: (v: string) => void;
  setPairedAfterCol: (v: string) => void;
  setOneSampleCol: (v: string) => void;
  setHypothesizedMean: (v: string) => void;
  setWeightCol?: (s: string) => void;
};

export function applyBodyToForm(
  op: AnalysisKey,
  body: Record<string, unknown>,
  setters: AnalysisFormSetters
) {
  const {
    setSelectedCols,
    setGroupCol,
    setValueCol,
    setDepCol,
    setIndependentCols,
    setChiA,
    setChiB,
    setAnovaPostHoc,
    setCorrelationMethod,
    setConfidenceLevel,
    setPairedBeforeCol,
    setPairedAfterCol,
    setOneSampleCol,
    setHypothesizedMean,
  } = setters;
  if (op === 'descriptives' || op === 'correlation') {
    const cols = body.columns as string[] | undefined;
    setSelectedCols(cols?.length ? cols : []);
    if (op === 'descriptives') {
      const weight = body.weight_column ?? body.weight;
      if (typeof weight === 'string') setters.setWeightCol?.(weight);
    }
    if (op === 'correlation') {
      const method = body.method;
      if (method === 'pearson' || method === 'spearman' || method === 'kendall')
        setCorrelationMethod(method);
    }
  }
  if (
    op === 'ttest_independent' ||
    op === 'anova_oneway' ||
    op === 'mann_whitney_u' ||
    op === 'kruskal_wallis'
  ) {
    if (typeof body.group_column === 'string') setGroupCol(body.group_column);
    if (typeof body.value_column === 'string') setValueCol(body.value_column);
    if (typeof body.confidence_level === 'number') {
      const cl = body.confidence_level;
      if (cl === 0.9) setConfidenceLevel('0.9');
      else if (cl === 0.99) setConfidenceLevel('0.99');
      else setConfidenceLevel('0.95');
    }
  }
  if (op === 'ttest_paired' || op === 'wilcoxon_signed_rank') {
    if (typeof body.before_column === 'string') setPairedBeforeCol(body.before_column);
    if (typeof body.after_column === 'string') setPairedAfterCol(body.after_column);
    if (typeof body.confidence_level === 'number') {
      const cl = body.confidence_level;
      if (cl === 0.9) setConfidenceLevel('0.9');
      else if (cl === 0.99) setConfidenceLevel('0.99');
      else setConfidenceLevel('0.95');
    }
  }
  if (op === 'anova_oneway') {
    const ph = body.post_hoc;
    if (ph === 'tukey' || ph === 'none' || ph === 'bonferroni' || ph === 'scheffe')
      setAnovaPostHoc(ph);
  }
  if (
    op === 'linear_regression' ||
    op === 'logistic_regression' ||
    op === 'poisson_regression' ||
    op === 'quasi_poisson_regression' ||
    op === 'multinomial_logit' ||
    op === 'probit_regression' ||
    op === 'negative_binomial_regression' ||
    op === 'ordinal_regression'
  ) {
    if (typeof body.dependent === 'string') setDepCol(body.dependent);
    const inds = body.independents as string[] | undefined;
    setIndependentCols(inds ?? []);
  }
  if (op === 'canonical_correlation') {
    const setA = body.set_a as string[] | undefined;
    const setB = body.set_b as string[] | undefined;
    if (setA?.length) setSelectedCols(setA);
    if (setB?.length) setIndependentCols(setB);
  }
  if (op === 'shapiro_wilk' || op === 'lilliefors_ks' || op === 'runs_test') {
    if (typeof body.column === 'string') setOneSampleCol(body.column);
  }
  if (op === 'banner_table') {
    const stubList = Array.isArray(body.stubs) ? body.stubs[0] : undefined;
    const bannerList = Array.isArray(body.banner) ? body.banner[0] : undefined;
    const stub =
      body.stub_column ??
      body.column_a ??
      (stubList && typeof stubList === 'object'
        ? (stubList as { column?: unknown }).column
        : undefined);
    const banner =
      body.banner_column ??
      body.column_b ??
      (bannerList && typeof bannerList === 'object'
        ? (bannerList as { column?: unknown }).column
        : undefined);
    if (typeof stub === 'string') setChiA(stub);
    if (typeof banner === 'string') setChiB(banner);
  }
  if (op === 'chi_square') {
    if (typeof body.column_a === 'string') setChiA(body.column_a);
    if (typeof body.column_b === 'string') setChiB(body.column_b);
  }
  if (
    op === 'friedman' ||
    op === 'reliability_cronbach' ||
    op === 'pca' ||
    op === 'mca' ||
    op === 'tsne' ||
    op === 'distance_matrix' ||
    op === 'scatterplot_matrix' ||
    op === 'bartlett_sphericity' ||
    op === 'efa' ||
    op === 'anova_repeated' ||
    op === 'manova' ||
    op === 'cluster_analysis' ||
    op === 'discriminant_analysis' ||
    op === 'cochrans_q' ||
    op === 'multidimensional_scaling' ||
    op === 'hotelling_t2'
  ) {
    const cols = body.measure_columns as string[] | undefined;
    const relCols = body.columns as string[] | undefined;
    const pcaCols = body.columns as string[] | undefined;
    const depCols = body.dependent_columns as string[] | undefined;
    setSelectedCols(
      cols?.length
        ? cols
        : depCols?.length
          ? depCols
          : relCols?.length
            ? relCols
            : pcaCols?.length
              ? pcaCols
              : []
    );
  }
  if (op === 'partial_correlation') {
    if (typeof body.column_x === 'string') setPairedBeforeCol(body.column_x);
    if (typeof body.column_y === 'string') setPairedAfterCol(body.column_y);
    const controls = body.control_columns as string[] | undefined;
    setIndependentCols(controls ?? []);
  }
  if (op === 'chi_square') {
    if (typeof body.column_a === 'string') setChiA(body.column_a);
    if (typeof body.column_b === 'string') setChiB(body.column_b);
  }
  if (op === 'banner_table') {
    const stub = body.stub_column ?? body.column_a;
    const banner = body.banner_column ?? body.column_b;
    if (typeof stub === 'string') setChiA(stub);
    if (typeof banner === 'string') setChiB(banner);
  }
  if (op === 'cohens_kappa' || op === 'mcnemar') {
    if (typeof body.column_a === 'string') setChiA(body.column_a);
    if (typeof body.column_b === 'string') setChiB(body.column_b);
  }
  if (op === 'kolmogorov_smirnov') {
    if (typeof body.column_a === 'string') setPairedBeforeCol(body.column_a);
    if (typeof body.column_b === 'string') setPairedAfterCol(body.column_b);
  }
  if (op === 'ttest_one_sample' || op === 'wilcoxon_one_sample') {
    if (typeof body.value_column === 'string') setOneSampleCol(body.value_column);
    const hypothesized = body.hypothesized_mean ?? body.hypothesized_value;
    if (typeof hypothesized === 'number') setHypothesizedMean(String(hypothesized));
    if (typeof body.confidence_level === 'number') {
      const cl = body.confidence_level;
      if (cl === 0.9) setConfidenceLevel('0.9');
      else if (cl === 0.99) setConfidenceLevel('0.99');
      else setConfidenceLevel('0.95');
    }
  }
}

export function formatVariablesLine(op: AnalysisKey, body: Record<string, unknown>): string {
  if (op === 'descriptives' || op === 'correlation') {
    const cols = body.columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : 'All applicable columns';
  }
  if (op === 'ttest_independent') {
    return `${body.value_column} by ${body.group_column}`;
  }
  if (op === 'ttest_paired' || op === 'wilcoxon_signed_rank') {
    return `${body.before_column} vs ${body.after_column}`;
  }
  if (op === 'friedman') {
    const cols = body.measure_columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : '';
  }
  if (op === 'reliability_cronbach') {
    const cols = body.columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : '';
  }
  if (op === 'kolmogorov_smirnov') {
    if (body.test_type === 'normality') return String(body.column_a);
    return `${body.column_a} vs ${body.column_b}`;
  }
  if (op === 'partial_correlation') {
    return `${body.column_x} | controls: ${(body.control_columns as string[] | undefined)?.join(', ') || 'none'}`;
  }
  if (op === 'pca') {
    const cols = body.columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : '';
  }
  if (op === 'bartlett_sphericity') {
    const cols = body.columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : '';
  }
  if (op === 'anova_twoway') {
    return `${body.value_column} by ${body.factor_a} × ${body.factor_b}`;
  }
  if (op === 'anova_repeated') {
    return `subject ${body.subject_column}; ${(body.measure_columns as string[] | undefined)?.join(', ')}`;
  }
  if (op === 'cohens_kappa') {
    return `${body.column_a} vs ${body.column_b}`;
  }
  if (op === 'efa') {
    const cols = body.columns as string[] | undefined;
    return cols?.length ? cols.join(', ') : '';
  }
  if (op === 'discriminant_analysis') {
    return `${body.group_column} · ${(body.columns as string[] | undefined)?.join(', ') || ''}`;
  }
  if (op === 'cluster_analysis') {
    return `${body.method} · k=${body.n_clusters}`;
  }
  if (op === 'manova') {
    return `${body.group_column} · ${(body.dependent_columns as string[] | undefined)?.join(', ') || ''}`;
  }
  if (op === 'ancova') {
    return `${body.outcome_column} by ${body.group_column} | ${body.covariate_column}`;
  }
  if (op === 'decision_tree') {
    const inds = (body.independents as string[] | undefined) ?? [];
    return `${body.dependent} ~ ${inds.join(', ')}`;
  }
  if (
    op === 'random_forest_classification' ||
    op === 'random_forest_regression' ||
    op === 'svm_classification' ||
    op === 'gradient_boosting' ||
    op === 'neural_network_mlp'
  ) {
    const inds = (body.independents as string[] | undefined) ?? [];
    const mode = body.mode ? ` · ${body.mode}` : '';
    return `${body.dependent} ~ ${inds.join(', ')}${mode}`;
  }
  if (op === 'dbscan') {
    const cols = (body.columns as string[] | undefined) ?? [];
    return `${cols.join(', ')} · ε=${body.epsilon ?? 0.5}`;
  }
  if (
    op === 'arima_sarima' ||
    op === 'exponential_smoothing' ||
    op === 'stl_decomposition' ||
    op === 'stationarity_tests' ||
    op === 'autocorrelation'
  ) {
    const date = body.date_column ? ` · ${body.date_column}` : '';
    return `${body.target_column}${date}`;
  }
  if (op === 'kaplan_meier') {
    const g = body.group_column ? ` · ${body.group_column}` : '';
    return `${body.duration_column} / ${body.event_column}${g}`;
  }
  if (op === 'cox_proportional_hazards') {
    const cov = (body.covariates as string[] | undefined) ?? [];
    return `${body.duration_column} ~ ${cov.join(', ')}`;
  }
  if (op === 'nelson_aalen') {
    return `${body.duration_column} / ${body.event_column}`;
  }
  if (op === 'linear_mixed_model' || op === 'generalized_linear_mixed_model') {
    const fixed = (body.fixed_effects as string[] | undefined) ?? [];
    return `${body.dependent} ~ ${fixed.join(', ')} | ${body.group_column}`;
  }
  if (op === 'multilevel_modelling') {
    const preds = (body.level1_predictors as string[] | undefined) ?? [];
    return `${body.outcome_column} ~ ${preds.join(', ')} | ${body.level2_group_column}`;
  }
  if (op === 'latent_class_analysis') {
    const ind = (body.indicators as string[] | undefined) ?? [];
    return `${ind.join(', ')} · k=${body.n_classes ?? 2}`;
  }
  if (op === 'confirmatory_factor_analysis' || op === 'structural_equation_modelling') {
    return String(body.model_spec ?? '').split('\n')[0] || '';
  }
  if (op === 'anova_oneway') {
    const base = `${body.value_column} by ${body.group_column}`;
    return body.post_hoc === 'tukey' ? `${base} · Tukey HSD` : base;
  }
  if (op === 'linear_regression') {
    const inds = (body.independents as string[] | undefined) ?? [];
    const method = body.method && body.method !== 'enter' ? ` · ${body.method}` : '';
    return `${body.dependent} ~ ${inds.join(', ')}${method}`;
  }
  if (op === 'logistic_regression') {
    const inds = (body.independents as string[] | undefined) ?? [];
    return `logit(${body.dependent}) ~ ${inds.join(', ')}`;
  }
  if (op === 'multinomial_logit') {
    const inds = (body.independents as string[] | undefined) ?? [];
    return `mlogit(${body.dependent}) ~ ${inds.join(', ')}`;
  }
  if (op === 'poisson_regression' || op === 'quasi_poisson_regression') {
    const inds = (body.independents as string[] | undefined) ?? [];
    return `${body.dependent} ~ ${inds.join(', ')}`;
  }
  if (op === 'chi_square') {
    return `${body.column_a} × ${body.column_b}`;
  }
  if (op === 'ttest_one_sample') {
    return `${body.value_column} vs μ = ${body.hypothesized_mean}`;
  }
  if (op === 'wilcoxon_one_sample') {
    return `${body.value_column} vs ${body.hypothesized_value ?? body.hypothesized_mean}`;
  }
  if (op === 'f_test_variances') {
    return `${body.value_column} by ${body.group_column}`;
  }
  return '';
}

function confidenceLevelNumber(key: ConfidenceLevelKey): number {
  return Number(key) || 0.95;
}

/** Parse `theme: word1, word2` lines into a lexicon map for keyword coding. */
export function parseOpenTextLexicon(raw: string): Record<string, string[]> {
  const lexicon: Record<string, string[]> = {};
  for (const line of (raw || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colon = trimmed.indexOf(':');
    if (colon <= 0) continue;
    const theme = trimmed.slice(0, colon).trim();
    const words = trimmed
      .slice(colon + 1)
      .split(',')
      .map(w => w.trim())
      .filter(Boolean);
    if (!theme || !words.length) continue;
    lexicon[theme] = words;
  }
  return lexicon;
}

/** Only the variables this model can save, in a stable order. Nothing chosen sends nothing. */
export function savedVariablesPayload(
  chosen: readonly SaveModelVariableKey[],
  allowed: readonly SaveModelVariableKey[]
): { save_variables?: SaveModelVariableKey[] } {
  const keep = allowed.filter(key => chosen.includes(key));
  return keep.length ? { save_variables: keep } : {};
}

/**
 * Which two dimensions the map shows (1 = first). Blank keeps the first two, so nothing is sent.
 * Whole numbers from 1 up; anything else is left out rather than guessed.
 */
export function mapDimensionsPayload(form: Pick<AnalysisFormState, 'mapAcross' | 'mapUp'>): {
  plot_x?: number;
  plot_y?: number;
} {
  const whole = (text: string): number | undefined => {
    const value = text.trim() ? Number(text) : NaN;
    return Number.isInteger(value) && value >= 1 ? value : undefined;
  };
  const across = whole(form.mapAcross);
  const up = whole(form.mapUp);
  return {
    ...(across != null ? { plot_x: across } : {}),
    ...(up != null ? { plot_y: up } : {}),
  };
}

/**
 * Save as variables for a segmentation. Saving is the default, so only a choice to skip it, or a
 * name typed for the variable, is sent.
 */
export function membershipPayload(
  form: Pick<AnalysisFormState, 'saveMembership' | 'membershipName'>
): { save_membership?: false; membership_name?: string } {
  if (!form.saveMembership) return { save_membership: false };
  const name = form.membershipName.replace(/\s+/g, ' ').trim().slice(0, 80);
  return name ? { membership_name: name } : {};
}

function deriveBinaryPayload(form: AnalysisFormState): Record<string, unknown> {
  if (form.logisticDeriveMethod === 'none') return {};
  return {
    derive_binary_from: { column: form.depCol, method: form.logisticDeriveMethod },
    save_derived_variable: form.saveDerivedVariable,
  };
}

function requestedWeight(column: string): { weight_column: string } {
  const name = column.trim();
  return { weight_column: name || 'none' };
}

export function buildBodyFromForm(form: AnalysisFormState): Record<string, unknown> {
  const {
    analysis,
    selectedCols,
    groupCol,
    valueCol,
    depCol,
    independentCols,
    chiA,
    chiB,
    anovaPostHoc,
    correlationMethod,
    correlationSignificance,
    flagSignificantCorrelations,
    confidenceLevel,
    pairedBeforeCol,
    pairedAfterCol,
    oneSampleCol,
    hypothesizedMean,
    hypothesizedDifference,
    groupValues,
    descriptiveStats,
    anovaEffectSize,
    anovaDescriptivesByGroup,
    anovaHomogeneity,
    anovaWelchCorrection,
    anovaMissingValues,
    anovaOutputChart,
    kruskalPostHoc,
    regressionMethod,
    regressionIncludeConstant,
    regressionMissingValues,
    removeOutliers,
    regressionResidualPlots,
    regressionRobustSe,
    saveModelVariables,
    regressionCollinearity,
    logisticCutoff,
    logisticMaxIterations,
    logisticHosmerLemeshow,
    logisticIncludeConstant,
    ksTestType,
    factorBCol,
    subjectCol,
    pcaNComponents,
    nClusters,
    anovaInteraction,
    covariateCol,
    clusterMethod,
    clusterStandardize,
    treeMaxDepth,
    treeMinSamplesLeaf,
    chiIncludePhi,
    chiIncludeCramersV,
    chiUseFishersExact,
    kappaWeights,
    factorCCol,
    runsTestCutoff,
    mlMode,
    dbscanEpsilon,
    dbscanMinSamples,
    dateCol,
    seasonalPeriod,
    forecastSteps,
    acfMaxLags,
    durationCol,
    eventCol,
    semModelSpec,
    glmmFamily,
    clusterByCol,
    randomSlopeCols,
    reml,
    networkIngest,
    networkWeightCol,
    openTextLexicon,
  } = form;

  if (analysis === 'descriptives' || analysis === 'frequencies') {
    const statistics = (Object.entries(descriptiveStats) as [DescriptiveStatKey, boolean][])
      .filter(([, on]) => on)
      .map(([key]) => key);
    return {
      columns: selectedCols.length ? selectedCols : undefined,
      statistics: statistics.length ? statistics : undefined,
      ...requestedWeight(form.weightCol),
    };
  }
  if (analysis === 'correlation') {
    return {
      columns: selectedCols.length ? selectedCols : undefined,
      method: correlationMethod,
      significance_alpha: 1 - confidenceLevelNumber(confidenceLevel),
      tail: correlationSignificance,
      flag_significant: flagSignificantCorrelations,
    };
  }
  if (analysis === 'ttest_independent') {
    const gv = groupValues
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    return {
      group_column: groupCol,
      value_column: valueCol,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      hypothesized_difference: Number(hypothesizedDifference) || 0,
      missing_values: anovaMissingValues,
      ...(gv.length === 2 ? { group_values: gv } : {}),
      ...requestedWeight(form.weightCol),
    };
  }
  if (analysis === 'ttest_paired') {
    return {
      before_column: pairedBeforeCol,
      after_column: pairedAfterCol,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'anova_oneway') {
    const postHoc =
      anovaPostHoc === 'tukey' ||
      anovaPostHoc === 'bonferroni' ||
      anovaPostHoc === 'scheffe' ||
      anovaPostHoc === 'games_howell'
        ? anovaPostHoc
        : 'none';
    return {
      group_column: groupCol,
      value_column: valueCol,
      post_hoc: postHoc,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_group_descriptives: anovaDescriptivesByGroup,
      homogeneity_test: anovaHomogeneity,
      use_welch: anovaWelchCorrection,
      effect_size: anovaEffectSize,
      missing_values: anovaMissingValues,
      output_chart: anovaOutputChart,
      ...requestedWeight(form.weightCol),
    };
  }
  if (analysis === 'mann_whitney_u') {
    return { group_column: groupCol, value_column: valueCol };
  }
  if (analysis === 'kruskal_wallis') {
    return {
      group_column: groupCol,
      value_column: valueCol,
      post_hoc: kruskalPostHoc,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'wilcoxon_signed_rank') {
    return {
      before_column: pairedBeforeCol,
      after_column: pairedAfterCol,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'wilcoxon_one_sample') {
    return {
      value_column: oneSampleCol,
      hypothesized_value: Number(hypothesizedMean),
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'f_test_variances') {
    return {
      value_column: valueCol,
      group_column: groupCol,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'friedman') {
    if (selectedCols.length < 3) throw new Error('Select at least three measure columns');
    return { measure_columns: selectedCols };
  }
  if (analysis === 'kolmogorov_smirnov') {
    if (ksTestType === 'normality') {
      return { test_type: 'normality', column_a: pairedBeforeCol };
    }
    return { test_type: 'two_sample', column_a: pairedBeforeCol, column_b: pairedAfterCol };
  }
  if (analysis === 'reliability_cronbach') {
    if (selectedCols.length < 2) throw new Error('Select at least two items');
    return { columns: selectedCols };
  }
  if (analysis === 'partial_correlation') {
    return {
      column_x: pairedBeforeCol,
      column_y: pairedAfterCol,
      control_columns: independentCols,
      method: correlationMethod,
    };
  }
  if (analysis === 'pca') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    const n = pcaNComponents.trim() ? Number(pcaNComponents) : undefined;
    return {
      columns: selectedCols,
      n_components: n && !Number.isNaN(n) ? n : undefined,
      save_scores: form.saveScores !== false,
      ...(form.scoresName?.trim() ? { scores_name: form.scoresName.trim() } : {}),
      ...mapDimensionsPayload(form),
    };
  }
  if (analysis === 'mca') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    const n = pcaNComponents.trim() ? Number(pcaNComponents) : 2;
    return {
      columns: selectedCols,
      n_components: n && !Number.isNaN(n) ? n : 2,
      save_scores: form.saveScores !== false,
      ...(form.scoresName?.trim() ? { scores_name: form.scoresName.trim() } : {}),
    };
  }
  if (analysis === 'tsne') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    const perp = Number(form.tsnePerplexity || '30');
    return {
      columns: selectedCols,
      perplexity: Number.isFinite(perp) && perp > 1 ? perp : 30,
      save_scores: form.saveScores !== false,
      ...(form.scoresName?.trim() ? { scores_name: form.scoresName.trim() } : {}),
    };
  }
  if (analysis === 'distance_matrix') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    return {
      columns: selectedCols,
      metric: form.distanceMetric || 'euclidean',
    };
  }
  if (analysis === 'scatterplot_matrix') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    return { columns: selectedCols };
  }
  if (analysis === 'bartlett_sphericity') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    return { columns: selectedCols };
  }
  if (analysis === 'anova_twoway') {
    return {
      factor_a: groupCol,
      factor_b: factorBCol,
      value_column: valueCol,
      include_interaction: anovaInteraction,
    };
  }
  if (analysis === 'anova_repeated') {
    if (!subjectCol.trim()) throw new Error('Select a subject ID column');
    if (selectedCols.length < 2) throw new Error('Select at least two measure columns');
    return { subject_column: subjectCol, measure_columns: selectedCols };
  }
  if (analysis === 'poisson_regression' || analysis === 'quasi_poisson_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
    };
  }
  if (analysis === 'multinomial_logit') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
    };
  }
  if (analysis === 'cohens_kappa') {
    return { column_a: chiA, column_b: chiB };
  }
  if (analysis === 'efa') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    const n = pcaNComponents.trim() ? Number(pcaNComponents) : undefined;
    return {
      columns: selectedCols,
      n_factors: n && !Number.isNaN(n) ? n : undefined,
    };
  }
  if (analysis === 'discriminant_analysis') {
    if (!groupCol.trim()) throw new Error('Select a grouping variable');
    const features = selectedCols.length >= 1 ? selectedCols : independentCols;
    if (features.length < 1) throw new Error('Select at least one predictor');
    return { group_column: groupCol, columns: features, feature_columns: features };
  }
  if (analysis === 'cluster_analysis') {
    if (selectedCols.length < 1) throw new Error('Select at least one variable');
    const k = nClusters.trim() ? Number(nClusters) : 3;
    return {
      columns: selectedCols,
      method: clusterMethod,
      n_clusters: !Number.isNaN(k) && k >= 2 ? k : 3,
      standardize: clusterStandardize,
      ...membershipPayload(form),
    };
  }
  if (analysis === 'hierarchical_cluster') {
    if (selectedCols.length < 1) throw new Error('Select at least one variable');
    const k = nClusters.trim() ? Number(nClusters) : 3;
    return {
      columns: selectedCols,
      n_clusters: !Number.isNaN(k) && k >= 2 ? k : 3,
      standardize: clusterStandardize,
      missing_handling: 'listwise',
      ...membershipPayload(form),
    };
  }
  if (analysis === 'mixed_mode_cluster') {
    if (selectedCols.length < 1) throw new Error('Select at least one variable');
    const k = nClusters.trim() ? Number(nClusters) : 3;
    return {
      columns: selectedCols,
      n_clusters: !Number.isNaN(k) && k >= 2 ? k : 3,
      standardize: clusterStandardize,
      missing_handling: 'impute_mar',
      ...membershipPayload(form),
    };
  }
  if (analysis === 'segment_comparison') {
    const segments =
      selectedCols.length >= 2 ? selectedCols : independentCols.length >= 2 ? independentCols : [];
    if (segments.length < 2) throw new Error('Select at least two segment columns');
    return { segment_columns: segments };
  }
  if (analysis === 'penalty_analysis') {
    if (!depCol.trim()) throw new Error('Select an outcome variable');
    if (!independentCols.length) throw new Error('Add at least one attribute');
    return { outcome: depCol, attributes: independentCols };
  }
  if (analysis === 'quad_map') {
    if (!depCol.trim()) throw new Error('Select an outcome variable');
    if (!independentCols.length) throw new Error('Add at least one driver');
    return { outcome: depCol, drivers: independentCols };
  }
  if (analysis === 'segment_typing') {
    if (!groupCol.trim()) throw new Error('Select a segment column');
    const candidates = independentCols.length ? independentCols : selectedCols;
    if (!candidates.length) throw new Error('Add at least one candidate question');
    return {
      group_column: groupCol,
      candidates,
      ...membershipPayload(form),
    };
  }
  if (analysis === 'manova') {
    if (!groupCol.trim()) throw new Error('Select a grouping variable');
    if (selectedCols.length < 2) throw new Error('Select at least two dependent variables');
    return { group_column: groupCol, dependent_columns: selectedCols };
  }
  if (analysis === 'ancova') {
    if (!groupCol.trim() || !valueCol.trim() || !covariateCol.trim()) {
      throw new Error('Select group, outcome, and covariate');
    }
    return {
      group_column: groupCol,
      outcome_column: valueCol,
      covariate_column: covariateCol,
      include_interaction: anovaInteraction,
    };
  }
  if (analysis === 'decision_tree') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    const depth = treeMaxDepth.trim() ? Number(treeMaxDepth) : null;
    const leaf = treeMinSamplesLeaf.trim() ? Number(treeMinSamplesLeaf) : 5;
    return {
      dependent: depCol,
      independents: independentCols,
      max_depth: depth != null && !Number.isNaN(depth) ? depth : null,
      min_samples_leaf: leaf && !Number.isNaN(leaf) ? leaf : 5,
    };
  }
  if (analysis === 'linear_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
      method: regressionMethod,
      missing_values: regressionMissingValues,
      residual_plots: regressionResidualPlots,
      collinearity_diagnostics: regressionCollinearity,
      ...(removeOutliers ? { remove_outliers: true } : {}),
      ...(clusterByCol.trim() ? { cluster_by: clusterByCol } : {}),
      ...(regressionRobustSe !== 'none' && !clusterByCol.trim()
        ? { robust_se: regressionRobustSe }
        : {}),
      ...savedVariablesPayload(saveModelVariables, ['fitted', 'predicted', 'residuals']),
      weight: form.weightCol.trim() || 'none',
    };
  }
  if (analysis === 'stepwise_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    const method =
      regressionMethod === 'forward' ||
      regressionMethod === 'backward' ||
      regressionMethod === 'stepwise'
        ? regressionMethod
        : 'stepwise';
    return {
      dependent: depCol,
      independents: independentCols,
      method,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
      missing_values: regressionMissingValues,
      collinearity_diagnostics: regressionCollinearity,
    };
  }
  if (analysis === 'logistic_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      classification_cutoff: Number(logisticCutoff) || 0.5,
      max_iter: Number(logisticMaxIterations) || 20,
      include_constant: logisticIncludeConstant,
      hosmer_lemeshow: logisticHosmerLemeshow,
      ...(clusterByCol.trim() ? { cluster_by: clusterByCol } : {}),
      ...(regressionRobustSe !== 'none' && !clusterByCol.trim()
        ? { robust_se: regressionRobustSe }
        : {}),
      ...savedVariablesPayload(saveModelVariables, ['probability', 'predicted_class', 'residuals']),
      ...deriveBinaryPayload(form),
      ...requestedWeight(form.weightCol),
    };
  }
  if (analysis === 'generalized_linear_model') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      family: form.glmFamily || 'gaussian',
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
      ...(regressionRobustSe !== 'none' ? { robust_se: regressionRobustSe } : {}),
      weight: form.weightCol.trim() || 'none',
    };
  }
  if (analysis === 'compare_models' || analysis === 'ensemble_models') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      models: ['linear_regression', 'random_forest_regression'],
    };
  }
  if (analysis === 'model_simulator') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    const scenario: Record<string, number> = {};
    independentCols.forEach((col, index) => {
      const raw = index === 0 ? form.simulatorValueA : form.simulatorValueB;
      scenario[col] = Number(raw) || 0;
    });
    return {
      dependent: depCol,
      independents: independentCols,
      analysis_type: 'linear_regression',
      scenarios: [scenario],
    };
  }
  if (analysis === 'propensity_weights') {
    if (!independentCols.length) throw new Error('Add at least one covariate');
    return {
      treatment: depCol,
      covariates: independentCols,
      save_variables: ['propensity_weight'],
    };
  }
  if (analysis === 'banner_table') {
    if (!form.chiA.trim() || !form.chiB.trim()) {
      throw new Error('Select a stub column and a banner column');
    }
    if (form.chiA === form.chiB) throw new Error('Stub and banner must be different columns');
    const body: Record<string, unknown> = {
      stub_column: form.chiA,
      banner_column: form.chiB,
      column_percent: true,
      column_letters: true,
    };
    const weight = form.bannerWeight.trim();
    if (weight && weight !== '__none__') body.weight = weight;
    const filter = form.bannerFilter.trim();
    if (filter) body.filter = filter;
    const nets = form.bannerNetRows
      .map(row => ({
        label: row.label.trim(),
        values: row.codes
          .split(/[,\s]+/)
          .map(code => code.trim())
          .filter(Boolean),
      }))
      .filter(row => row.label && row.values.length);
    if (nets.length) body.nets = nets;
    body.significance_display = 'column_letters';
    body.significance_alpha = 0.05;
    body.letter_levels = 2;
    body.letter_case = 'lower';
    body.letter_upper_alpha = 0.01;
    body.multiple_comparison = 'fdr';
    return body;
  }
  if (analysis === 'chi_square') {
    if (chiUseFishersExact) {
      return { column_a: chiA, column_b: chiB };
    }
    return {
      column_a: chiA,
      column_b: chiB,
      include_phi: chiIncludePhi,
      include_cramers_v: chiIncludeCramersV,
      use_fishers_exact: false,
      ...requestedWeight(form.weightCol),
    };
  }
  if (analysis === 'fishers_exact' || analysis === 'odds_ratio' || analysis === 'relative_risk') {
    return { column_a: chiA, column_b: chiB };
  }
  if (analysis === 'weighted_kappa') {
    return { column_a: chiA, column_b: chiB, weights: kappaWeights };
  }
  if (analysis === 'fleiss_kappa') {
    if (selectedCols.length < 3) throw new Error('Select at least three rater columns');
    return { columns: selectedCols };
  }
  if (analysis === 'kendalls_w') {
    if (selectedCols.length < 2) throw new Error('Select at least two judge columns');
    return { columns: selectedCols };
  }
  if (
    analysis === 'goodman_kruskal_gamma' ||
    analysis === 'somers_d' ||
    analysis === 'goodman_kruskal_lambda'
  ) {
    return { column_a: chiA, column_b: chiB };
  }
  if (analysis === 'mantel_haenszel' || analysis === 'cochran_armitage') {
    return { group_column: groupCol, outcome_column: valueCol };
  }
  if (analysis === 'loglinear') {
    if (selectedCols.length < 2) throw new Error('Select at least two categorical variables');
    return { columns: selectedCols, model: 'saturated', max_iterations: 20 };
  }
  if (analysis === 'hierarchical_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor in block 1');
    const blocks = [independentCols];
    if (selectedCols.length) blocks.push(selectedCols);
    return {
      dependent: depCol,
      blocks,
      method: 'enter',
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'anova_mixed') {
    if (!subjectCol.trim()) throw new Error('Select a subject ID column');
    if (selectedCols.length < 2) throw new Error('Select at least two within-subject measures');
    return {
      subject_column: subjectCol,
      between_factor: groupCol,
      within_measures: selectedCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'anova_threeway') {
    return {
      factor_a: groupCol,
      factor_b: factorBCol,
      factor_c: factorCCol,
      value_column: valueCol,
      include_interactions: anovaInteraction,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'moderation_analysis') {
    return {
      outcome_column: depCol,
      predictor_column: valueCol,
      moderator_column: groupCol,
      center_variables: true,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'shapiro_wilk' || analysis === 'lilliefors_ks' || analysis === 'runs_test') {
    if (analysis === 'runs_test') {
      return { column: oneSampleCol, cutoff: runsTestCutoff };
    }
    return { column: oneSampleCol };
  }
  if (analysis === 'sign_test') {
    return {
      before_column: pairedBeforeCol,
      after_column: pairedAfterCol,
    };
  }
  if (analysis === 'probit_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
      ...deriveBinaryPayload(form),
    };
  }
  if (analysis === 'mcnemar') {
    return { column_a: chiA, column_b: chiB };
  }
  if (analysis === 'negative_binomial_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: regressionIncludeConstant,
    };
  }
  if (analysis === 'ordinal_regression') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return {
      dependent: depCol,
      independents: independentCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
      include_constant: false,
    };
  }
  if (
    analysis === 'median_test' ||
    analysis === 'jonckheere_terpstra' ||
    analysis === 'moses_test'
  ) {
    return { group_column: groupCol, value_column: valueCol };
  }
  if (analysis === 'cochrans_q') {
    if (selectedCols.length < 3) throw new Error('Select at least three dichotomous variables');
    return { measure_columns: selectedCols };
  }
  if (analysis === 'canonical_correlation') {
    if (selectedCols.length < 1 || independentCols.length < 1) {
      throw new Error('Select at least one variable in each set');
    }
    return { set_a: selectedCols, set_b: independentCols };
  }
  if (analysis === 'multidimensional_scaling') {
    if (selectedCols.length < 2) throw new Error('Select at least two variables');
    const n = pcaNComponents.trim() ? Number(pcaNComponents) : 2;
    return {
      columns: selectedCols,
      n_components: !Number.isNaN(n) && n >= 1 ? n : 2,
      ...mapDimensionsPayload(form),
    };
  }
  if (analysis === 'hotelling_t2') {
    if (selectedCols.length < 1) throw new Error('Select at least one dependent variable');
    return { group_column: groupCol, dependent_columns: selectedCols };
  }
  if (analysis === 'random_forest_classification' || analysis === 'svm_classification') {
    if (!independentCols.length) throw new Error('Add at least one feature');
    const leaf = treeMinSamplesLeaf.trim() ? Number(treeMinSamplesLeaf) : 5;
    return {
      dependent: depCol,
      independents: independentCols,
      test_fraction: 0.25,
      ...(analysis === 'random_forest_classification'
        ? { min_samples_leaf: leaf && !Number.isNaN(leaf) ? leaf : 5 }
        : {}),
    };
  }
  if (analysis === 'random_forest_regression') {
    if (!independentCols.length) throw new Error('Add at least one feature');
    const leaf = treeMinSamplesLeaf.trim() ? Number(treeMinSamplesLeaf) : 5;
    return {
      dependent: depCol,
      independents: independentCols,
      test_fraction: 0.25,
      min_samples_leaf: leaf && !Number.isNaN(leaf) ? leaf : 5,
    };
  }
  if (analysis === 'gradient_boosting' || analysis === 'neural_network_mlp') {
    if (!independentCols.length) throw new Error('Add at least one feature');
    return {
      dependent: depCol,
      independents: independentCols,
      mode: mlMode,
      test_fraction: 0.25,
    };
  }
  if (analysis === 'dbscan') {
    if (selectedCols.length < 1) throw new Error('Select at least one feature');
    const eps = Number(dbscanEpsilon) || 0.5;
    const minS = Number(dbscanMinSamples) || 5;
    return {
      columns: selectedCols,
      epsilon: eps,
      min_samples: minS,
      standardize: clusterStandardize,
      ...membershipPayload(form),
    };
  }
  if (analysis === 'arima_sarima') {
    const period = seasonalPeriod.trim() ? Number(seasonalPeriod) : undefined;
    const steps = Number(forecastSteps) || 12;
    return {
      target_column: valueCol,
      date_column: dateCol.trim() || undefined,
      seasonal_period: period && period >= 2 ? period : undefined,
      forecast_steps: steps,
    };
  }
  if (analysis === 'exponential_smoothing') {
    const period = Number(seasonalPeriod) || 12;
    const steps = Number(forecastSteps) || 12;
    return {
      target_column: valueCol,
      date_column: dateCol.trim() || undefined,
      seasonal_period: period,
      forecast_steps: steps,
    };
  }
  if (analysis === 'stl_decomposition') {
    const period = Number(seasonalPeriod) || 12;
    return {
      target_column: valueCol,
      date_column: dateCol.trim() || undefined,
      period,
    };
  }
  if (analysis === 'stationarity_tests') {
    return {
      target_column: valueCol,
      date_column: dateCol.trim() || undefined,
    };
  }
  if (analysis === 'autocorrelation') {
    const maxLags = Number(acfMaxLags) || 20;
    return {
      target_column: valueCol,
      date_column: dateCol.trim() || undefined,
      max_lags: maxLags,
    };
  }
  if (analysis === 'kaplan_meier') {
    return {
      duration_column: durationCol,
      event_column: eventCol,
      group_column: groupCol.trim() || undefined,
    };
  }
  if (analysis === 'cox_proportional_hazards') {
    if (!independentCols.length) throw new Error('Add at least one covariate');
    return {
      duration_column: durationCol,
      event_column: eventCol,
      covariates: independentCols,
    };
  }
  if (analysis === 'nelson_aalen') {
    return {
      duration_column: durationCol,
      event_column: eventCol,
    };
  }
  if (analysis === 'linear_mixed_model') {
    if (!independentCols.length) throw new Error('Add at least one fixed effect');
    return {
      dependent: depCol,
      fixed_effects: independentCols,
      group_column: groupCol,
    };
  }
  if (analysis === 'generalized_linear_mixed_model') {
    if (!independentCols.length) throw new Error('Add at least one fixed effect');
    return {
      dependent: depCol,
      fixed_effects: independentCols,
      group_column: groupCol,
      family: glmmFamily,
      ...(glmmFamily === 'binomial' ? deriveBinaryPayload(form) : {}),
    };
  }
  if (analysis === 'multilevel_modelling') {
    if (!independentCols.length) throw new Error('Add at least one level-1 predictor');
    return {
      outcome_column: valueCol,
      level1_predictors: independentCols,
      level2_group_column: groupCol,
    };
  }
  if (analysis === 'latent_class_analysis') {
    if (selectedCols.length < 1) throw new Error('Select at least one indicator');
    const k = Number(pcaNComponents) || 2;
    return {
      indicators: selectedCols,
      n_classes: k >= 2 && k <= 10 ? k : 2,
      ...membershipPayload(form),
    };
  }
  if (analysis === 'confirmatory_factor_analysis') {
    if (selectedCols.length < 2) throw new Error('Select at least two indicators');
    const spec = semModelSpec.trim() || `F1 =~ ${selectedCols.join(' + ')}`;
    return {
      indicators: selectedCols,
      model_spec: spec,
      model_spec_auto_generated: !semModelSpec.trim(),
    };
  }
  if (analysis === 'structural_equation_modelling') {
    if (selectedCols.length < 2 && !semModelSpec.trim()) {
      throw new Error('Select at least two variables');
    }
    const spec = semModelSpec.trim() || `F1 =~ ${selectedCols.join(' + ')}`;
    return {
      model_spec: spec,
      columns: selectedCols.length ? selectedCols : undefined,
    };
  }
  if (analysis === 'ttest_one_sample') {
    return {
      value_column: oneSampleCol,
      hypothesized_mean: Number(hypothesizedMean) || 0,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'mixed_model') {
    return {
      outcome: depCol,
      fixed_effects: independentCols,
      group: groupCol,
      random_slopes: randomSlopeCols,
      reml,
    };
  }
  if (analysis === 'gee') {
    if (!independentCols.length) throw new Error('Add at least one predictor');
    return { outcome: depCol, independents: independentCols, group: groupCol };
  }
  if (analysis === 'reliability') {
    if (selectedCols.length < 2) throw new Error('Select at least two items');
    return { columns: selectedCols };
  }
  if (analysis === 'rm_anova') {
    if (!subjectCol.trim()) throw new Error('Select a subject ID column');
    if (selectedCols.length < 2) throw new Error('Select at least two measure columns');
    return { subject_column: subjectCol, measure_columns: selectedCols };
  }
  if (analysis === 'mixed_anova') {
    if (!subjectCol.trim()) throw new Error('Select a subject ID column');
    if (selectedCols.length < 2) throw new Error('Select at least two within-subject measures');
    return {
      subject_column: subjectCol,
      between_factor: groupCol,
      within_measures: selectedCols,
      confidence_level: confidenceLevelNumber(confidenceLevel),
    };
  }
  if (analysis === 'network') {
    if (networkIngest === 'rating_battery') {
      if (selectedCols.length < 2) throw new Error('Select at least two rating columns');
      return { columns: selectedCols };
    }
    if (networkIngest === 'adjacency') {
      if (selectedCols.length < 2) throw new Error('Select at least two adjacency columns');
      return { adjacency_columns: selectedCols };
    }
    if (!chiA.trim() || !chiB.trim()) throw new Error('Select source and target columns');
    return {
      source: chiA,
      target: chiB,
      ...(networkWeightCol.trim() ? { weight: networkWeightCol.trim() } : {}),
    };
  }
  if (analysis === 'code_open_text') {
    const col = selectedCols[0] || valueCol;
    if (!col) throw new Error('Select a text column');
    const lexicon = parseOpenTextLexicon(openTextLexicon);
    if (!Object.keys(lexicon).length) {
      throw new Error('Add at least one lexicon theme (theme: keyword1, keyword2)');
    }
    return { text_column: col, lexicon, multi_response: false };
  }
  return {};
}

function inferSubjectColumnFromSchema(schema: SchemaColumn[]): string {
  const hints = ['player', 'subject', 'participant', 'case', 'id'];
  let best = '';
  let bestScore = 0;
  for (const col of schema) {
    const n = col.name.toLowerCase();
    let score = 0;
    for (const hint of hints) {
      if (n === hint) score = Math.max(score, 25);
      else if (n.includes(hint)) score = Math.max(score, 15);
    }
    if (score > bestScore) {
      bestScore = score;
      best = col.name;
    }
  }
  return best || schema.find(c => c.type === 'categorical')?.name || schema[0]?.name || '';
}

/** Keys used for palette search (label + category + api key). */
export function analysisSearchBlob(key: AnalysisKey): string {
  const cat = PALETTE_CATEGORY_TITLES[ANALYSIS_PALETTE_CATEGORY[key]];
  return `${key} ${ANALYSIS_LABELS[key]} ${cat}`.toLowerCase();
}

function observedUniqueCount(
  column: SchemaColumn,
  preview?: DatasetPreview | null
): number | undefined {
  if (typeof column.uniqueCount === 'number') return column.uniqueCount;
  if (!preview) return undefined;
  const index = preview.headers.indexOf(column.name);
  if (index < 0) return undefined;
  const seen = new Set<string>();
  for (const row of preview.rows) {
    const value = row[index];
    if (value === null || value === undefined || value === '') continue;
    seen.add(String(value));
  }
  return seen.size;
}

/** Same cutoff starter crosstab chips use to keep Age off a table. */
const CONTINUOUS_LEVELS = 12;

function declaredNumeric(column: SchemaColumn): boolean {
  if (schemaColumnSlotType(column) === 'numeric') return true;
  return /number|numeric|float|int|decimal|double/i.test(column.type || '');
}

function cellLooksNumeric(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed !== '' && Number.isFinite(Number(trimmed));
}

/** True when the loaded rows are numbers, even if the schema still says categorical. */
function valuesLookNumeric(column: SchemaColumn, preview?: DatasetPreview | null): boolean {
  if (!preview) return false;
  const index = preview.headers.indexOf(column.name);
  if (index < 0) return false;
  let seen = 0;
  let numeric = 0;
  for (const row of preview.rows) {
    const value = row[index];
    if (value === null || value === undefined || value === '') continue;
    seen += 1;
    if (cellLooksNumeric(value)) numeric += 1;
    if (seen >= 40) break;
  }
  return seen >= 4 && numeric / seen >= 0.9;
}

function isHighCardinalityNumeric(column: SchemaColumn, preview?: DatasetPreview | null): boolean {
  const unique = observedUniqueCount(column, preview);
  if (typeof unique !== 'number' || unique <= CONTINUOUS_LEVELS) return false;
  return declaredNumeric(column) || valuesLookNumeric(column, preview);
}

/** Categorical columns for setup slots: factors and short labelled codes, never a weight. */
export function categoricalColumnNames(
  schema: SchemaColumn[],
  preview?: DatasetPreview | null
): string[] {
  return schema
    .filter(column => {
      if (!isListedColumn(column) || isWeightColumn(column)) return false;
      if (columnKind(column) === 'derived') return false;
      const measure = String(column.measure || '').toLowerCase();
      if (measure === 'scale') return false;
      if (measure === 'nominal' || measure === 'ordinal') {
        return columnKind(column) !== 'id';
      }
      if (declaredNumeric(column) || isHighCardinalityNumeric(column, preview)) return false;
      const slot = schemaColumnSlotType(column);
      if (slot !== 'categorical' && slot !== 'string') return false;
      return columnKind(column) !== 'id';
    })
    .map(column => column.name);
}

function previewValues(name: string, preview?: DatasetPreview | null): unknown[] {
  if (!preview) return [];
  const index = preview.headers.indexOf(name);
  if (index < 0) return [];
  return preview.rows.map(row => row[index]);
}

/** A respondent, record or row id (id, respondent_id, respid, _row_uid, ...). Never a setup default. */
export function isIdLikeSchemaColumn(
  column: SchemaColumn,
  preview?: DatasetPreview | null
): boolean {
  void preview;
  return columnKind(column) === 'id' || column.name.trim().startsWith('_');
}

/** Columns a setup slot may start on: everything except ids. */
export function nonIdColumnNames(
  schema: SchemaColumn[],
  preview?: DatasetPreview | null
): string[] {
  return schema.filter(column => !isIdLikeSchemaColumn(column, preview)).map(column => column.name);
}

/** Rows from GET /datasets/{id}/preview as the setup dialog's preview. Null when empty. */
export function datasetPreviewFromPage(page: unknown): DatasetPreview | null {
  if (!page || typeof page !== 'object') return null;
  const raw = page as { headers?: unknown; variable_names?: unknown; rows?: unknown };
  // headers are display labels ("Owns car A"); the schema matches on variable names (owns_A).
  const names = Array.isArray(raw.variable_names) ? raw.variable_names : raw.headers;
  const headers = Array.isArray(names) ? names.map(header => String(header)) : [];
  const rows = Array.isArray(raw.rows) ? raw.rows.filter(Array.isArray) : [];
  if (!headers.length || !rows.length) return null;
  return {
    headers,
    rows: rows.map(row =>
      headers.map((_, index) => {
        const value = (row as unknown[])[index];
        if (value === undefined || value === null) return null;
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
          return value;
        return String(value);
      })
    ),
  };
}

function isMissingCell(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  const text = String(value).trim();
  return text === '' || text.toLowerCase() === 'null' || text.toLowerCase() === 'nan';
}

/**
 * Non-missing groups in a column: observed preview values first, then value labels,
 * then the schema's distinct count. Undefined when nothing is known.
 */
export function columnLevelCount(
  column: SchemaColumn,
  preview?: DatasetPreview | null
): number | undefined {
  const values = previewValues(column.name, preview);
  if (preview && preview.headers.includes(column.name)) {
    const seen = new Set<string>();
    for (const value of values) {
      if (isMissingCell(value)) continue;
      seen.add(String(value).trim());
    }
    if (seen.size > 0) return seen.size;
  }
  const labels = column.value_labels ? Object.keys(column.value_labels) : [];
  if (labels.length) return labels.length;
  if (typeof column.uniqueCount === 'number') return column.uniqueCount;
  return undefined;
}

/**
 * Grouping variables an independent-samples t-test can use: categorical, not an id,
 * exactly two non-missing groups. When no column has a known group count, every
 * categorical column stays on offer.
 */
export function twoGroupColumnNames(
  schema: SchemaColumn[],
  preview?: DatasetPreview | null
): string[] {
  const categorical = new Set(categoricalColumnNames(schema, preview));
  const candidates = schema.filter(
    column =>
      !isWeightColumn(column) &&
      (categorical.has(column.name) || columnLevelCount(column, preview) === 2)
  );
  const usable = candidates.filter(column => !isIdLikeSchemaColumn(column, preview));
  const counts = usable.map(column => columnLevelCount(column, preview));
  if (counts.every(count => count === undefined)) {
    return usable.filter(column => categorical.has(column.name)).map(column => column.name);
  }
  return usable.filter((_, index) => counts[index] === 2).map(column => column.name);
}

function numericColumnNames(schema: SchemaColumn[], preview?: DatasetPreview | null): string[] {
  const usable = schema.filter(
    column => isListedColumn(column) && !isIdLikeSchemaColumn(column, preview)
  );
  return usable
    .filter(column => {
      if (isWeightColumn(column) || columnKind(column) === 'derived') return false;
      const measure = String(column.measure || '').toLowerCase();
      if (measure === 'nominal') return false;
      if (measure === 'ordinal' || measure === 'scale') return true;
      return column.type === 'numeric' || declaredNumeric(column);
    })
    .map(column => column.name);
}

const CATEGORICAL_OUTCOME_ANALYSES = new Set<AnalysisKey>([
  'decision_tree',
  'random_forest_classification',
  'svm_classification',
  'logistic_regression',
  'multinomial_logit',
  'probit_regression',
  'gradient_boosting',
  'neural_network_mlp',
  'generalized_linear_mixed_model',
]);

export function defaultFormFieldsFromSchema(
  schema: SchemaColumn[],
  preview?: DatasetPreview | null
): Omit<AnalysisFormState, 'analysis'> {
  const num = numericColumnNames(schema, preview);
  const categorical = categoricalColumnNames(schema, preview);
  const usable = nonIdColumnNames(schema, preview);
  return {
    selectedCols: [],
    groupCol: categorical[0] ?? '',
    valueCol: num[0] ?? usable[0] ?? '',
    depCol: num[0] ?? usable[0] ?? '',
    independentCols: num.slice(1, 3),
    chiA: categorical[0] ?? '',
    chiB: categorical[1] ?? '',
    anovaPostHoc: 'none',
    anovaEffectSize: 'eta_squared',
    anovaHomogeneity: 'levene',
    anovaDescriptivesByGroup: true,
    anovaWelchCorrection: false,
    anovaMissingValues: 'listwise',
    anovaOutputChart: 'boxplot',
    correlationMethod: 'pearson',
    correlationSignificance: 'two_tailed',
    flagSignificantCorrelations: false,
    confidenceLevel: '0.95',
    pairedBeforeCol: num[0] ?? usable[0] ?? '',
    pairedAfterCol: num[1] ?? usable[Math.min(1, Math.max(0, usable.length - 1))] ?? '',
    oneSampleCol: num[0] ?? usable[0] ?? '',
    hypothesizedMean: '0',
    hypothesizedDifference: '0',
    groupValues: '',
    descriptiveStats: { ...DEFAULT_DESCRIPTIVE_STATS },
    weightCol: '',
    kruskalPostHoc: false,
    regressionMethod: 'enter',
    regressionIncludeConstant: true,
    regressionMissingValues: 'listwise',
    removeOutliers: false,
    regressionResidualPlots: 'none',
    regressionRobustSe: 'none' as RobustSeKey,
    saveModelVariables: [] as SaveModelVariableKey[],
    glmFamily: 'gaussian' as GlmFamilyKey,
    simulatorValueA: '0',
    simulatorValueB: '0',
    regressionCollinearity: false,
    logisticCutoff: '0.5',
    logisticMaxIterations: '20',
    logisticHosmerLemeshow: false,
    logisticIncludeConstant: true,
    logisticDeriveMethod: 'none' as const,
    saveDerivedVariable: false,
    ksTestType: 'two_sample',
    factorBCol: categorical[1] ?? '',
    subjectCol: inferSubjectColumnFromSchema(schema),
    pcaNComponents: '',
    mapAcross: '',
    mapUp: '',
    saveMembership: true,
    membershipName: '',
    saveScores: true,
    scoresName: '',
    distanceMetric: 'euclidean' as const,
    tsnePerplexity: '30',
    nClusters: '3',
    anovaInteraction: true,
    covariateCol: num[1] ?? usable[Math.min(1, Math.max(0, usable.length - 1))] ?? '',
    clusterMethod: 'kmeans' as const,
    clusterStandardize: true,
    treeMaxDepth: '5',
    treeMinSamplesLeaf: '5',
    chiIncludePhi: true,
    chiIncludeCramersV: true,
    chiUseFishersExact: false,
    kappaWeights: 'linear' as const,
    factorCCol: categorical[2] ?? '',
    runsTestCutoff: 'median',
    mlMode: 'classification' as const,
    dbscanEpsilon: '0.5',
    dbscanMinSamples: '5',
    dateCol: schema.find(c => c.type?.toLowerCase().includes('date'))?.name ?? usable[0] ?? '',
    seasonalPeriod: '12',
    forecastSteps: '12',
    acfMaxLags: '20',
    durationCol: num[0] ?? usable[0] ?? '',
    eventCol: num[1] ?? usable[Math.min(1, Math.max(0, usable.length - 1))] ?? '',
    semModelSpec: '',
    glmmFamily: 'binomial' as const,
    clusterByCol: '',
    randomSlopeCols: [] as string[],
    reml: true,
    networkIngest: 'rating_battery' as const,
    networkWeightCol: '',
    openTextLexicon: '',
    bannerWeight: '',
    bannerDecimals: '',
    bannerFilter: '',
    bannerNetRows: [] as BannerNetRow[],
    apaFormat: false,
    includeCharts: false,
  };
}

/** Fresh setup form. Categorical outcome slots start on the first real category, not an id. */
export function defaultFormForAnalysis(
  analysis: AnalysisKey,
  schema: SchemaColumn[],
  preview?: DatasetPreview | null
): AnalysisFormState {
  const fields = defaultFormFieldsFromSchema(schema, preview);
  if (analysis === 'network') {
    fields.networkIngest = 'rating_battery';
    const numeric = schema.filter(col => /num|float|int|double|scale|likert/i.test(col.type));
    const pick = (numeric.length >= 2 ? numeric : schema).slice(0, 6).map(col => col.name);
    fields.selectedCols = pick;
    fields.chiA = schema[0]?.name ?? '';
    fields.chiB = schema[Math.min(1, Math.max(0, schema.length - 1))]?.name ?? '';
  }
  if (analysis === 'ttest_independent') {
    const twoGroups = twoGroupColumnNames(schema, preview);
    fields.groupCol = twoGroups[0] ?? '';
  }
  if (CATEGORICAL_OUTCOME_ANALYSES.has(analysis)) {
    const categorical = categoricalColumnNames(schema, preview);
    if (categorical[0]) fields.depCol = categorical[0];
    if (categorical[1] && fields.groupCol === categorical[0]) fields.groupCol = categorical[1];
  }
  return { analysis, ...fields };
}

export type AnalysisFormState = {
  analysis: AnalysisKey;
  selectedCols: string[];
  groupCol: string;
  valueCol: string;
  depCol: string;
  independentCols: string[];
  chiA: string;
  chiB: string;
  anovaPostHoc: AnovaPostHocKey;
  anovaEffectSize: AnovaEffectSizeKey;
  anovaHomogeneity: AnovaHomogeneityKey;
  anovaDescriptivesByGroup: boolean;
  anovaWelchCorrection: boolean;
  anovaMissingValues: 'listwise' | 'pairwise';
  anovaOutputChart: AnovaOutputChartKey;
  correlationMethod: 'pearson' | 'spearman' | 'kendall';
  correlationSignificance: CorrelationSignificanceKey;
  flagSignificantCorrelations: boolean;
  confidenceLevel: ConfidenceLevelKey;
  pairedBeforeCol: string;
  pairedAfterCol: string;
  oneSampleCol: string;
  hypothesizedMean: string;
  hypothesizedDifference: string;
  /** Comma-separated group labels for independent t-test subset comparisons */
  groupValues: string;
  descriptiveStats: Record<DescriptiveStatKey, boolean>;
  kruskalPostHoc: boolean;
  regressionMethod: RegressionMethodKey;
  regressionIncludeConstant: boolean;
  regressionMissingValues: 'listwise' | 'pairwise' | 'multiple_imputation' | 'dummy_adjustment';
  removeOutliers: boolean;
  regressionResidualPlots: RegressionResidualPlotsKey;
  regressionRobustSe: RobustSeKey;
  saveModelVariables: SaveModelVariableKey[];
  glmFamily: GlmFamilyKey;
  simulatorValueA: string;
  simulatorValueB: string;
  regressionCollinearity: boolean;
  logisticCutoff: string;
  logisticMaxIterations: string;
  logisticHosmerLemeshow: boolean;
  logisticIncludeConstant: boolean;
  logisticDeriveMethod: 'none' | 'above_mean' | 'above_median';
  saveDerivedVariable: boolean;
  ksTestType: KolmogorovTestType;
  factorBCol: string;
  subjectCol: string;
  pcaNComponents: string;
  /** Map dimensions for principal components and MDS. Blank shows the first two. */
  mapAcross: string;
  mapUp: string;
  /** Save as variables on cluster, DBSCAN and latent class. */
  saveMembership: boolean;
  membershipName: string;
  /** Save PCA / MCA / t-SNE scores as variables in Responses. */
  saveScores: boolean;
  scoresName: string;
  distanceMetric: 'euclidean' | 'manhattan' | 'maximum' | 'correlation';
  tsnePerplexity: string;
  nClusters: string;
  anovaInteraction: boolean;
  covariateCol: string;
  clusterMethod: 'kmeans' | 'hierarchical';
  clusterStandardize: boolean;
  treeMaxDepth: string;
  treeMinSamplesLeaf: string;
  chiIncludePhi: boolean;
  chiIncludeCramersV: boolean;
  chiUseFishersExact: boolean;
  kappaWeights: 'linear' | 'quadratic';
  factorCCol: string;
  runsTestCutoff: 'median' | 'mean';
  mlMode: 'classification' | 'regression';
  dbscanEpsilon: string;
  dbscanMinSamples: string;
  dateCol: string;
  seasonalPeriod: string;
  forecastSteps: string;
  acfMaxLags: string;
  durationCol: string;
  eventCol: string;
  semModelSpec: string;
  glmmFamily: 'binomial' | 'poisson';
  clusterByCol: string;
  randomSlopeCols: string[];
  reml: boolean;
  networkIngest: 'edge_list' | 'adjacency' | 'rating_battery';
  networkWeightCol: string;
  openTextLexicon: string;
  weightCol: string;
  bannerWeight: string;
  bannerDecimals: string;
  bannerFilter: string;
  bannerNetRows: BannerNetRow[];
  apaFormat: boolean;
  includeCharts: boolean;
};

export type BannerNetRow = { label: string; codes: string };

function bannerNetRowsFromBody(body: Record<string, unknown>): BannerNetRow[] {
  const stubs = Array.isArray(body.stubs) ? body.stubs : [];
  const first = stubs.find(item => item && typeof item === 'object') as
    | { nets?: unknown }
    | undefined;
  const raw = Array.isArray(body.nets) ? body.nets : Array.isArray(first?.nets) ? first.nets : [];
  return raw
    .filter((net): net is { label?: unknown; values?: unknown } => !!net && typeof net === 'object')
    .map(net => ({
      label: String(net.label || ''),
      codes: Array.isArray(net.values) ? net.values.map(value => String(value)).join(', ') : '',
    }))
    .filter(row => row.label || row.codes);
}

/** Re-run setup. Report output preferences fill APA and charts when the body omitted them. */
export function bannerRerunPrefill(
  requestBody: Record<string, unknown> | null,
  parameters: Record<string, unknown> | null,
  outputPreferences?: { apaFormat?: boolean; includeCharts?: boolean } | null
): Record<string, unknown> {
  const prefill: Record<string, unknown> = { ...(requestBody ?? {}) };
  for (const [key, value] of Object.entries(parameters ?? {})) {
    if (key !== 'run_id') prefill[key] = value;
  }
  delete prefill.run_id;
  if (outputPreferences) {
    if (
      prefill.apa_format == null &&
      prefill.apaFormat == null &&
      typeof outputPreferences.apaFormat === 'boolean'
    ) {
      prefill.apa_format = outputPreferences.apaFormat;
    }
    if (
      prefill.include_charts == null &&
      prefill.includeCharts == null &&
      typeof outputPreferences.includeCharts === 'boolean'
    ) {
      prefill.include_charts = outputPreferences.includeCharts;
    }
  }
  return prefill;
}

/** Places a banner percent table used. One decimal when the spec did not set any. */
export function bannerTableDecimalPlaces(body: Record<string, unknown>): number {
  const fromTable = bannerDecimalPlaces(body.decimals);
  const places = Number(fromTable);
  if (fromTable && Number.isFinite(places)) return Math.max(0, Math.min(6, Math.round(places)));
  return 1;
}

function bannerDecimalPlaces(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.round(value));
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('{')) {
      try {
        return bannerDecimalPlaces(JSON.parse(trimmed) as unknown);
      } catch {
        return '';
      }
    }
    const places = Number(trimmed);
    return Number.isFinite(places) ? String(Math.round(places)) : '';
  }
  if (value && typeof value === 'object') {
    const places = (value as { column_proportion?: unknown }).column_proportion;
    if (typeof places === 'number' && Number.isFinite(places)) return String(places);
  }
  return '';
}

export function formStateFromBody(
  op: AnalysisKey,
  body: Record<string, unknown>,
  schema: SchemaColumn[]
): AnalysisFormState {
  const d = defaultFormFieldsFromSchema(schema);
  const state: AnalysisFormState = { analysis: op, ...d };
  applyBodyToForm(op, body, {
    setSelectedCols: cols => {
      state.selectedCols = cols;
    },
    setGroupCol: s => {
      state.groupCol = s;
    },
    setValueCol: s => {
      state.valueCol = s;
    },
    setDepCol: s => {
      state.depCol = s;
    },
    setIndependentCols: cols => {
      state.independentCols = cols;
    },
    setChiA: s => {
      state.chiA = s;
    },
    setChiB: s => {
      state.chiB = s;
    },
    setAnovaPostHoc: v => {
      state.anovaPostHoc = v;
    },
    setCorrelationMethod: v => {
      state.correlationMethod = v;
    },
    setConfidenceLevel: v => {
      state.confidenceLevel = v;
    },
    setPairedBeforeCol: v => {
      state.pairedBeforeCol = v;
    },
    setPairedAfterCol: v => {
      state.pairedAfterCol = v;
    },
    setOneSampleCol: v => {
      state.oneSampleCol = v;
    },
    setHypothesizedMean: v => {
      state.hypothesizedMean = v;
    },
    setWeightCol: v => {
      state.weightCol = v;
    },
  });
  if (
    op === 'ttest_independent' &&
    Array.isArray(body.group_values) &&
    body.group_values.length === 2
  ) {
    state.groupValues = body.group_values.map(String).join(', ');
  }
  if (op === 'kolmogorov_smirnov') {
    const tt = body.test_type;
    if (tt === 'normality' || tt === 'two_sample') state.ksTestType = tt;
  }
  if (op === 'anova_twoway') {
    if (typeof body.factor_a === 'string') state.groupCol = body.factor_a;
    if (typeof body.factor_b === 'string') state.factorBCol = body.factor_b;
    if (typeof body.value_column === 'string') state.valueCol = body.value_column;
    if (typeof body.include_interaction === 'boolean')
      state.anovaInteraction = body.include_interaction;
  }
  if (op === 'anova_repeated' && typeof body.subject_column === 'string') {
    state.subjectCol = body.subject_column;
  }
  if (op === 'pca' && body.n_components != null) {
    state.pcaNComponents = String(body.n_components);
  }
  if ((op === 'pca' || op === 'mca' || op === 'tsne') && body.save_scores === false) {
    state.saveScores = false;
  }
  if ((op === 'pca' || op === 'mca' || op === 'tsne') && typeof body.scores_name === 'string') {
    state.scoresName = body.scores_name;
  }
  if (op === 'mca' && body.n_components != null) {
    state.pcaNComponents = String(body.n_components);
  }
  if (op === 'tsne' && body.perplexity != null) {
    state.tsnePerplexity = String(body.perplexity);
  }
  if (op === 'distance_matrix' && typeof body.metric === 'string') {
    state.distanceMetric = body.metric as AnalysisFormState['distanceMetric'];
  }
  if (op === 'pca' || op === 'multidimensional_scaling') {
    if (body.plot_x != null) state.mapAcross = String(body.plot_x);
    if (body.plot_y != null) state.mapUp = String(body.plot_y);
  }
  if (op === 'cluster_analysis' || op === 'dbscan' || op === 'latent_class_analysis') {
    if (body.save_membership === false) state.saveMembership = false;
    if (typeof body.membership_name === 'string') state.membershipName = body.membership_name;
  }
  if (op === 'efa' && body.n_factors != null) {
    state.pcaNComponents = String(body.n_factors);
  }
  if (op === 'ancova') {
    if (typeof body.group_column === 'string') state.groupCol = body.group_column;
    if (typeof body.outcome_column === 'string') state.valueCol = body.outcome_column;
    if (typeof body.covariate_column === 'string') state.covariateCol = body.covariate_column;
    if (typeof body.include_interaction === 'boolean')
      state.anovaInteraction = body.include_interaction;
  }
  if (op === 'discriminant_analysis' || op === 'manova') {
    if (typeof body.group_column === 'string') state.groupCol = body.group_column;
  }
  if (op === 'segment_typing') {
    if (typeof body.group_column === 'string') state.groupCol = body.group_column;
    const candidates = (body.candidates || body.questions) as string[] | undefined;
    if (candidates?.length) state.independentCols = candidates.map(String);
    if (body.save_membership === false) state.saveMembership = false;
    if (typeof body.membership_name === 'string') state.membershipName = body.membership_name;
  }
  if (op === 'cluster_analysis') {
    const method = body.method;
    if (method === 'kmeans' || method === 'hierarchical') state.clusterMethod = method;
    if (typeof body.standardize === 'boolean') state.clusterStandardize = body.standardize;
    if (body.n_clusters != null) state.nClusters = String(body.n_clusters);
  }
  if (op === 'decision_tree') {
    if (typeof body.dependent === 'string') state.depCol = body.dependent;
    const inds = body.independents as string[] | undefined;
    if (inds?.length) state.independentCols = inds;
    if (body.max_depth != null) state.treeMaxDepth = String(body.max_depth);
    if (body.min_samples_leaf != null) state.treeMinSamplesLeaf = String(body.min_samples_leaf);
  }
  if (
    op === 'random_forest_classification' ||
    op === 'random_forest_regression' ||
    op === 'svm_classification' ||
    op === 'gradient_boosting' ||
    op === 'neural_network_mlp'
  ) {
    if (typeof body.dependent === 'string') state.depCol = body.dependent;
    const inds = body.independents as string[] | undefined;
    if (inds?.length) state.independentCols = inds;
    const mode = body.mode;
    if (mode === 'classification' || mode === 'regression') state.mlMode = mode;
    if (body.min_samples_leaf != null) state.treeMinSamplesLeaf = String(body.min_samples_leaf);
  }
  if (op === 'dbscan') {
    const cols = body.columns as string[] | undefined;
    if (cols?.length) state.selectedCols = cols;
    if (body.epsilon != null) state.dbscanEpsilon = String(body.epsilon);
    if (body.min_samples != null) state.dbscanMinSamples = String(body.min_samples);
    if (typeof body.standardize === 'boolean') state.clusterStandardize = body.standardize;
  }
  if (
    op === 'arima_sarima' ||
    op === 'exponential_smoothing' ||
    op === 'stl_decomposition' ||
    op === 'stationarity_tests' ||
    op === 'autocorrelation'
  ) {
    if (typeof body.target_column === 'string') state.valueCol = body.target_column;
    if (typeof body.date_column === 'string') state.dateCol = body.date_column;
    if (body.seasonal_period != null) state.seasonalPeriod = String(body.seasonal_period);
    if (body.period != null) state.seasonalPeriod = String(body.period);
    if (body.forecast_steps != null) state.forecastSteps = String(body.forecast_steps);
    if (body.max_lags != null) state.acfMaxLags = String(body.max_lags);
  }
  if (op === 'kaplan_meier' || op === 'cox_proportional_hazards' || op === 'nelson_aalen') {
    if (typeof body.duration_column === 'string') state.durationCol = body.duration_column;
    if (typeof body.event_column === 'string') state.eventCol = body.event_column;
    if (typeof body.group_column === 'string') state.groupCol = body.group_column;
    const cov = body.covariates as string[] | undefined;
    if (cov?.length) state.independentCols = cov;
  }
  if (op === 'linear_mixed_model' || op === 'generalized_linear_mixed_model') {
    if (typeof body.dependent === 'string') state.depCol = body.dependent;
    const fixed = body.fixed_effects as string[] | undefined;
    if (fixed?.length) state.independentCols = fixed;
    if (typeof body.group_column === 'string') state.groupCol = body.group_column;
    const fam = body.family;
    if (fam === 'binomial' || fam === 'poisson') state.glmmFamily = fam;
  }
  if (op === 'mixed_model') {
    if (typeof body.outcome === 'string') state.depCol = body.outcome;
    const fixed = body.fixed_effects as string[] | undefined;
    if (fixed?.length) state.independentCols = fixed;
    if (typeof body.group === 'string') state.groupCol = body.group;
    const slopes = body.random_slopes as string[] | undefined;
    if (slopes?.length) state.randomSlopeCols = slopes;
    if (typeof body.reml === 'boolean') state.reml = body.reml;
  }
  if (op === 'gee') {
    if (typeof body.outcome === 'string') state.depCol = body.outcome;
    const inds = body.independents as string[] | undefined;
    if (inds?.length) state.independentCols = inds;
    if (typeof body.group === 'string') state.groupCol = body.group;
  }
  if (op === 'multilevel_modelling') {
    if (typeof body.outcome_column === 'string') state.valueCol = body.outcome_column;
    const preds = body.level1_predictors as string[] | undefined;
    if (preds?.length) state.independentCols = preds;
    if (typeof body.level2_group_column === 'string') state.groupCol = body.level2_group_column;
  }
  if (op === 'latent_class_analysis') {
    const ind = body.indicators as string[] | undefined;
    if (ind?.length) state.selectedCols = ind;
    if (body.n_classes != null) state.pcaNComponents = String(body.n_classes);
  }
  if (op === 'network') {
    const rating = body.columns as string[] | undefined;
    const adj = body.adjacency_columns as string[] | undefined;
    if (rating?.length) {
      state.networkIngest = 'rating_battery';
      state.selectedCols = rating;
      state.chiA = '';
      state.chiB = '';
      state.networkWeightCol = '';
    } else if (adj?.length) {
      state.networkIngest = 'adjacency';
      state.selectedCols = adj;
      state.chiA = '';
      state.chiB = '';
      state.networkWeightCol = '';
    } else {
      state.networkIngest = 'edge_list';
      if (typeof body.source === 'string') state.chiA = body.source;
      if (typeof body.target === 'string') state.chiB = body.target;
      state.networkWeightCol = typeof body.weight === 'string' ? body.weight : '';
    }
  }
  if (op === 'confirmatory_factor_analysis') {
    const ind = body.indicators as string[] | undefined;
    if (ind?.length) state.selectedCols = ind;
    if (typeof body.model_spec === 'string') state.semModelSpec = body.model_spec;
  }
  if (op === 'structural_equation_modelling') {
    if (typeof body.model_spec === 'string') state.semModelSpec = body.model_spec;
    const cols = body.columns as string[] | undefined;
    if (cols?.length) state.selectedCols = cols;
  }
  if (op === 'banner_table') {
    state.bannerWeight = typeof body.weight === 'string' ? body.weight : '';
    // A bare decimal_places of 3 is the analyze default. A percent table with
    // no spec places is shown to 1 decimal (14.7%, not 14.729%).
    state.bannerDecimals = String(bannerTableDecimalPlaces(body));
    state.bannerFilter = typeof body.filter === 'string' ? body.filter : '';
    state.bannerNetRows = bannerNetRowsFromBody(body);
    const apa = body.apa_format ?? body.apaFormat;
    const charts = body.include_charts ?? body.includeCharts;
    if (typeof apa === 'boolean') state.apaFormat = apa;
    if (typeof charts === 'boolean') state.includeCharts = charts;
  }
  return state;
}

/** One-line subtitle below the dialog title (spec v2.0 §2.1). */
export type AnalysisWizardMeta = {
  summary: string;
};

export const ANALYSIS_WIZARD_META: Record<AnalysisKey, AnalysisWizardMeta> = {
  descriptives: {
    summary: 'Summarize columns with counts, central tendency, spread, and extremes.',
  },
  frequencies: {
    summary: 'Count each code and show its share of the base.',
  },
  correlation: {
    summary: 'Measure the strength and direction of relationships between numeric variables.',
  },
  ttest_independent: {
    summary: 'Compare the average of a numeric variable between two independent groups.',
  },
  anova_oneway: {
    summary: 'Test whether the average of a numeric variable differs across three or more groups.',
  },
  ttest_paired: {
    summary: 'Compare two related measurements from the same cases.',
  },
  mann_whitney_u: {
    summary: 'Compare two independent groups using ranks instead of means.',
  },
  kruskal_wallis: {
    summary: 'Compare three or more independent groups using ranks.',
  },
  wilcoxon_signed_rank: {
    summary: 'Compare two related measurements using ranks (nonparametric paired test).',
  },
  wilcoxon_one_sample: {
    summary: 'Test whether one numeric variable differs from a specified value, using ranks.',
  },
  f_test_variances: {
    summary: 'Test whether two groups have the same variance.',
  },
  friedman: {
    summary: 'Compare three or more related measures on the same cases.',
  },
  kolmogorov_smirnov: {
    summary: 'Test normality of one variable or compare two distributions.',
  },
  reliability_cronbach: {
    summary: "Measure internal consistency of a multi-item scale (Cronbach's α).",
  },
  partial_correlation: {
    summary:
      'Correlation between two variables after removing linear effects of control variables.',
  },
  pca: {
    summary: 'Reduce many numeric variables to orthogonal components that explain variance.',
  },
  mca: {
    summary: 'Map categories from two or more questions with multiple correspondence analysis.',
  },
  tsne: {
    summary: 'Embed respondents from numeric questions into a two-dimensional t-SNE map.',
  },
  distance_matrix: {
    summary:
      'Pairwise distances between numeric questions (Euclidean, Manhattan, maximum, or 1−|r|).',
  },
  scatterplot_matrix: {
    summary: 'Every pairwise scatter of the chosen numeric questions.',
  },
  bartlett_sphericity: {
    summary:
      'Test whether a correlation matrix differs from identity (Bartlett) and report Kaiser–Meyer–Olkin sampling adequacy before PCA or factor analysis.',
  },
  anova_twoway: {
    summary: 'Test main and interaction effects of two factors on a numeric outcome.',
  },
  anova_repeated: {
    summary: 'Test whether related measures differ across conditions on the same subjects.',
  },
  stepwise_regression: {
    summary: 'Automatically enter and remove predictors by significance to build a linear model.',
  },
  poisson_regression: {
    summary: 'Model a count outcome as a function of predictors (log link).',
  },
  quasi_poisson_regression: {
    summary:
      'Count regression with a Poisson mean and Pearson χ² scale for standard errors (quasi-Poisson).',
  },
  multinomial_logit: {
    summary: 'Model a categorical outcome with three or more levels using multinomial logit.',
  },
  generalized_linear_model: {
    summary:
      'One GLM dialog with a family picker (gaussian, binomial, poisson, quasi-poisson, gamma, multinomial) and robust SEs.',
  },
  compare_models: {
    summary: 'Compare linear regression and random forest on the same outcome.',
  },
  ensemble_models: {
    summary: 'Average predictions from several regression models.',
  },
  model_simulator: {
    summary: 'Predict an outcome for predictor values you enter.',
  },
  propensity_weights: {
    summary: 'Save inverse-probability weights from a binary classification model.',
  },
  cohens_kappa: {
    summary: 'Agreement between two categorical raters beyond chance.',
  },
  efa: {
    summary: 'Extract latent factors from correlated numeric items (ML extraction).',
  },
  discriminant_analysis: {
    summary: 'Find linear combinations of predictors that best separate group categories.',
  },
  cluster_analysis: {
    summary: 'Partition cases into groups based on numeric variable similarity.',
  },
  hierarchical_cluster: {
    summary: 'Ward hierarchical cluster on numeric inputs; saves segment membership.',
  },
  mixed_mode_cluster: {
    summary:
      'Cluster on mixed numeric and categorical inputs with optional MAR imputation and a dendrogram.',
  },
  segment_comparison: {
    summary: 'Compare segment membership columns side by side with a cross-tab.',
  },
  penalty_analysis: {
    summary:
      'Penalty points when attribute ratings are low, versus mean outcome when they are not.',
  },
  quad_map: {
    summary: 'Plot driver importance against mean performance with quadrant labels.',
  },
  segment_typing: {
    summary:
      'Pick a short question set that reproduces a segmentation, with holdout hit rate and an Excel screener.',
  },
  manova: {
    summary: 'Test whether group means differ simultaneously on two or more outcomes.',
  },
  ancova: {
    summary: 'Compare group means on an outcome while controlling for a numeric covariate.',
  },
  decision_tree: {
    summary: 'Classify a categorical outcome with a simple decision tree (train/test split).',
  },
  linear_regression: {
    summary: 'Predict or explain a continuous outcome from one or more predictors.',
  },
  logistic_regression: {
    summary: 'Model a binary outcome from one or more predictors.',
  },
  ttest_one_sample: {
    summary: 'Test whether a numeric variable differs from a value you specify.',
  },
  chi_square: {
    summary: 'Test whether two categorical variables are associated.',
  },
  banner_table: {
    summary: 'Banner crosstab with column %, significance letters, and weighted bases.',
  },
  shapiro_wilk: {
    summary: 'Test whether a numeric variable is normally distributed.',
  },
  sign_test: {
    summary: 'Nonparametric test on the direction of paired differences.',
  },
  probit_regression: {
    summary: 'Model a binary outcome with a probit link function.',
  },
  mcnemar: {
    summary: 'Test for change in paired categorical responses (2×2).',
  },
  negative_binomial_regression: {
    summary: 'Model overdispersed count outcomes with a negative binomial GLM.',
  },
  ordinal_regression: {
    summary: 'Model an ordered categorical outcome with cumulative logit link.',
  },
  median_test: {
    summary: 'Test whether group medians differ (chi-square on above/below grand median).',
  },
  runs_test: {
    summary: 'Test randomness of a sequence (too many or too few runs).',
  },
  jonckheere_terpstra: {
    summary: 'Test for ordered differences across a priori ordered groups.',
  },
  moses_test: {
    summary: 'Compare dispersion between two groups using extreme scores.',
  },
  cochrans_q: {
    summary: 'Test whether proportions differ across three or more related dichotomous variables.',
  },
  canonical_correlation: {
    summary: 'Find linear combinations of two variable sets with maximum correlation.',
  },
  multidimensional_scaling: {
    summary: 'Represent cases in low-dimensional space from variable dissimilarities.',
  },
  hotelling_t2: {
    summary: 'Compare two groups simultaneously on multiple dependent variables.',
  },
  lilliefors_ks: {
    summary:
      'K–S normality test with mean and SD estimated from the sample (Lilliefors correction).',
  },
  random_forest_classification: {
    summary:
      'Ensemble tree classifier with holdout accuracy, confusion matrix, ROC, and feature importance.',
  },
  random_forest_regression: {
    summary: 'Ensemble tree regressor with R², predicted-vs-actual plot, and feature importance.',
  },
  svm_classification: {
    summary: 'Support vector machine classifier with confusion matrix and ROC curve.',
  },
  gradient_boosting: {
    summary:
      'Gradient boosted trees (scikit-learn) for classification or regression with learning curve.',
  },
  neural_network_mlp: {
    summary: 'Multi-layer perceptron for classification or regression with training loss curve.',
  },
  dbscan: {
    summary: 'Density-based clustering — discover clusters and noise without specifying k.',
  },
  arima_sarima: {
    summary:
      'Fit ARIMA/SARIMA with automatic order selection (AIC) and forecast with confidence intervals.',
  },
  exponential_smoothing: {
    summary:
      'Holt-Winters exponential smoothing with seasonal period — forecast with confidence intervals.',
  },
  stl_decomposition: {
    summary: 'Decompose a series into trend, seasonal, and residual components (STL).',
  },
  stationarity_tests: {
    summary: 'Augmented Dickey-Fuller and KPSS stationarity tests with critical values.',
  },
  autocorrelation: {
    summary: 'Autocorrelation (ACF) and partial autocorrelation (PACF) diagnostic plots.',
  },
  kaplan_meier: {
    summary: 'Kaplan-Meier survival curves with optional grouping and log-rank test.',
  },
  cox_proportional_hazards: {
    summary: 'Cox proportional hazards model — coefficients, hazard ratios, and survival curve.',
  },
  nelson_aalen: {
    summary: 'Nelson-Aalen cumulative hazard estimator.',
  },
  linear_mixed_model: {
    summary: 'Linear mixed model with fixed effects and random intercepts by group.',
  },
  generalized_linear_mixed_model: {
    summary: 'GLMM with binomial or Poisson family and random intercepts.',
  },
  multilevel_modelling: {
    summary: 'Hierarchical linear model with ICC and group-level random effects.',
  },
  latent_class_analysis: {
    summary: 'Latent class analysis with class membership probabilities and profiles.',
  },
  confirmatory_factor_analysis: {
    summary: 'CFA with factor loadings, fit indices (CFI, TLI, RMSEA, SRMR), and path diagram.',
  },
  structural_equation_modelling: {
    summary:
      'Full SEM with path coefficients, fit indices (CFI, TLI, RMSEA, SRMR), and path diagram.',
  },
  fleiss_kappa: {
    summary: 'Inter-rater agreement for three or more raters on categorical ratings.',
  },
  weighted_kappa: {
    summary: 'Ordinal agreement between two raters with partial credit for near-misses.',
  },
  kendalls_w: {
    summary: 'Coefficient of concordance for agreement across multiple raters on rankings.',
  },
  fishers_exact: {
    summary: 'Exact test of independence for 2×2 tables when chi-square assumptions fail.',
  },
  odds_ratio: {
    summary: 'Measure of association for 2×2 tables — odds in one group vs another.',
  },
  relative_risk: {
    summary: 'Ratio of outcome probability in exposed vs unexposed groups.',
  },
  goodman_kruskal_gamma: {
    summary: 'Ordinal association based on concordant and discordant pairs.',
  },
  somers_d: {
    summary: 'Asymmetric ordinal association when direction of prediction matters.',
  },
  goodman_kruskal_lambda: {
    summary: 'Proportional reduction in error for nominal association.',
  },
  mantel_haenszel: {
    summary: 'Test for linear trend in proportions across ordered groups.',
  },
  cochran_armitage: {
    summary: 'Test for trend in binomial proportions across ordered categories.',
  },
  loglinear: {
    summary: 'Model relationships among categorical variables in multi-way tables.',
  },
  hierarchical_regression: {
    summary: 'Enter predictors in theory-driven blocks and assess incremental R².',
  },
  anova_mixed: {
    summary: 'Factorial design with between-subjects and within-subjects factors.',
  },
  anova_threeway: {
    summary: 'Three-way between-subjects ANOVA with all interactions.',
  },
  moderation_analysis: {
    summary: 'Test whether X→Y relationship differs across levels of moderator M.',
  },
  mixed_model: {
    summary:
      'Random intercept/slope model for people nested in groups, with ICC and fit diagnostics.',
  },
  gee: {
    summary: 'Clustered yes/no outcomes with an exchangeable working correlation.',
  },
  reliability: {
    summary: "Cronbach's alpha, item-total correlations, and alpha-if-item-deleted.",
  },
  rm_anova: {
    summary: 'Repeated measures on the same cases; wide columns are reshaped to long.',
  },
  mixed_anova: {
    summary: 'Between-subjects grouping plus repeated measures on the same cases.',
  },
  network: {
    summary:
      'Centrality, density, components, and a labelled network chart from a rating battery, edge list, or adjacency matrix.',
  },
  code_open_text: {
    summary: 'Code a free-text column with quote spans traced back to source rows.',
  },
};

export type DescriptiveStatKey =
  | 'mean'
  | 'median'
  | 'std_dev'
  | 'variance'
  | 'range'
  | 'min'
  | 'max'
  | 'skewness'
  | 'kurtosis'
  | 'sem';

export const DEFAULT_DESCRIPTIVE_STATS: Record<DescriptiveStatKey, boolean> = {
  mean: true,
  median: true,
  std_dev: true,
  variance: false,
  range: true,
  min: true,
  max: true,
  skewness: false,
  kurtosis: false,
  sem: false,
};

export type AnovaEffectSizeKey = 'none' | 'eta_squared' | 'partial_eta_squared' | 'omega_squared';
export type AnovaHomogeneityKey = 'levene' | 'brown_forsythe' | 'none';
export type AnovaOutputChartKey = 'boxplot' | 'means_plot' | 'none';
export type RegressionMethodKey = 'enter' | 'stepwise' | 'backward' | 'forward';
export type RegressionResidualPlotsKey = 'none' | 'residuals_fitted' | 'qq' | 'both' | 'all';
export type RobustSeKey = 'none' | 'HC0' | 'HC1' | 'HC2' | 'HC3';
/** Variables a regression can save on a copy of the file. */
export type SaveModelVariableKey =
  | 'fitted'
  | 'predicted'
  | 'probability'
  | 'predicted_class'
  | 'residuals'
  | 'discriminant'
  | 'propensity_weight';

export type GlmFamilyKey =
  | 'gaussian'
  | 'binomial'
  | 'poisson'
  | 'quasipoisson'
  | 'gamma'
  | 'multinomial';
export type CorrelationSignificanceKey = 'two_tailed' | 'one_tailed';
