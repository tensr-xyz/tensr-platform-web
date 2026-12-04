import {
  fileWideBaseN,
  fileWideMissingCount,
  isFileWideColumnPage,
  missingRowsCaption,
  percentOfBase,
  rowsFromFileWideCounts,
  fileWideCodeCount,
  shouldAcceptColumnValuesPage,
  variableShareCaption,
} from './file-wide-column-shares';

describe('file-wide column shares (TEN-148)', () => {
  it('accepts whole-file pages for closed, multi, and all-missing columns', () => {
    // Closed single-code question
    expect(
      shouldAcceptColumnValuesPage({
        n: 500,
        counts: { '1': 101, '2': 399 },
      })
    ).toBe(true);
    // Pipe-split multi themes
    expect(
      shouldAcceptColumnValuesPage({
        n: 800,
        counts: { Taste: 160, Price: 90 },
      })
    ).toBe(true);
    // Every cell blank — still a real file base
    expect(shouldAcceptColumnValuesPage({ n: 120, counts: {} })).toBe(true);
  });

  it('rejects preview fallbacks and malformed payloads', () => {
    expect(shouldAcceptColumnValuesPage({ n: 50, counts: null })).toBe(false);
    expect(shouldAcceptColumnValuesPage({ counts: { a: 1 } })).toBe(false);
    expect(isFileWideColumnPage({ n: 50, counts: { a: 1 }, fallback: true })).toBe(false);
    expect(isFileWideColumnPage({ n: 0, counts: {} })).toBe(true);
  });

  it('captions and percents use file n, never a settled "loaded rows" base', () => {
    const file = { n: 800, counts: { Good: 161 }, missing: 320 };
    expect(variableShareCaption(file, true)).toBe('% of all 800 rows');
    expect(variableShareCaption(undefined, false)).toBe('% of all rows');
    expect(variableShareCaption({ n: 0, fallback: true }, true)).toBe('% of all rows');
    expect(fileWideBaseN(file, 50)).toBe(800);
    expect(fileWideBaseN({ fallback: true, n: 0 }, 50)).toBe(50);
    expect(percentOfBase(161, 800)).toBe(20);
    expect(percentOfBase(7, 50)).toBe(14);
    expect(fileWideMissingCount(file, 20)).toBe(320);
    expect(missingRowsCaption(320, 800)).toBe('40% · 320 rows');
    expect(missingRowsCaption(20, 50)).toBe('40% · 20 rows');
    expect(missingRowsCaption(0, 800)).toBe('None');
  });

  it('builds labelled share rows for weighted-looking and code-keyed counts', () => {
    expect(
      rowsFromFileWideCounts({
        counts: { '1': 101, '2': 399 },
        value_labels: { '1': 'Consistent quality', '2': 'Other' },
      })
    ).toEqual([
      { label: 'Other', count: 399 },
      { label: 'Consistent quality', count: 101 },
    ]);
    expect(
      rowsFromFileWideCounts({
        counts: { price: 40, Price: 10, quality: 5 },
        value_labels: { price: 'Price', quality: 'Quality' },
      })
    ).toEqual([
      { label: 'Price', count: 50 },
      { label: 'Quality', count: 5 },
    ]);
    expect(rowsFromFileWideCounts({ counts: { '—': 9, Taste: 3 } })).toEqual([
      { label: 'Taste', count: 3 },
    ]);
  });
});

describe('fileWideCodeCount', () => {
  const many = (n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), 10 + i]));

  it('counts every code, not just the rows shown', () => {
    expect(fileWideCodeCount({ counts: many(12) })).toBe(12);
    expect(rowsFromFileWideCounts({ counts: many(12) }).length).toBe(8);
    expect(fileWideCodeCount({ counts: many(30) })).toBe(30);
    expect(fileWideCodeCount({ counts: many(3) })).toBe(3);
  });

  it('merges codes that share a label and skips blanks', () => {
    expect(
      fileWideCodeCount({
        counts: { '1': 5, '2': 4, '3': 2, '—': 9 },
        value_labels: { '1': 'Yes', '2': 'Yes', '3': 'No' },
      })
    ).toBe(2);
  });

  it('includes labelled codes nobody picked', () => {
    expect(
      fileWideCodeCount({
        counts: { '1': 5 },
        value_labels: { '1': 'A', '2': 'B', '3': 'C', '4': 'D' },
      })
    ).toBe(4);
  });

  it('falls back when there are no whole-file counts', () => {
    expect(fileWideCodeCount(null, 5)).toBe(5);
    expect(fileWideCodeCount({}, 0)).toBe(0);
  });
});

describe('code frame base and locks (TEN-148)', () => {
  const { codeFrameBase, lockedThemeCounts } = jest.requireActual('./file-wide-column-shares');

  it.each([
    // [page, uncoded]
    [{ n: 800, missing: 320, answered_n: 500 }, 20, 500],
    [{ n: 120, missing: 0, answered_n: 120 }, 0, 120],
    [{ n: 40, missing: 30, answered_n: 12 }, 2, 12],
  ])('reads shares over the people who answered %#', (page, uncoded, base) => {
    const shown = codeFrameBase(page, true);
    expect(shown.base).toBe(base);
    expect(shown.uncoded).toBe(uncoded);
    expect(shown.caption).toBe(`% of ${base.toLocaleString('en-GB')} who answered`);
  });

  it('never reports more uncoded answers than answered people allow', () => {
    expect(codeFrameBase({ n: 50, missing: 0, answered_n: 10 }, true).uncoded).toBe(0);
  });

  it('falls back to the file rows when the verbatim column is unknown', () => {
    const shown = codeFrameBase({ n: 800, missing: 100 }, true);
    expect(shown.base).toBe(800);
    expect(shown.caption).toBe('% of all 800 rows');
    expect(shown.uncoded).toBeNull();
  });

  it('never prints a preview-window base before the file-wide page has loaded', () => {
    expect(codeFrameBase(null, false)).toEqual({
      base: 0,
      caption: '% of all rows',
      uncoded: null,
    });
    expect(codeFrameBase({ n: 50 }, false).caption).toBe('% of all rows');
  });

  it('counts locked answers per theme once each', () => {
    expect(
      lockedThemeCounts({ a: ['Price', 'Taste'], b: ['Price'], c: ['Taste', 'Taste'] })
    ).toEqual({
      Price: 2,
      Taste: 2,
    });
    expect(lockedThemeCounts({ a: [] })).toEqual({});
    expect(lockedThemeCounts(null)).toEqual({});
  });
});
