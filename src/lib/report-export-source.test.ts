import { pickReportDocumentDataset, reportExportCandidates } from '@/lib/report-export-source';

const withPages = (n: number) => ({
  has_document: true,
  document: { pages: Array.from({ length: n }, (_, i) => ({ id: `p${i}` })) },
});

describe('reportExportCandidates', () => {
  it('keeps order, drops blanks and repeats', () => {
    expect(reportExportCandidates(['a', ''], [null, 'b', 'a'], [undefined, ' c '])).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(reportExportCandidates([], [])).toEqual([]);
  });
});

describe('pickReportDocumentDataset', () => {
  it('uses the active file when it holds the Report', async () => {
    const read = jest.fn(async (id: string) => (id === 'a' ? withPages(4) : withPages(9)));
    expect(await pickReportDocumentDataset(['a', 'b'], read)).toBe('a');
  });

  it('falls through to the file that holds the pages (cleaned copy, earlier wave)', async () => {
    for (const [pages, want] of [
      [{ a: null, b: withPages(19) }, 'b'],
      [{ a: { has_document: false, document: null }, b: withPages(0), c: withPages(2) }, 'c'],
      [{ a: withPages(0), b: withPages(0), c: withPages(0), d: withPages(1) }, 'd'],
    ] as const) {
      const read = async (id: string) =>
        (pages as Record<string, ReturnType<typeof withPages> | null>)[id] ?? null;
      expect(await pickReportDocumentDataset(Object.keys(pages), read)).toBe(want);
    }
  });

  it('treats a failed read as no pages and returns blank when no file has a Report', async () => {
    const read = async (id: string) => {
      if (id === 'a') throw new Error('timeout');
      return id === 'b' ? withPages(3) : null;
    };
    expect(await pickReportDocumentDataset(['a', 'b'], read)).toBe('b');
    expect(await pickReportDocumentDataset(['a', 'c'], read)).toBe('');
    expect(await pickReportDocumentDataset([], read)).toBe('');
  });
});
