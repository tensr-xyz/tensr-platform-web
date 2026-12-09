import { pyramidSeriesFromBannerBook } from './report-pyramid';

function bookWith(
  columns: Array<{ id: string; label: string }>,
  rows: Array<{ label: string; values: number[] }>
) {
  return {
    banner_columns: columns,
    rows: rows.map(row => ({
      label: row.label,
      kind: 'value',
      cells: columns.map((col, index) => ({
        banner_id: col.id,
        percent: row.values[index] ?? null,
      })),
    })),
  };
}

describe('pyramidSeriesFromBannerBook (TEN-144 C10)', () => {
  it.each([
    {
      name: 'gender × age bands',
      columns: [
        { id: 'total', label: 'Total' },
        { id: 'g_m', label: 'Male' },
        { id: 'g_f', label: 'Female' },
      ],
      rows: [
        { label: '18–34', values: [40, 22, 18] },
        { label: '35–54', values: [35, 17, 18] },
        { label: '55+', values: [25, 11, 14] },
      ],
      left: 'Male',
      right: 'Female',
      bandCount: 3,
    },
    {
      name: 'region × life stage without Total',
      columns: [
        { id: 'r_north', label: 'North' },
        { id: 'r_south', label: 'South' },
        { id: 'r_east', label: 'East' },
      ],
      rows: [
        { label: 'Students', values: [12, 9, 7] },
        { label: 'Working', values: [40, 38, 35] },
      ],
      left: 'North',
      right: 'South',
      bandCount: 2,
    },
    {
      name: 'brand favourability with lettered headers',
      columns: [
        { id: 'total', label: 'Total (A)' },
        { id: 'b_yes', label: 'Favourable (B)' },
        { id: 'b_no', label: 'Unfavourable (C)' },
      ],
      rows: [
        { label: 'Under 30', values: [50, 30, 20] },
        { label: '30–49', values: [45, 25, 20] },
        { label: '50+', values: [40, 18, 22] },
        { label: 'Base', values: [1000, 500, 500] },
      ],
      left: 'Favourable',
      right: 'Unfavourable',
      bandCount: 3,
    },
  ])(
    '$name uses labels and the first two data columns',
    ({ columns, rows, left, right, bandCount }) => {
      const series = pyramidSeriesFromBannerBook(bookWith(columns, rows));
      expect(series).not.toBeNull();
      expect(series!.leftLabel).toBe(left);
      expect(series!.rightLabel).toBe(right);
      expect(series!.bands).toHaveLength(bandCount);
      expect(series!.bands.every(band => band.label && !/^[a-z]+_\w+$/i.test(band.label))).toBe(
        true
      );
    }
  );

  it('returns null when fewer than two data columns exist', () => {
    expect(
      pyramidSeriesFromBannerBook(
        bookWith([{ id: 'total', label: 'Total' }], [{ label: 'All', values: [100] }])
      )
    ).toBeNull();
    expect(pyramidSeriesFromBannerBook(null)).toBeNull();
    expect(pyramidSeriesFromBannerBook({})).toBeNull();
  });
});
