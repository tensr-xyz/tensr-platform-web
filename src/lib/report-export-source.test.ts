import {
  currentExportDatasetId,
  exportFormatWaitsForReportPages,
  exportPinFileIds,
  inUseExportCandidates,
  pickReportDocumentDataset,
  reportExportCandidates,
  reportFileRequest,
  reportFileSource,
  reportPagesPlan,
  shouldMountExportDialog,
} from '@/lib/report-export-source';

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
    // Stops after the in-use hit — never fans out the rest (TEN-158 C6).
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('a');
  });

  it('falls through to the file that holds the pages (cleaned copy, earlier wave)', async () => {
    for (const [pages, want] of [
      [{ a: null, b: withPages(19) }, 'b'],
      [{ a: { has_document: false, document: null }, b: withPages(0), c: withPages(2) }, 'c'],
      [{ a: withPages(0), b: withPages(0), c: withPages(0), d: withPages(1) }, 'd'],
    ] as const) {
      const read = jest.fn(
        async (id: string) =>
          (pages as Record<string, ReturnType<typeof withPages> | null>)[id] ?? null
      );
      expect(await pickReportDocumentDataset(Object.keys(pages), read)).toBe(want);
      const wantIndex = Object.keys(pages).indexOf(want);
      expect(read).toHaveBeenCalledTimes(wantIndex + 1);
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

  it.each([
    [['in-use', ...Array.from({ length: 30 }, (_, i) => `v${i}`)], 'in-use', 1],
    [['empty', 'second', ...Array.from({ length: 28 }, (_, i) => `old-${i}`)], 'second', 2],
    [Array.from({ length: 31 }, (_, i) => `wave-${i}`), 'wave-0', 1],
  ] as const)(
    'never fans out report reads across %j working versions (stops at %s after %s reads)',
    async (candidates, want, reads) => {
      const read = jest.fn(async (id: string) => {
        if (id === 'empty') return { has_document: false, document: null };
        return withPages(3);
      });
      expect(await pickReportDocumentDataset([...candidates], read)).toBe(want);
      expect(read).toHaveBeenCalledTimes(reads);
    }
  );
});

describe('inUseExportCandidates (TEN-158 C6)', () => {
  it.each([
    ['ds-live', ['ds-live']],
    ['  ds-wave-3  ', ['ds-wave-3']],
    ['', []],
    [null, []],
    [undefined, []],
  ] as const)('keeps only the in-use file %j → %j', (inUse, want) => {
    expect(inUseExportCandidates(inUse)).toEqual(want);
  });
});

describe('exportPinFileIds (TEN-158 C5/C6)', () => {
  it.each([
    [true, 'ds-in-use', ['ds-in-use']],
    [true, '  ds-live  ', ['ds-live']],
    [true, '', []],
    [true, null, []],
    [false, 'ds-in-use', []],
    [false, '', []],
  ] as const)('exportOpen=%s inUse=%j → %j', (open, inUse, want) => {
    expect(exportPinFileIds(open, inUse)).toEqual(want);
  });
});

describe('exportFormatWaitsForReportPages (TEN-158 C5)', () => {
  it.each([
    ['docx', true],
    ['pptx', true],
    ['xlsx', true],
    ['pdf', true],
    ['md', true],
    ['csv', false],
    ['sav', false],
    ['dta', false],
    ['scripts', false],
    ['SAV', false],
  ] as const)('%s waits=%s', (id, want) => {
    expect(exportFormatWaitsForReportPages(id)).toBe(want);
  });
});

describe('currentExportDatasetId', () => {
  it.each([
    ['current wins over the file a table was built on', ['now', ['old'], ['older']], 'now'],
    ['a blank current falls back to the first table file', ['', ['old', 'x'], ['older']], 'old'],
    ['then to a pin file', [undefined, [undefined, ''], [' pin ']], 'pin'],
    ['nothing at all is an empty id', [null, [], []], ''],
    ['the same file listed twice is still that file', ['a', ['a'], ['a']], 'a'],
  ] as const)('%s', (_name, [current, tables, pins], want) => {
    expect(currentExportDatasetId(current, [...tables], [...pins])).toBe(want);
  });
});

describe('reportFileSource', () => {
  it.each([
    [{ datasetId: 'f1', pinnedRunCount: 0 }, 'report'],
    [{ datasetId: 'f1', pinnedRunCount: 9 }, 'report'],
    [{ datasetId: '', pinnedRunCount: 2 }, 'pins'],
    [{ datasetId: undefined, pinnedRunCount: 0 }, 'none'],
    [{ datasetId: '  ', pinnedRunCount: 0 }, 'none'],
  ] as const)('%j builds from %s', (args, want) => {
    expect(reportFileSource(args)).toBe(want);
  });
});

describe('reportFileRequest', () => {
  it.each([
    ['pdf', 'f1', ['p1', 'p2'], 'Habits'],
    ['docx', 'file with/odd chars', [], 'Q3 "wave" study'],
    ['pdf', 'f2', Array.from({ length: 19 }, (_, i) => `page-${i}`), ''],
  ] as const)(
    '%s on %s sends the ticked pages and the name',
    (format, datasetId, pageIds, name) => {
      const request = reportFileRequest({ datasetId, format, pageIds: [...pageIds], name });
      expect(request.path).toBe(
        `/datasets/${encodeURIComponent(datasetId)}/export/report?format=${format}`
      );
      expect(request.init.method).toBe('POST');
      expect(JSON.parse(request.init.body)).toEqual({ page_ids: pageIds, name, format });
    }
  );

  it.each([
    ['print_book', { paper: 'a4', header: 'Book', footer: 'Table book', logoLabel: 'Tensr' }],
    ['narrative', {}],
    ['portrait', {}],
  ] as const)('sends %s edition fields for TEN-138 PDF variants', (format, extra) => {
    const request = reportFileRequest({
      datasetId: 'ds-1',
      format,
      pageIds: ['p1', 'p2', 'p3'],
      name: 'IGI',
      edition: format,
      ...extra,
    });
    expect(request.path).toContain(`format=${format}`);
    const body = JSON.parse(request.init.body);
    expect(body.page_ids).toEqual(['p1', 'p2', 'p3']);
    expect(body.edition).toBe(format);
  });
});

describe('reportPagesPlan', () => {
  it.each([
    [{ kind: 'report', datasetId: '', datasetPending: true }, 'wait'],
    [{ kind: 'report', datasetId: undefined, datasetPending: true }, 'wait'],
    [{ kind: 'report', datasetId: 'd1', datasetPending: false }, 'read'],
    [{ kind: 'report', datasetId: 'd1', datasetPending: true }, 'read'],
    [{ kind: 'report', datasetId: '', datasetPending: false }, 'none'],
    [{ kind: 'table', datasetId: '', datasetPending: true }, 'none'],
    [{ kind: 'chart', datasetId: 'd9' }, 'none'],
  ])('opens the dialog and decides what to do with the pages: %j', (input, expected) => {
    expect(reportPagesPlan(input)).toBe(expected);
  });
});

describe('shouldMountExportDialog', () => {
  it.each([
    [true, 'p1', true],
    [true, '  proj  ', true],
    [true, '', false],
    [true, null, false],
    [false, 'p1', false],
  ] as const)('exportOpen=%s projectId=%j → %s', (open, projectId, want) => {
    expect(shouldMountExportDialog(open, projectId)).toBe(want);
  });
});
