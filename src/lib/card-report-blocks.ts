/**
 * TEN-96 C7: each choice / pricing / drivers card declares the report blocks
 * Add to Report must render — never "first table → % bars".
 */

export type CardReportTable = {
  title: string;
  columns: string[];
  rows: string[][];
};

export type CardReportBar = { label: string; percent: number };

export type CardReportCurveSeries = {
  label: string;
  color: string;
  values: number[];
};

export type CardReportCurveChart = {
  title: string;
  prices: number[];
  series: CardReportCurveSeries[];
  /** y values are already 0–100 shares when true. */
  valuesArePercent?: boolean;
};

export type CardReportBlocks = {
  /** Preferred slide table title (case-insensitive). */
  tableTitle: string;
  /** Bars for a share / reach / importance chart. Empty when the card uses curves. */
  bars: CardReportBar[];
  /** Multi-series price / purchase curves (Van Westendorp, Gabor-Granger). */
  curveChart: CardReportCurveChart | null;
  /** Slide layout: chart only, table only, or both. */
  layout: 'chart' | 'table' | 'chart_and_table';
  /** Chart flavour the slide should paint. */
  chartKind: 'bars' | 'curves' | 'none';
};

type RegistryEntry = {
  /** Match when op equals or starts with one of these (casefold). */
  ops: string[];
  tableTitle: string;
  altTableTitles?: string[];
  chartKind: 'bars' | 'curves' | 'none';
  /** Table that feeds bars / curves (defaults to tableTitle). */
  chartTableTitle?: string;
  layout: 'chart' | 'table' | 'chart_and_table';
  /** Column name (or substring) for the bar value. */
  valueColumn?: string;
  /** Column name for the bar / row label. */
  labelColumn?: string;
};

/** Every card type Add to Report must honour (TURF, MaxDiff, conjoint, pricing, drivers). */
export const CARD_REPORT_REGISTRY: RegistryEntry[] = [
  {
    ops: ['turf'],
    tableTitle: 'Incremental reach',
    altTableTitles: ['Selected items', 'Reach and frequency'],
    chartKind: 'bars',
    chartTableTitle: 'Incremental reach',
    layout: 'chart_and_table',
    labelColumn: 'item added',
    valueColumn: 'reach',
  },
  {
    ops: ['maxdiff'],
    tableTitle: 'Preference share',
    chartKind: 'bars',
    layout: 'chart_and_table',
    labelColumn: 'item',
    valueColumn: 'share',
  },
  {
    ops: ['conjoint', 'choice_simulator'],
    tableTitle: 'Attribute importance',
    altTableTitles: ['Preference share', 'Utilities'],
    chartKind: 'bars',
    chartTableTitle: 'Attribute importance',
    layout: 'chart_and_table',
    labelColumn: 'attribute',
    valueColumn: 'importance',
  },
  {
    ops: ['van_westendorp'],
    tableTitle: 'Price curves',
    altTableTitles: ['Price points'],
    chartKind: 'curves',
    chartTableTitle: 'Price curves',
    layout: 'chart_and_table',
  },
  {
    ops: ['gabor_granger'],
    tableTitle: 'Purchase curve',
    altTableTitles: ['Revenue-maximising price'],
    chartKind: 'curves',
    chartTableTitle: 'Purchase curve',
    layout: 'chart_and_table',
  },
  {
    ops: ['drivers', 'driver_analysis'],
    tableTitle: 'Driver importance',
    altTableTitles: ['Model fit'],
    chartKind: 'bars',
    layout: 'chart_and_table',
    labelColumn: 'driver',
    valueColumn: '% of explained',
  },
];

const VW_CURVE_COLORS: Record<string, string> = {
  'too cheap': '#1E6B58',
  cheap: '#3A8F78',
  expensive: '#A15C12',
  'too expensive': '#C47A2E',
};

const GG_CURVE_COLORS: Record<string, string> = {
  'willing to buy': '#1E6B58',
  revenue: '#A15C12',
};

function fold(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function findTable(tables: CardReportTable[], title: string): CardReportTable | undefined {
  const wanted = fold(title);
  return tables.find(table => fold(table.title) === wanted);
}

function findTableAny(tables: CardReportTable[], titles: string[]): CardReportTable | undefined {
  for (const title of titles) {
    const match = findTable(tables, title);
    if (match) return match;
  }
  return undefined;
}

/** Registry entry for this analysis op, or null for generic runs. */
export function cardReportEntryForOp(op: string | null | undefined): RegistryEntry | null {
  const text = fold(String(op || ''));
  if (!text) return null;
  for (const entry of CARD_REPORT_REGISTRY) {
    for (const prefix of entry.ops) {
      if (text === prefix || text.startsWith(`${prefix}_`) || text.startsWith(prefix)) {
        return entry;
      }
    }
  }
  return null;
}

function columnIndex(table: CardReportTable, needle: string): number {
  const wanted = fold(needle);
  const exact = table.columns.findIndex(column => fold(column) === wanted);
  if (exact >= 0) return exact;
  return table.columns.findIndex(column => fold(column).includes(wanted));
}

function parseNumber(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

function parseShare(text: string): number | null {
  const raw = String(text ?? '').trim();
  const value = parseNumber(raw);
  if (value === null || value < 0) return null;
  if (raw.includes('%')) return value;
  // 0–1 shares become percent points for the slide bars.
  if (value <= 1) return value * 100;
  return value;
}

function barsFromTable(
  table: CardReportTable,
  labelColumn: string | undefined,
  valueColumn: string | undefined
): CardReportBar[] {
  const labelAt =
    (labelColumn ? columnIndex(table, labelColumn) : -1) >= 0
      ? columnIndex(table, labelColumn!)
      : 0;
  let valueAt = valueColumn ? columnIndex(table, valueColumn) : -1;
  if (valueAt < 0) {
    valueAt = table.columns.findIndex(column => /%|percent|share|reach|importance/i.test(column));
  }
  if (valueAt < 0 && table.columns.length >= 2) valueAt = 1;
  if (labelAt < 0 || valueAt < 0) return [];

  const bars: CardReportBar[] = [];
  for (const row of table.rows) {
    const label = String(row[labelAt] ?? '').trim();
    if (!label) continue;
    const percent = parseShare(String(row[valueAt] ?? ''));
    if (percent === null) continue;
    bars.push({ label, percent: Math.round(percent * 10) / 10 });
  }
  return bars;
}

function vwCurves(table: CardReportTable): CardReportCurveChart | null {
  const priceAt = columnIndex(table, 'price');
  if (priceAt < 0) return null;
  const seriesCols = Object.keys(VW_CURVE_COLORS).map(key => ({
    key,
    label: key.replace(/\b\w/g, ch => ch.toUpperCase()).replace('Too Cheap', 'Too cheap'),
    color: VW_CURVE_COLORS[key]!,
    index: columnIndex(table, key),
  }));
  // Fix labels to the card's title case.
  const labels: Record<string, string> = {
    'too cheap': 'Too cheap',
    cheap: 'Cheap',
    expensive: 'Expensive',
    'too expensive': 'Too expensive',
  };
  if (seriesCols.some(col => col.index < 0)) return null;
  const prices: number[] = [];
  const values: number[][] = seriesCols.map(() => []);
  for (const row of table.rows) {
    const price = parseNumber(String(row[priceAt] ?? ''));
    if (price === null) continue;
    const parsed = seriesCols.map(col => parseNumber(String(row[col.index] ?? '')));
    if (parsed.some(value => value === null)) continue;
    prices.push(price);
    parsed.forEach((value, index) => {
      const share = value as number;
      values[index].push(share > 1 ? share / 100 : share);
    });
  }
  if (prices.length < 2) return null;
  return {
    title: 'Van Westendorp curves',
    prices,
    series: seriesCols.map((col, index) => ({
      label: labels[col.key] || col.label,
      color: col.color,
      values: values[index],
    })),
    valuesArePercent: false,
  };
}

function ggCurves(table: CardReportTable): CardReportCurveChart | null {
  const priceAt = columnIndex(table, 'price');
  const willingAt = columnIndex(table, 'willing');
  const revenueAt = columnIndex(table, 'revenue');
  if (priceAt < 0 || willingAt < 0 || revenueAt < 0) return null;
  const prices: number[] = [];
  const willing: number[] = [];
  const revenue: number[] = [];
  for (const row of table.rows) {
    const price = parseNumber(String(row[priceAt] ?? ''));
    const share = parseShare(String(row[willingAt] ?? ''));
    const rev = parseNumber(String(row[revenueAt] ?? ''));
    if (price === null || share === null || rev === null) continue;
    prices.push(price);
    willing.push(share);
    revenue.push(rev);
  }
  if (prices.length < 2) return null;
  return {
    title: 'Purchase and revenue',
    prices,
    series: [
      {
        label: 'Willing to buy',
        color: GG_CURVE_COLORS['willing to buy']!,
        values: willing,
      },
      {
        label: 'Revenue',
        color: GG_CURVE_COLORS.revenue!,
        values: revenue,
      },
    ],
    valuesArePercent: true,
  };
}

/**
 * Report blocks for a card-typed analysis run. Returns null for generic ops so
 * the existing first-table / share-bar path stays unchanged.
 */
export function cardReportBlocksFromTables(
  op: string | null | undefined,
  tables: CardReportTable[]
): CardReportBlocks | null {
  const entry = cardReportEntryForOp(op);
  if (!entry) return null;
  const table =
    findTable(tables, entry.tableTitle) || findTableAny(tables, entry.altTableTitles || []);
  if (!table) return null;

  const chartTable = findTable(tables, entry.chartTableTitle || entry.tableTitle) || table;

  if (entry.chartKind === 'curves') {
    const curveChart =
      fold(entry.ops[0] || '') === 'van_westendorp' ? vwCurves(chartTable) : ggCurves(chartTable);
    if (!curveChart) {
      // Still pin the labelled table rather than inventing % bars from Price points.
      return {
        tableTitle: table.title,
        bars: [],
        curveChart: null,
        layout: 'table',
        chartKind: 'none',
      };
    }
    return {
      tableTitle: table.title,
      bars: [],
      curveChart,
      layout: entry.layout,
      chartKind: 'curves',
    };
  }

  if (entry.chartKind === 'none') {
    return {
      tableTitle: table.title,
      bars: [],
      curveChart: null,
      layout: 'table',
      chartKind: 'none',
    };
  }

  const bars = barsFromTable(chartTable, entry.labelColumn, entry.valueColumn);
  return {
    tableTitle: table.title,
    bars,
    curveChart: null,
    layout: bars.length ? entry.layout : 'table',
    chartKind: bars.length ? 'bars' : 'none',
  };
}

/** True when Add to Report should keep both chart and table on one slide. */
export function cardWantsChartAndTable(op: string | null | undefined): boolean {
  const entry = cardReportEntryForOp(op);
  return entry?.layout === 'chart_and_table';
}

/** Prefer this table title for the live slide table, when the op is a card type. */
export function preferredCardTableTitle(op: string | null | undefined): string | null {
  return cardReportEntryForOp(op)?.tableTitle || null;
}

/** Ops covered by the registry — used by the contract test. */
export function cardReportRegistryOps(): string[] {
  return CARD_REPORT_REGISTRY.flatMap(entry => entry.ops);
}
