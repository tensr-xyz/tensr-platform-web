import type { BannerChartSeries, BannerColumnDistribution } from '@/lib/flow-survey';

/** A recorded answer list for chart tests. Counts come from these values, not from a mean. */
export function recordedDistribution(
  name: string,
  values: number[],
  bannerId?: string
): BannerColumnDistribution {
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? min;
  const pick = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))] ?? min;
  const span = max > min ? max - min : 1;
  const bins = Array.from({ length: 4 }, (_, index) => {
    const start = min + (span * index) / 4;
    const end = min + (span * (index + 1)) / 4;
    const count = values.filter(value =>
      index === 3 ? value >= start && value <= end : value >= start && value < end
    ).length;
    return { start, end, count };
  });
  return {
    name,
    ...(bannerId ? { bannerId } : {}),
    n: values.length,
    bins,
    box: { min, q1: pick(0.25), median: pick(0.5), q3: pick(0.75), max, outliers: [] },
    density: [
      { x: min, y: 0.05 },
      { x: (min + max) / 2, y: 0.2 },
      { x: max, y: 0.05 },
    ],
    values,
  };
}

/** Attach recorded answers so a means chart can draw in a unit test. */
export function withRecordedDistributions(series: BannerChartSeries[]): BannerChartSeries[] {
  return series.map(row => {
    if (row.valueKind !== 'mean' || row.distributions?.length) return row;
    return {
      ...row,
      distributions: row.values.map((cell, index) =>
        recordedDistribution(
          cell.name,
          [
            cell.value - 4 - index,
            cell.value - 1,
            cell.value,
            cell.value + 2,
            cell.value + 7 + index,
          ],
          cell.name === 'Total' ? 'total' : undefined
        )
      ),
    };
  });
}

it('bins a recorded answer list from the values', () => {
  const dist = recordedDistribution('Total', [2, 4, 4, 10], 'total');
  expect(dist.n).toBe(4);
  expect(dist.box.median).toBe(4);
  expect(dist.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(4);
});
