import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import {
  chartFromBannerSeries,
  chartSeriesFromBook,
  type BannerColumn,
  type BannerRow,
} from '@/lib/flow-survey';

const POSITIVE = new Set(['yes', 'y', 'true', '1', 'aware', 'selected', 'mentioned', 'ticked']);
const NEGATIVE = new Set([
  'no',
  'n',
  'false',
  '0',
  'not aware',
  'unaware',
  'not selected',
  'not mentioned',
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parsePercent(cell: unknown): number | null {
  if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
  const text = String(cell ?? '')
    .trim()
    .replace(/,/g, '');
  if (!text || text === '—' || text === '-') return null;
  const bare = text.endsWith('%') ? text.slice(0, -1).trim() : text;
  const value = Number(bare);
  return Number.isFinite(value) ? value : null;
}

function questionLabel(title: unknown): string {
  const text = String(title || '').trim();
  const prefix = 'Frequency Table: ';
  return text.startsWith(prefix)
    ? text.slice(prefix.length).trim() || 'Question'
    : text || 'Question';
}

function isFrequencySummaryRow(label: string): boolean {
  const folded = label.trim().toLowerCase();
  return (
    folded === 'total' ||
    folded === 'total respondents' ||
    folded === 'missing' ||
    folded === 'base'
  );
}

function categoryShares(table: Record<string, unknown>): Array<{ label: string; percent: number }> {
  const headers = Array.isArray(table.columns) ? table.columns.map(String) : [];
  let validAt = headers.findIndex(
    header => /valid/i.test(header) && (/%|percent/i.test(header) || header.trim() === 'Valid %')
  );
  if (validAt < 0) {
    validAt = headers.findIndex(
      header => /respondent/i.test(header) && (/%|percent/i.test(header) || header.includes('%'))
    );
  }
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const shares: Array<{ label: string; percent: number }> = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const label = String(row[0] ?? '').trim();
    if (!label || isFrequencySummaryRow(label)) continue;
    const percent = validAt >= 0 ? parsePercent(row[validAt]) : parsePercent(row[3] ?? row[2]);
    if (percent == null) continue;
    shares.push({ label, percent });
  }
  return shares;
}

function positiveShare(shares: Array<{ label: string; percent: number }>): number | null {
  if (!shares.length) return null;
  const byFold = new Map(shares.map(item => [item.label.toLowerCase(), item.percent]));
  let positive: number | undefined;
  let negative: number | undefined;
  for (const [label, percent] of byFold) {
    if (POSITIVE.has(label)) positive = percent;
    if (NEGATIVE.has(label)) negative = percent;
  }
  if (shares.length === 1 && positive != null) return positive;
  if (shares.length === 2 && positive != null && negative != null) return positive;
  return null;
}

/** Build a bar chart from frequency tables when the report did not attach one. */
export function chartFromFrequencyTables(
  tables: unknown,
  weighting: 'weighted' | 'unweighted' | 'none' = 'none'
): AnalysisReportChart | null {
  if (!Array.isArray(tables) || !tables.length) return null;
  const blocks = tables.filter((table): table is Record<string, unknown> =>
    Boolean(table && typeof table === 'object')
  );
  if (!blocks.length) return null;

  if (blocks.length >= 2) {
    const multi: Array<{ label: string; percent: number }> = [];
    for (const block of blocks) {
      const shares = categoryShares(block);
      const yes = positiveShare(shares);
      if (yes == null) {
        multi.length = 0;
        break;
      }
      multi.push({ label: questionLabel(block.title), percent: yes });
    }
    if (multi.length >= 2) {
      return {
        kind: 'bar_grouped',
        title: 'Percent yes',
        x_label: 'Question',
        y_label: 'Valid percent',
        categories: multi.map(item => item.label),
        series: [{ name: 'Yes', values: multi.map(item => item.percent) }],
        weighting,
      };
    }
  }

  const shares = categoryShares(blocks[0]);
  if (!shares.length) return null;
  const question = questionLabel(blocks[0].title);
  const multi =
    Boolean(blocks[0].multiple_response) || blocks[0].mr_base === 'percent_of_respondents';
  const seriesName = multi ? 'Percent of respondents' : 'Valid percent';
  return {
    kind: 'bar_grouped',
    title: question,
    x_label: question,
    y_label: seriesName,
    categories: shares.map(item => item.label),
    series: [{ name: seriesName, values: shares.map(item => item.percent) }],
    weighting,
  };
}

function bannerCellPercent(row: BannerRow, bannerId: string): number | null {
  const found = (row.cells || []).find(item => item.banner_id === bannerId);
  if (!found) return null;
  if (typeof found.percent === 'number' && Number.isFinite(found.percent)) return found.percent;
  return null;
}

function stubDisplayLabel(stub: string, meta: Record<string, unknown> | null): string {
  if (!stub) return '';
  const info = asRecord(meta?.[stub]);
  const label = String(info?.label || info?.variable_label || '').trim();
  return label || stub;
}

function valueDisplayLabel(
  stub: string,
  code: string,
  meta: Record<string, unknown> | null
): string {
  const info = asRecord(meta?.[stub]);
  const labels = asRecord(info?.value_labels) || {};
  const text = code.trim();
  if (!text) return '';
  for (const key of [text, text.replace(/\.0$/, '')]) {
    const labelled = labels[key];
    if (labelled != null && String(labelled).trim()) return String(labelled).trim();
  }
  const asInt = Number(text);
  if (Number.isFinite(asInt)) {
    const labelled = labels[String(Math.trunc(asInt))];
    if (labelled != null && String(labelled).trim()) return String(labelled).trim();
  }
  return text;
}

function stubPositiveShare(
  rows: BannerRow[],
  bannerId: string,
  stub: string,
  meta: Record<string, unknown> | null
): number | null {
  const shares: Array<{ label: string; percent: number }> = [];
  for (const row of rows) {
    const code = String(row.label || '').trim();
    const percent = bannerCellPercent(row, bannerId);
    if (percent == null) continue;
    shares.push({ label: valueDisplayLabel(stub, code, meta), percent });
  }
  return positiveShare(shares);
}

function bannerCellIndex(row: BannerRow, bannerId: string): number | null {
  const found = (row.cells || []).find(item => item.banner_id === bannerId);
  if (!found) return null;
  if (typeof found.index === 'number' && Number.isFinite(found.index)) return found.index;
  return null;
}

/**
 * When the table was ranked by index, chart index values in that order (TEN-192 C1).
 * Reach-ordered bars disagree with a lead that quotes top indices.
 */
function chartFromIndexRankedBook(
  record: Record<string, unknown>,
  weighting: 'weighted' | 'unweighted' | 'none'
): AnalysisReportChart | null {
  const ranked = asRecord(record.ranked_by);
  if (
    !ranked ||
    String(ranked.statistic || '')
      .trim()
      .toLowerCase() !== 'index'
  )
    return null;
  const columnId = String(ranked.column_id || '').trim();
  if (!columnId) return null;
  const rows = (Array.isArray(record.rows) ? record.rows : []).filter((row): row is BannerRow =>
    Boolean(row && typeof row === 'object')
  );
  const meta =
    asRecord(record.column_metadata) ||
    asRecord(asRecord(record.provenance)?.column_metadata) ||
    null;
  const categories: string[] = [];
  const values: number[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const kind = String(row.kind || 'value');
    if (['header', 'mean', 'sd', 'base', 'net'].includes(kind)) continue;
    const stub = String(row.column || '').trim();
    if (!stub || seen.has(stub)) continue;
    const index = bannerCellIndex(row, columnId);
    if (index == null) continue;
    seen.add(stub);
    categories.push(stubDisplayLabel(stub, meta) || stub);
    values.push(index);
  }
  if (categories.length < 2) return null;
  const descending =
    String(ranked.direction || 'desc')
      .trim()
      .toLowerCase() !== 'asc';
  const order = values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => (descending ? b.value - a.value : a.value - b.value) || a.index - b.index)
    .map(item => item.index);
  return {
    kind: 'bar_grouped',
    title: String(record.title || '').trim() || 'Index',
    x_label: 'Question',
    y_label: 'Index',
    categories: order.map(index => categories[index]!),
    series: [{ name: 'Index', values: order.map(index => values[index]!) }],
    weighting,
  };
}

/**
 * Labelled bar chart from a banner / reach book when the report has none.
 * Several yes/no stubs on Total → one bar per question (% yes).
 * With demographic hosts (e.g. gender) → grouped bars: stubs on X, one series per host.
 */
export function chartFromBannerBook(
  book: unknown,
  weighting: 'weighted' | 'unweighted' | 'none' = 'none'
): AnalysisReportChart | null {
  const record = asRecord(book);
  if (!record) return null;
  const rankedChart = chartFromIndexRankedBook(record, weighting);
  if (rankedChart) return rankedChart;

  const rows = (Array.isArray(record.rows) ? record.rows : []).filter((row): row is BannerRow =>
    Boolean(row && typeof row === 'object')
  );
  const bannerColumns = (Array.isArray(record.banner_columns) ? record.banner_columns : []).filter(
    (column): column is BannerColumn => Boolean(column && typeof column === 'object')
  );
  if (!rows.length || !bannerColumns.length) return null;

  const valueRows = rows.filter(row => {
    const kind = String(row.kind || 'value');
    return (
      !['header', 'mean', 'sd', 'base', 'net'].includes(kind) && String(row.label || '').trim()
    );
  });
  if (!valueRows.length) return null;

  const byStub = new Map<string, BannerRow[]>();
  const stubOrder: string[] = [];
  for (const row of valueRows) {
    const stub = String(row.column || '').trim();
    if (!stub) continue;
    if (!byStub.has(stub)) {
      stubOrder.push(stub);
      byStub.set(stub, []);
    }
    byStub.get(stub)!.push(row);
  }

  const totalId =
    bannerColumns.find(column => column.id === 'total')?.id ||
    (bannerColumns.length === 1 ? bannerColumns[0]!.id : '');
  const hosts = bannerColumns.filter(column => column.id !== 'total');
  const meta =
    asRecord(record.column_metadata) ||
    asRecord(asRecord(record.provenance)?.column_metadata) ||
    null;

  if (stubOrder.length >= 2 && hosts.length) {
    const hostSeries: Array<{ name: string; values: number[] }> = [];
    for (const column of hosts.slice(0, 24)) {
      const bannerId = String(column.id || '').trim();
      if (!bannerId) continue;
      const values: number[] = [];
      for (const stub of stubOrder) {
        const yes = stubPositiveShare(byStub.get(stub) || [], bannerId, stub, meta);
        if (yes == null) {
          values.length = 0;
          break;
        }
        values.push(yes);
      }
      if (!values.length) {
        hostSeries.length = 0;
        break;
      }
      const name =
        String(column.label || column.column_label || column.id || '').trim() || bannerId;
      hostSeries.push({ name, values });
    }
    if (hostSeries.length) {
      const title = String(record.title || '').trim() || 'Percent yes';
      return {
        kind: 'bar_grouped',
        title,
        x_label: 'Question',
        y_label: 'Percent',
        categories: stubOrder.map(stub => stubDisplayLabel(stub, meta)),
        series: hostSeries,
        weighting,
      };
    }
  }

  if (stubOrder.length >= 2 && totalId) {
    const multi: Array<{ label: string; percent: number }> = [];
    for (const stub of stubOrder) {
      const yes = stubPositiveShare(byStub.get(stub) || [], totalId, stub, meta);
      if (yes == null) {
        multi.length = 0;
        break;
      }
      multi.push({ label: stubDisplayLabel(stub, meta), percent: yes });
    }
    if (multi.length >= 2) {
      const title = String(record.title || '').trim() || 'Percent yes';
      return {
        kind: 'bar_grouped',
        title,
        x_label: 'Question',
        y_label: 'Percent',
        categories: multi.map(item => item.label),
        series: [{ name: 'Yes', values: multi.map(item => item.percent) }],
        weighting,
      };
    }
  }

  const series = chartSeriesFromBook(record);
  if (!series.length) return null;
  const chart = chartFromBannerSeries(series, 'bar', {
    title: String(record.title || '').trim(),
    yLabel: 'Percent',
  });
  if (!chart || chart.kind !== 'bar_grouped') return null;
  return { ...chart, weighting };
}

function pushChart(charts: AnalysisReportChart[], chart: unknown) {
  if (!chart || typeof chart !== 'object') return;
  const kind = String((chart as { kind?: unknown }).kind || '');
  if (!kind) return;
  charts.push(chart as AnalysisReportChart);
}

/**
 * Prefer `charts` when the report lists them. `chart` is often the same drawing as
 * `charts[0]`, and pushing both is what put two segment maps on one card.
 */
function pushReportCharts(charts: AnalysisReportChart[], layer: Record<string, unknown> | null) {
  if (!layer) return;
  const listed = Array.isArray(layer.charts) ? layer.charts : [];
  const fromList = listed.filter(item => item && typeof item === 'object');
  if (fromList.length) {
    for (const chart of fromList) pushChart(charts, chart);
    return;
  }
  pushChart(charts, layer.chart);
}

function chartsFromEnvelope(envelope: Record<string, unknown> | null): AnalysisReportChart[] {
  if (!envelope) return [];
  const charts: AnalysisReportChart[] = [];
  const report = asRecord(envelope.report);
  if (report) {
    pushReportCharts(charts, report);
  } else {
    pushChart(charts, envelope.chart);
  }
  // A missing-data result can put the pattern chart on the report and the by-case
  // chart on the envelope. Both stay; dedupe drops a copy of the same drawing.
  if (Array.isArray(envelope.charts)) {
    for (const chart of envelope.charts) pushChart(charts, chart);
  }
  const nested = asRecord(envelope.result);
  if (nested) {
    const nestedReport = asRecord(nested.report);
    if (nestedReport) {
      pushReportCharts(charts, nestedReport);
    } else {
      pushChart(charts, nested.chart);
    }
    if (!charts.length) {
      const frequencyTables =
        (Array.isArray(nested.frequency_tables) && nested.frequency_tables) ||
        (Array.isArray(envelope.frequency_tables) && envelope.frequency_tables) ||
        null;
      const weight = asRecord(nested.weight) || asRecord(envelope.weight);
      const stats = asRecord(nested.statistics_block);
      const weighting =
        weight?.column || weight?.weight_aware || (stats && 'Weighted base' in stats)
          ? 'weighted'
          : 'none';
      const derived =
        chartFromFrequencyTables(frequencyTables, weighting) ||
        chartFromBannerBook(nested, weighting) ||
        chartFromBannerBook(envelope, weighting);
      if (derived) charts.push(derived);
    }
  } else if (!charts.length) {
    const weight = asRecord(envelope.weight);
    const weighting = weight?.column || weight?.weight_aware ? 'weighted' : 'none';
    const derived =
      chartFromFrequencyTables(envelope.frequency_tables, weighting) ||
      chartFromBannerBook(envelope, weighting);
    if (derived) charts.push(derived);
  }
  return charts;
}

/** Strip a leading "Weighted " so the same axes are not shown twice. */
function chartTitleKey(title: unknown): string {
  const text = String(title || '').trim();
  return text.replace(/^Weighted\s+/i, '');
}

/** Banner column letters on a stub ("Harbour Press (A)") are not part of the title label. */
function plainCategory(label: unknown): string {
  return String(label || '')
    .trim()
    .replace(/\s+\([A-Z]\)$/, '');
}

function chartCategories(chart: AnalysisReportChart): string[] | null {
  if (!('categories' in chart) || !Array.isArray(chart.categories)) return null;
  return chart.categories.map(plainCategory);
}

function chartValues(chart: AnalysisReportChart): number[] | null {
  const record = chart as unknown as Record<string, unknown>;
  if (Array.isArray(record.values) && record.values.every(value => typeof value === 'number')) {
    return record.values as number[];
  }
  const series = record.series;
  if (!Array.isArray(series) || !series.length) return null;
  const first = series[0];
  if (!first || typeof first !== 'object') return null;
  const values = (first as { values?: unknown }).values;
  if (!Array.isArray(values) || !values.every(value => typeof value === 'number')) return null;
  return values as number[];
}

function letteredCategories(chart: AnalysisReportChart): boolean {
  if (!('categories' in chart) || !Array.isArray(chart.categories)) return false;
  return chart.categories.some(label => /\s+\([A-Z]\)$/.test(String(label || '').trim()));
}

function withPlainCategories(chart: AnalysisReportChart): AnalysisReportChart {
  if (!letteredCategories(chart) || !('categories' in chart) || !Array.isArray(chart.categories)) {
    return chart;
  }
  return { ...chart, categories: chart.categories.map(plainCategory) };
}

/** A shorter bar chart of the same titles and shares is the partial copy of the full chart. */
function partialBarOf(smaller: AnalysisReportChart, larger: AnalysisReportChart): boolean {
  if (smaller.kind !== larger.kind) return false;
  const smallTitle = 'title' in smaller ? chartTitleKey(smaller.title) : '';
  const largeTitle = 'title' in larger ? chartTitleKey(larger.title) : '';
  if (!smallTitle || smallTitle !== largeTitle) return false;
  const smallCats = chartCategories(smaller);
  const largeCats = chartCategories(larger);
  const smallValues = chartValues(smaller);
  const largeValues = chartValues(larger);
  if (!smallCats || !largeCats || !smallValues || !largeValues) return false;
  if (smallCats.length >= largeCats.length || smallCats.length !== smallValues.length) return false;
  if (largeCats.length !== largeValues.length) return false;
  const large = new Map(largeCats.map((label, index) => [label, largeValues[index]!]));
  return smallCats.every((label, index) => {
    const value = large.get(label);
    return value != null && Math.abs(value - smallValues[index]!) < 0.05;
  });
}

/** What a chart draws, without its title or axis names. */
function chartDataKey(chart: AnalysisReportChart): string {
  const record = chart as unknown as Record<string, unknown>;
  const { title: _title, x_label: _x, y_label: _y, categories, ...data } = record;
  const plain = Array.isArray(categories) ? categories.map(plainCategory) : categories;
  return JSON.stringify({ ...data, categories: plain });
}

/**
 * One map drawn twice. Two scatters with the same axes, the same number of points and the same
 * segments are the same map even when the copies differ in title or in how far each point was
 * rounded (the run and its stored copy reach the card by two routes).
 */
function mapIdentity(chart: AnalysisReportChart): string {
  if (chart.kind !== 'scatter' || !chart.points.length) return '';
  const groups = Array.from(
    new Set(
      chart.points.map(point =>
        'group' in point && typeof point.group === 'string' ? point.group.trim() : ''
      )
    )
  )
    .filter(Boolean)
    .sort();
  return JSON.stringify({
    kind: chart.kind,
    x: String(chart.x_label || '').trim(),
    y: String(chart.y_label || '').trim(),
    count: chart.points.length,
    groups,
  });
}

/**
 * The same figures drawn twice are one chart, whatever each copy titled itself: a result that
 * reaches a card or the report by two routes (the run and its stored copy) must not print twice.
 * The weighted copy wins over a bare one.
 */
export function dedupeSameFigures(list: AnalysisReportChart[]): AnalysisReportChart[] {
  const charts: AnalysisReportChart[] = [];
  const seen = new Map<string, number>();
  for (const chart of list) {
    if (!chart || typeof chart !== 'object') continue;
    const key = JSON.stringify({
      kind: chart.kind,
      title: 'title' in chart ? chartTitleKey(chart.title) : '',
      categories: chartCategories(chart) ?? undefined,
    });
    const dataKey = JSON.stringify({ kind: chart.kind, data: chartDataKey(chart) });
    const mapKey = mapIdentity(chart);
    const prior = seen.get(key) ?? seen.get(dataKey) ?? (mapKey ? seen.get(mapKey) : undefined);
    if (prior !== undefined) {
      const oldTitle = 'title' in charts[prior] ? String(charts[prior].title || '') : '';
      const newTitle = 'title' in chart ? String(chart.title || '') : '';
      if (/^Weighted\s+/i.test(newTitle) && !/^Weighted\s+/i.test(oldTitle)) {
        charts[prior] = withPlainCategories(chart);
      } else if (letteredCategories(charts[prior]!) && !letteredCategories(chart)) {
        charts[prior] = chart;
      }
      continue;
    }
    seen.set(key, charts.length);
    seen.set(dataKey, charts.length);
    if (mapKey) seen.set(mapKey, charts.length);
    charts.push(chart);
  }
  const kept: AnalysisReportChart[] = [];
  for (const chart of charts) {
    const fuller = charts.find(other => other !== chart && partialBarOf(chart, other));
    if (fuller) continue;
    kept.push(withPlainCategories(chart));
  }
  return kept;
}

/** Charts attached to tool results / stored runs for Flow cards. */
export function chartsFromToolPayloads(results: unknown): AnalysisReportChart[] {
  const list = Array.isArray(results) ? results : results ? [results] : [];
  const found: AnalysisReportChart[] = [];
  for (const item of list) {
    const record = asRecord(item);
    if (!record) continue;
    const nested = asRecord(record.result);
    found.push(...chartsFromEnvelope(record), ...chartsFromEnvelope(nested));
  }
  return dedupeSameFigures(found);
}
