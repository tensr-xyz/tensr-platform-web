import {
  dataCheckCards,
  dataChecksFooterNote,
  dataChecksPassedLine,
  dataChecksTitle,
} from './data-checks-panel';
import type { DataChecksReport } from './dataset-data-ops';

const report: DataChecksReport = {
  respondents: 6,
  n_columns: 4,
  summary: {
    issues: 2,
    construction_issues: 1,
    out_of_range: 1,
    straightline_questions: 1,
    summary_table_candidates: 3,
  },
  construction: [
    {
      kind: 'out_of_range',
      kind_label: 'Value outside the labelled scale',
      column: 'age',
      label: 'Age',
      message: 'Age has 3 answer(s) outside the labelled scale 1–99.',
      codes: ['120'],
      count: 3,
    },
  ],
  straightlining: [
    {
      kind: 'straightlining',
      kind_label: 'Same answer down a grid',
      label: 'Satisfaction',
      columns: ['sat_1', 'sat_2', 'sat_3'],
      column_labels: ['Price', 'Service', 'Range'],
      straightline_count: 2,
      respondent_pct: 33.3,
      message: 'Satisfaction: 2 respondent(s) gave the same answer on every item (33.3%).',
    },
  ],
  summary_tables: [{ column: 'region', label: 'Region', n_categories: 4 }],
  issue_labels: {
    missing_label: 'Missing variable label',
    unlabeled_code: 'Value in data with no label',
    unused_label: 'Label never used in the data',
    duplicate_label: 'Duplicate variable label',
    out_of_range: 'Value outside the labelled scale',
    empty_column: 'No answers in this column',
    straightlining: 'Same answer down a grid',
  },
};

describe('data checks panel helpers', () => {
  it('builds look-at cards with labels and Show the N', () => {
    const cards = dataCheckCards(report);
    expect(cards).toHaveLength(2);
    expect(cards[0]?.title).toContain('Age');
    expect(cards[0]?.title).toContain('3');
    expect(cards[0]?.showLabel).toBe('Show the 3');
    expect(cards[0]?.column).toBe('age');
    expect(cards[1]?.title).toContain('Satisfaction');
    expect(cards[1]?.showLabel).toBe('Show the 2');
    expect(cards[1]?.columns).toEqual(['sat_1', 'sat_2', 'sat_3']);
  });

  it('titles the dialog from the look-at count', () => {
    expect(dataChecksTitle(0)).toBe('Data checks · all clear');
    expect(dataChecksTitle(1)).toBe('Data checks · 1 to look at');
    expect(dataChecksTitle(3)).toBe('Data checks · 3 to look at');
    expect(dataChecksTitle(0, { loading: true })).toBe('Data checks · checking…');
    expect(dataChecksTitle(3, { loading: true })).toBe('Data checks · checking…');
  });

  it('lists passed checks without naming codes', () => {
    const line = dataChecksPassedLine(report);
    expect(line).toMatch(/^✓ \d+ other checks passed · /);
    expect(line).toContain('labels');
    expect(line).not.toMatch(/\b(sat_1|age|region)\b/);
    expect(dataChecksFooterNote()).toContain('after each upload');
  });
});

describe('unusual values cards', () => {
  const outlier = (column: string, label: string, count: number, extremes: number[]) => ({
    kind: 'outlier',
    kind_label: 'Unusual values',
    column,
    label,
    count,
    n_answered: 100,
    n_above: count,
    n_below: 0,
    low_fence: 0,
    high_fence: 50,
    extreme_values: extremes,
    histogram: { edges: [0, 1], counts: [100] },
    message: `${label}: ${count} above 50, far from the other answers.`,
  });

  it.each([
    [[outlier('spend', 'Weekly spend', 3, [900, 800, 700, 600])]],
    [[outlier('mins', 'Minutes on page', 1, [4100])]],
    [[outlier('a', 'Alpha', 2, []), outlier('b', 'Beta', 5, [12000.5])]],
  ])('adds a card per question, with labels and Show the N (%#)', outliers => {
    const withOutliers: DataChecksReport = {
      ...report,
      construction: [],
      straightlining: [],
      outliers,
    };
    const cards = dataCheckCards(withOutliers);
    expect(cards).toHaveLength(outliers.length);
    for (const card of cards) {
      const source = outliers.find(item => item.column === card.column)!;
      expect(card.kind).toBe('outlier');
      expect(card.title).toBe(`Unusual values: ${source.label} · ${source.count}`);
      expect(card.showLabel).toBe(`Show the ${source.count}`);
      expect(card.detail).toContain(source.label);
      expect(card.detail).not.toContain(source.column === 'a' ? 'zzz' : `${source.column}_`);
    }
    expect(cards.map(card => card.count)).toEqual(
      [...cards.map(card => card.count)].sort((x, y) => y - x)
    );
  });

  it('keeps working on reports from before the check existed, and drops it from the passed strip', () => {
    expect(dataCheckCards({ ...report, outliers: undefined })).toHaveLength(2);
    const line = dataChecksPassedLine({
      ...report,
      outliers: [outlier('spend', 'Weekly spend', 3, [900])],
    });
    expect(line ?? '').not.toContain('unusual values');
    const passedCount = (value: string | null) =>
      Number(/(\d+) other checks/.exec(value ?? '')?.[1]);
    const withLabel = {
      ...report,
      issue_labels: { ...report.issue_labels, outlier: 'Unusual values' },
    };
    expect(passedCount(dataChecksPassedLine(withLabel))).toBe(
      passedCount(dataChecksPassedLine(report)) + 1
    );
  });
});
