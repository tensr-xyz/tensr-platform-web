import { loadTablesSettled } from './stale-table';
import { findingFromOverview } from '@/lib/flow-report';

const mkRows = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    datasetId: 'd',
    label: `Question ${index}`,
    number: index + 1,
  }));

describe('Key findings fill in as each table opens', () => {
  test.each([1, 6, 27])(
    '%i tables: every table is reported as it opens, before the rest',
    async n => {
      const rows = mkRows(n);
      const seen: string[] = [];
      let settledWhenFirstSeen = -1;
      let done = 0;
      await loadTablesSettled(
        rows,
        async row => {
          await new Promise(resolve => setTimeout(resolve, 1));
          done += 1;
          return { ok: true, id: row.id };
        },
        {
          concurrency: 3,
          onReady: row => {
            if (!seen.length) settledWhenFirstSeen = done;
            seen.push(row.id);
          },
        }
      );
      expect(seen.sort()).toEqual(rows.map(row => row.id).sort());
      // The first table is reported before all of them have been read (unless there is only one).
      if (n > 3) expect(settledWhenFirstSeen).toBeLessThan(n);
    }
  );

  test('a screen that throws on one table does not lose it or the others', async () => {
    const rows = mkRows(4);
    const settled = await loadTablesSettled(rows, async row => ({ id: row.id }), {
      onReady: row => {
        if (row.id === 't1') throw new Error('cannot paint');
      },
    });
    expect(settled.ready).toHaveLength(4);
    expect(settled.failed).toHaveLength(0);
  });

  test.each([
    [{ id: 'a', title: 'Region', number: 1 }],
    [{ id: 'b', title: 'How satisfied are you overall?', number: 12 }],
    [{ id: 'c', title: 'Unnumbered', number: null }],
  ])('an overview title is marked as not yet read, so it is not shown as a finding', row => {
    const finding = findingFromOverview(row);
    expect(finding.pending).toBe(true);
    expect(finding.headline).toBe(row.title);
    expect(finding.bars).toEqual([]);
  });
});
