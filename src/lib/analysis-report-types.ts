/** Structured analysis report from tensr-api `report_builder` (matches tensr-ui). */

export type ColumnMetadata = {
  name: string;
  label?: string | null;
  type?: string;
  width?: number;
  value_labels?: Record<string, string> | null;
  missing?: { user_values?: unknown; ranges?: unknown } | null;
  measure?: 'nominal' | 'ordinal' | 'scale' | string | null;
  eligible_if?: Array<{ column: string; op: string; value: string }> | null;
};

export type SchemaColumn = {
  name: string;
  type: string;
  missing_count: number;
  label?: string | null;
  measure?: string | null;
  measure_source?: string | null;
  value_labels?: Record<string, string> | null;
  storage_type?: string;
  width?: number;
  role?: string | null;
  column_kind?: string | null;
  column_type?: string | null;
  producing_operation?: string | null;
  source_text_column?: string | null;
  first_theme_of?: string | null;
  /** Distinct values, when known. Used to skip high-cardinality id columns. */
  uniqueCount?: number;
};

export type DatasetPreview = {
  headers: string[];
  rows: (string | number | boolean | null)[][];
};

export type AnalysisReportTrust = { notes: string[]; warnings: string[] };

export type AnalysisReportMetric = {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
};

export type AnalysisReportTable = {
  id: string;
  title: string;
  columns: string[];
  rows: string[][];
  count_rows?: string[][];
  apa_style?: boolean;
  apa_title?: string;
  notes?: string[];
  /** Narrative follow-up rendered below the table (e.g. MANOVA univariate interpretation). */
  interpretation?: string;
  /** Engine copy kept for ids; the builder table is the one shown. */
  superseded?: boolean;
};

export type SpssReportBlock = AnalysisReportTable;

/** Optional axis typing hints from the API (auto-detected when omitted). */
export type ChartAxisScale = 'linear' | 'datetime' | 'category';

type ChartAxisHints = {
  x_scale?: ChartAxisScale;
  y_scale?: ChartAxisScale;
  weighting?: 'weighted' | 'unweighted' | 'none';
  weighted_n?: number;
  unweighted_n?: number;
  /** Same column-letter test as the table; drawn on the chart when letters are present. */
  significance_note?: string;
  /** Draw the value on bars, points, slices and cells. */
  data_labels?: boolean;
  /** Where the value sits relative to the mark (outside / inside / centre). */
  data_label_position?: 'outside' | 'inside' | 'centre';
  /** Fixed decimal places for data labels (0–2). Omit for the auto 0/1 rule. */
  data_label_decimals?: 0 | 1 | 2;
  /** Free-text note drawn with the chart (survives reload with chart settings). */
  annotation?: string;
  /** Notes pinned to one category. The note stays on that bar when other rows hide. */
  pinned_notes?: { label: string; text: string }[];
  /** How to print mark values: percent shares vs plain means / scores (TEN-146 C15). */
  value_format?: 'percent' | 'plain';
  /** Linear trend test footnote attached with a trend line (TEN-146 C14). */
  trend_test?: boolean;
  /** Set false to hide the legend (default shows it when there is more than one series). */
  show_legend?: boolean;
  /** Plot series after the first against a right-hand Y scale (line charts). */
  secondary_y?: boolean;
  /** Title for the secondary Y axis when `secondary_y` is on. */
  y2_label?: string;
  /** Label each line/area at its last category. */
  end_point_labels?: boolean;
  /** Recolour marks from their values (above mean / traffic thirds). */
  conditional_colour?: 'none' | 'above_mean' | 'traffic';
};

/** Category series used by bar / line / area charts (optional errors and column letters). */
export type AnalysisReportCategorySeries = {
  name: string;
  values: number[];
  errors?: number[];
  error_kind?: 'se' | 'ci';
  /** Per-category column letters from the same test as the table (e.g. "AB"). */
  letters?: string[];
  /** Trend overlay. Spline samples can be longer than `values`. */
  trend?: number[];
  trend_kind?: 'linear' | 'ma' | 'loess' | 'spline';
  /** Which Y scale this series uses when the chart has a secondary axis. */
  y_axis?: 'primary' | 'secondary';
  /** Per-category fill override (conditional colour). Falls back to the series palette. */
  point_fills?: string[];
  /** Per-category cell counts (n) for hover tips. */
  counts?: number[];
  /**
   * Diverging Likert neutral: draw half the absolute value left of 0 and half
   * right so the row still sums to 100 (TEN-170 C5).
   */
  diverging_split?: boolean;
};

export type AnalysisReportChart =
  | ({
      kind: 'histogram';
      title: string;
      x_label: string;
      bins: { start: number; end: number; count: number }[];
      /** Value labels for coded/ordinal axes (codes → question labels). */
      x_tick_labels?: Record<string, string>;
    } & ChartAxisHints)
  | ({
      kind: 'scatter';
      title: string;
      x_label: string;
      y_label: string;
      points: {
        x: number;
        y: number;
        row_index?: number;
        /** Sparse map labels (correspondence / MDS). Prefer `group` for clusters. */
        label?: string;
        /** Colour + legend category (cluster / segment). */
        group?: string;
        weight?: number;
        /** Cell count for the hover tip. Absent when the table has no n. */
        n?: number;
        /** The reader's own groups: always named on the map, nudged clear of others, never left off. */
        always_label?: boolean;
      }[];
      point_size?: 'weight';
      /** Name every point (collision-aware) even when points also carry a legend group. */
      label_points?: boolean;
      /** Trend correspondence: movement arrows between waves. */
      arrows?: { x0: number; y0: number; x1: number; y1: number; label?: string }[];
      /** Value labels for coded/ordinal axes (codes → question labels). */
      x_tick_labels?: Record<string, string>;
      y_tick_labels?: Record<string, string>;
    } & ChartAxisHints)
  | ({
      /** Correspondence moonplot: brands as points, attributes as crescent moons. */
      kind: 'moonplot';
      title: string;
      x_label: string;
      y_label: string;
      points: {
        x: number;
        y: number;
        label?: string;
        always_label?: boolean;
        quality?: number;
      }[];
      moons: {
        x: number;
        y: number;
        label?: string;
        fill?: number;
        always_label?: boolean;
      }[];
      label_points?: boolean;
    } & ChartAxisHints)
  | ({
      kind: 'scatter_line';
      title: string;
      x_label: string;
      y_label: string;
      points: { x: number; y: number; row_index?: number; label?: string }[];
      line: { x0: number; y0: number; x1: number; y1: number };
    } & ChartAxisHints)
  | ({
      kind: 'step_line';
      title: string;
      x_label: string;
      y_label: string;
      points: { x: number; y: number; row_index?: number }[];
      interpolation?: 'step_after';
      censored?: { x: number; y: number }[];
    } & ChartAxisHints)
  | ({
      kind: 'boxplot';
      title: string;
      y_label: string;
      groups: {
        label: string;
        min: number;
        q1: number;
        median: number;
        q3: number;
        max: number;
        outliers?: number[];
        n?: number;
      }[];
    } & ChartAxisHints)
  | ({
      kind: 'bar_grouped' | 'bar_stacked' | 'bar_stacked_100' | 'bar_horizontal' | 'bar_diverging';
      title: string;
      x_label: string;
      y_label: string;
      categories: string[];
      series: AnalysisReportCategorySeries[];
      /** Per-category bar fills (e.g. accent highlight + grey rest). Falls back to series palette. */
      category_fills?: string[];
      /** Draw the value next to each bar (Paper 14c ranked reach). */
      data_labels?: boolean;
      /** Category whose label uses the accent weight/colour when category_fills is set. */
      highlight_category?: string;
    } & ChartAxisHints)
  | ({
      kind: 'line' | 'bar' | 'area' | 'area_stacked' | 'area_stacked_100';
      title: string;
      x_label: string;
      y_label: string;
      categories: string[];
      series: AnalysisReportCategorySeries[];
    } & ChartAxisHints)
  | ({
      kind: 'roc' | 'qq' | 'pp';
      title: string;
      x_label: string;
      y_label: string;
      points: { x: number; y: number }[];
      line?: { x0: number; y0: number; x1: number; y1: number };
      auc?: number | null;
    } & ChartAxisHints)
  | ({
      kind: 'density';
      title: string;
      x_label: string;
      y_label: string;
      series: { name: string; points: { x: number; y: number }[]; n?: number }[];
    } & ChartAxisHints)
  | ({
      kind: 'violin';
      title: string;
      y_label: string;
      groups: {
        label: string;
        min: number;
        q1: number;
        median: number;
        q3: number;
        max: number;
        density: { y: number; width: number }[];
        n?: number;
      }[];
    } & ChartAxisHints)
  | ({
      kind: 'pie' | 'donut';
      title: string;
      categories: string[];
      values: number[];
      /** Per-slice column letters from the same test as the table. */
      letters?: string[];
      /** Per-slice cell counts (n) for hover tips. */
      counts?: number[];
    } & ChartAxisHints)
  | ({
      /** One pie per banner column (Displayr clustered pie). */
      kind: 'pie_clustered';
      title: string;
      pies: {
        label: string;
        categories: string[];
        values: number[];
        letters?: string[];
        counts?: number[];
      }[];
    } & ChartAxisHints)
  | ({
      /** Spider / radar: axes around a circle, one polygon per series. */
      kind: 'radar';
      title: string;
      axes: string[];
      series: { name: string; values: number[]; counts?: number[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'heatmap';
      title: string;
      x_label: string;
      y_label: string;
      /** Column headings (left to right). */
      columns: string[];
      /** Row headings (top to bottom). */
      rows: string[];
      /** values[row][column] */
      values: number[][];
      /** counts[row][column] for hover tips. */
      counts?: number[][];
      /** letters[row][column] from the same test as the table. */
      letters?: string[][];
    } & ChartAxisHints)
  | ({
      kind: 'funnel';
      title: string;
      /** Stages in order, widest first when the data falls away. */
      stages: string[];
      values: number[];
      letters?: string[];
      /** Per-stage cell counts (n) for hover tips. */
      counts?: number[];
    } & ChartAxisHints)
  | ({
      kind: 'word_cloud';
      title: string;
      /** Theme / open-end labels sized by value (mention % or count share). */
      words: {
        label: string;
        value: number;
        /** Cell count (n) for hover tips when the table carries it. */
        n?: number;
        letter?: string;
      }[];
    } & ChartAxisHints)
  | ({
      /** Icon row / pictograph bar (TEN-146 C14). */
      kind: 'pictograph';
      title: string;
      icon?: 'person' | 'cup' | 'store';
      /** Single oversized icon, repeated icons, or a pictograph bar (Paper C14). */
      pictograph_style?: 'single' | 'repeated' | 'bar';
      /** Value each filled icon represents for repeated / bar styles. */
      icon_value?: number;
      rows: {
        label: string;
        value: number;
        filled: number;
        total: number;
        letter?: string;
        n?: number;
        /** Icon for this row when the pictograph changes image by value. */
        icon?: 'person' | 'cup' | 'store';
      }[];
    } & ChartAxisHints)
  | ({
      /** Dot or snake plot with column letters (TEN-146 C14). */
      kind: 'dot' | 'snake';
      title: string;
      categories: string[];
      series: {
        name: string;
        values: number[];
        letters?: string[];
        counts?: number[];
      }[];
    } & ChartAxisHints)
  | ({
      /** Big labelled figure(s) from a banner table (Displayr number tile). */
      kind: 'number_tile';
      title: string;
      tiles: {
        label: string;
        value: number;
        n?: number;
        letter?: string;
        /** Extra context under the label (e.g. metric row name). */
        caption?: string;
      }[];
      /** percent = share; signed = score with +/−; plain = raw number. */
      format?: 'percent' | 'signed' | 'plain';
    } & ChartAxisHints)
  | ({
      /** Classic semicircle gauge for the same figures as number_tile. */
      kind: 'gauge';
      title: string;
      tiles: {
        label: string;
        value: number;
        n?: number;
        letter?: string;
        caption?: string;
      }[];
      format?: 'percent' | 'signed' | 'plain';
      min: number;
      max: number;
    } & ChartAxisHints)
  | ({
      /** Geographic choropleth of place labels (Displayr map). */
      kind: 'map';
      title: string;
      /** Every place from the table (matched + custom). */
      regions: {
        label: string;
        value: number;
        fill: string;
        n?: number;
        letter?: string;
        /** Built-in UK geometry id when the label matched. */
        region_id?: string;
        /** Every outline id this place shades (coarse market cuts). */
        region_ids?: string[];
        /** Answer row used when places are banner columns. */
        metric?: string;
      }[];
      /** Stylised UK outline paths with fills for matched places. */
      outline: {
        id: string;
        label: string;
        d: string;
        fill: string;
        value?: number;
        n?: number;
        letter?: string;
        matched: boolean;
      }[];
      format?: 'percent' | 'signed' | 'plain';
      min: number;
      max: number;
      /** Built-in geography the outline uses (UK regions today). */
      geography?: 'uk';
      /** Stub answer the choropleth is shaded by (crosstab maps). */
      focus_label?: string;
    } & ChartAxisHints)
  | ({
      kind: 'sankey';
      title: string;
      nodes: { id: string; name: string }[];
      links: { source: string; target: string; value: number }[];
      /** Left column question (Asked · …) for routing-check view. */
      source_label?: string;
      /** Right column question (Answered · …) for routing-check view. */
      target_label?: string;
    } & ChartAxisHints)
  | ({
      kind: 'bump';
      title: string;
      x_label: string;
      y_label: string;
      /** Periods left to right, already in time order. */
      periods: string[];
      /** ranks[i] is the rank (1 = best) in periods[i]; null when the item is absent that period. */
      series: { name: string; ranks: (number | null)[]; values?: (number | null)[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'stream';
      title: string;
      x_label: string;
      y_label: string;
      /** Periods left to right, already in time order. */
      periods: string[];
      /** values[i] is the (weighted) count in periods[i]; 0 when the item is absent that period. */
      series: { name: string; values: number[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'venn';
      title: string;
      /** Two or three sets. Circle geometry is in a unit space where the larger circle has radius 1. */
      sets: { label: string; value: number; cx: number; cy: number; r: number }[];
      regions: {
        only_a: number;
        both: number;
        only_b: number;
        neither: number;
        only_c?: number;
        only_ab?: number;
        only_ac?: number;
        only_bc?: number;
        abc?: number;
      };
    } & ChartAxisHints)
  | ({
      /** One palm per case: stem = mean of attributes, fronds = each attribute. */
      kind: 'palm';
      title: string;
      attributes: string[];
      trees: { name: string; stem: number; values: number[] }[];
    } & ChartAxisHints)
  | ({
      /** One polyline per case across attribute axes. */
      kind: 'parallel';
      title: string;
      attributes: string[];
      axes: { label: string; min: number; max: number }[];
      series: { name: string; values: number[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'sparkline';
      title: string;
      x_label?: string;
      y_label?: string;
      periods: string[];
      series: { name: string; values: number[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'time_window';
      title: string;
      x_label?: string;
      y_label?: string;
      periods: string[];
      series: { name: string; values: number[] }[];
      window_start: number;
      window_end: number;
    } & ChartAxisHints)
  | ({
      kind: 'pyramid';
      title: string;
      bands: { label: string; value: number; n?: number }[];
    } & ChartAxisHints)
  | ({
      kind: 'mekko';
      title: string;
      columns: {
        label: string;
        width: number;
        segments: { label: string; value: number; share: number }[];
      }[];
    } & ChartAxisHints)
  | ({
      kind: 'diverging_bar';
      title: string;
      categories: string[];
      values: number[];
      x_label?: string;
      y_label?: string;
    } & ChartAxisHints)
  | ({
      kind: 'bar_skews';
      title: string;
      bars: { label: string; value: number; skew: number }[];
      x_label?: string;
      y_label?: string;
    } & ChartAxisHints)
  | ({
      kind: 'bean';
      title: string;
      y_label?: string;
      groups: {
        label: string;
        points: number[];
        density: { y: number; width: number }[];
        median: number;
        n?: number;
      }[];
    } & ChartAxisHints)
  | ({
      kind: 'histogram_2d';
      title: string;
      x_label?: string;
      y_label?: string;
      x_edges: number[];
      y_edges: number[];
      counts: number[][];
    } & ChartAxisHints)
  | ({
      kind: 'categorised_histogram';
      title: string;
      x_label?: string;
      y_label?: string;
      panels: { label: string; bins: { start: number; end: number; count: number }[] }[];
    } & ChartAxisHints)
  | ({
      kind: 'bar_crosstab';
      title: string;
      categories: string[];
      series: { name: string; values: number[] }[];
      x_label?: string;
      y_label?: string;
    } & ChartAxisHints)
  | ({
      kind: 'bar_race';
      title: string;
      frames: { period: string; bars: { name: string; value: number }[] }[];
      x_label?: string;
      y_label?: string;
    } & ChartAxisHints)
  | {
      kind: 'path_diagram';
      title: string;
      nodes: {
        id: string;
        x: number;
        y: number;
        label: string;
        kind: 'latent' | 'observed' | string;
      }[];
      edges: { from: string; to: string; label?: string }[];
    }
  | {
      kind: 'network';
      title: string;
      nodes: {
        id: string;
        x: number;
        y: number;
        label: string;
        full_label?: string;
        isolated?: boolean;
      }[];
      edges: { from: string; to: string; weight?: number; label?: string }[];
      note?: string;
    };

export type AnalysisReportBlock =
  | { type: 'interpretation'; content: string }
  | { type: 'metrics'; metrics: AnalysisReportMetric[] }
  | { type: 'table'; table: AnalysisReportTable }
  | { type: 'chart'; chart: AnalysisReportChart };

/** Agent Plan / Why preserved on the report after Approve (not only ephemeral chat). */
export type AnalysisReportApproach = {
  exploration?: string;
  rejected_alternative?: string;
  plan?: string;
  why_this_test?: string;
};

export type AnalysisReport = {
  meta: {
    analysis_key: string;
    title: string;
    subtitle: string;
    generated_at: string;
    rows_dataset: number;
    spss_procedure?: string;
    output_preferences?: {
      apaFormat?: boolean;
      includeCharts?: boolean;
      decimalPlaces?: number;
    };
  };
  summary: string;
  answer?: string;
  /** Combined narrative text (summary + follow-up paragraphs). */
  interpretation?: string;
  /** Pre-approval plan + method rationale kept with saved/run output. */
  approach?: AnalysisReportApproach;
  /** Multi-step tool exploration summary for this turn (Plan/Agent enrichment). */
  session_trace?: string;
  /** Cross-links to chained primary / enrichment reports opened in the same turn. */
  related_analyses?: Array<{
    label: string;
    relation: 'chained_diagnostic' | 'chained_from_primary';
    tab_id?: string;
    analysis_fingerprint?: string;
    run_id?: string;
  }>;
  metrics: AnalysisReportMetric[];
  /** @deprecated use blocks or charts */
  chart?: AnalysisReportChart | null;
  charts?: AnalysisReportChart[];
  blocks?: AnalysisReportBlock[];
  tables: AnalysisReportTable[];
  spss_blocks?: SpssReportBlock[];
  trust: AnalysisReportTrust;
  analysis_spec?: { analysis_key: string; inputs: Record<string, unknown> };
  assumption_checks?: {
    notes: string[];
    warnings: string[];
    interpretations?: string[];
    summary?: string;
  };
  exclusion_summary?: {
    rows_total: number;
    rows_used: number;
    rows_excluded: number;
    missing_selected?: number;
    not_asked_selected?: number;
    not_asked_sentence?: string;
    zero_or_missing_weight?: number;
    filtered_out?: number;
    other?: number;
  };
  case_exclusion_note?: string;
  analysis_log?: string;
  spss_syntax?: string;
  reproducibility?: { r_script?: string; spss_syntax?: string };
  r_syntax_verification?: {
    kind: 'verified' | 'verified_in_ci' | 'not_verified' | 'unknown' | 'pending';
    reason?: string;
    statement?: string;
    build_id?: string;
    delta?: { f?: number; df_between?: number; df_within?: number; n?: number };
  };
  plugin_verification?: {
    kind: 'not_verified' | 'unknown';
    reason?: string;
    statement?: string;
  };
};

export type AnalyzeResponse = {
  result: Record<string, unknown>;
  report: AnalysisReport;
  run_id?: string;
  provenance?: Record<string, unknown>;
  convention?: Record<string, unknown>;
  /** Present when the gateway queued the 180s banner worker. */
  status?: string;
  derived_dataset_id?: string;
  derived_dataset?: Record<string, unknown>;
  saved_variables?: Array<Record<string, unknown>>;
};
