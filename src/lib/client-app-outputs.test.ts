import { outputPickerOptions, readableOutputTitle, type PickableRun } from './client-app-outputs';

const columns = [
  { name: 'sat_reason', label: 'Reason for satisfaction' },
  { name: 'region', label: 'Region of residence (Q4)' },
  { name: 'spend_month', label: 'Monthly spend' },
  { name: 'age_band', label: 'Age band' },
];

describe('readableOutputTitle', () => {
  it.each([
    ['Sentiment for sat_reason', 'Sentiment for Reason for satisfaction'],
    ['sat_reason × region', 'Reason for satisfaction × Region of residence'],
    ['spend_month by age_band', 'Monthly spend by Age band'],
    ['kmeans - k=3', 'K-means clusters · 3 groups'],
    ['hierarchical - k=1', 'Hierarchical clusters · 1 group'],
    ['pca', 'Principal components'],
    ['Weighted brand_awareness by wave_no', 'Weighted brand awareness by wave no'],
  ])('reads %j as %j', (title, expected) => {
    expect(readableOutputTitle(title, columns)).toBe(expected);
  });

  it('keeps a title that already reads well', () => {
    expect(readableOutputTitle('Awareness by wave', columns)).toBe('Awareness by wave');
  });
});

const run = (over: Partial<PickableRun> & Pick<PickableRun, 'id' | 'title'>): PickableRun => ({
  op: 'frequencies',
  created_at: '2026-12-01T10:00:00Z',
  datasetId: 'd1',
  base: 100,
  ...over,
});

describe('outputPickerOptions', () => {
  it('collapses repeats of the same output into the newest one', () => {
    const options = outputPickerOptions(
      [
        run({ id: 'a', title: 'Sentiment for sat_reason', created_at: '2026-12-01T09:00:00Z' }),
        run({ id: 'b', title: 'Sentiment for sat_reason', created_at: '2026-12-03T09:00:00Z' }),
        run({ id: 'c', title: 'Sentiment for sat_reason', created_at: '2026-12-02T09:00:00Z' }),
      ],
      { d1: columns }
    );
    expect(options).toEqual([{ value: 'b', label: 'Sentiment for Reason for satisfaction' }]);
  });

  it.each([
    ['repeat', [run({ id: 'a', title: 'T' }), run({ id: 'b', title: 'T' })], 1],
    ['different title', [run({ id: 'a', title: 'T' }), run({ id: 'b', title: 'U' })], 2],
    [
      'different analysis',
      [run({ id: 'a', title: 'T', op: 'x' }), run({ id: 'b', title: 'T', op: 'y' })],
      2,
    ],
    [
      'different data',
      [run({ id: 'a', title: 'T' }), run({ id: 'b', title: 'T', datasetId: 'd2' })],
      2,
    ],
    [
      'different base',
      [run({ id: 'a', title: 'T', base: 10 }), run({ id: 'b', title: 'T', base: 20 })],
      2,
    ],
    [
      'different weighting',
      [run({ id: 'a', title: 'T', weighting: 'Weighted' }), run({ id: 'b', title: 'T' })],
      2,
    ],
  ])('%s', (_name, runs, count) => {
    expect(outputPickerOptions(runs, {})).toHaveLength(count);
  });

  it('tells apart different outputs that read the same, by base', () => {
    const options = outputPickerOptions(
      [run({ id: 'a', title: 'Spend', base: 120 }), run({ id: 'b', title: 'Spend', base: 1200 })],
      {}
    );
    expect(options.map(item => item.label)).toEqual(['Spend (base 120)', 'Spend (base 1,200)']);
  });

  it('tells apart by weighting, then by when it was saved', () => {
    const weighted = outputPickerOptions(
      [
        run({ id: 'a', title: 'Spend', weighting: 'Weighted' }),
        run({ id: 'b', title: 'Spend', weighting: 'Unweighted' }),
      ],
      {}
    );
    expect(weighted.map(item => item.label)).toEqual(['Spend (weighted)', 'Spend (unweighted)']);
    const sameEverything = outputPickerOptions(
      [
        run({ id: 'a', title: 'Spend', op: 'x', created_at: '2026-12-01T09:00:00Z' }),
        run({ id: 'b', title: 'Spend', op: 'y', created_at: '2026-12-02T09:00:00Z' }),
      ],
      {}
    );
    const labels = sameEverything.map(item => item.label);
    expect(new Set(labels).size).toBe(2);
    expect(labels.every(label => /saved/.test(label))).toBe(true);
  });

  it('never drops an output an app already uses', () => {
    const options = outputPickerOptions(
      [
        run({ id: 'new', title: 'T', created_at: '2026-12-03T00:00:00Z' }),
        run({ id: 'old', title: 'T', created_at: '2026-12-01T00:00:00Z' }),
      ],
      {},
      ['old']
    );
    expect(options.map(item => item.value).sort()).toEqual(['new', 'old']);
    expect(new Set(options.map(item => item.label)).size).toBe(2);
  });

  it('never shows a variable name when the data names the question', () => {
    const options = outputPickerOptions(
      [
        run({ id: 'a', title: 'sat_reason × region' }),
        run({ id: 'b', title: 'spend_month by age_band', base: 5 }),
      ],
      { d1: columns }
    );
    expect(options.map(item => item.label).join(' ')).not.toMatch(/_/);
  });
});
