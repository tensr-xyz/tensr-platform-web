import {
  MIN_TABLE_FIT,
  estimateTableHeight,
  estimateWrappedLines,
  fitTableScale,
  footnoteWithoutBase,
  pageHasBaseLineFor,
  tableColumnShares,
} from './report-table-fit';

const PAGE = 820;
const PAGE_H = (820 * 7.5) / 13.333;

function grid(bodyRows: number, columns: number, label = 'Answer'): string[][] {
  const header = ['', ...Array.from({ length: columns - 1 }, (_, i) => `Group ${i + 1}`)];
  const body = Array.from({ length: bodyRows }, (_, r) => [
    `${label} ${r + 1}`,
    ...Array.from({ length: columns - 1 }, () => '42%'),
  ]);
  return [header, ...body];
}

describe('tableColumnShares', () => {
  it.each([1, 2, 3, 5, 9, 14])('sums to one and keeps the label column widest (%i columns)', n => {
    const shares = tableColumnShares(n);
    expect(shares).toHaveLength(n);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    if (n > 1) expect(shares[0]).toBeGreaterThanOrEqual(Math.max(...shares.slice(1)));
  });

  it('has nothing for no columns', () => {
    expect(tableColumnShares(0)).toEqual([]);
  });
});

describe('estimateWrappedLines', () => {
  it.each([
    ['Yes', 200, 1],
    ['', 200, 1],
    ['Friendly and helpful when I need to ask a question about anything at all', 120, 5],
    ['Short label', 400, 1],
  ])('wraps %j in %ipx', (text, width, atLeast) => {
    const lines = estimateWrappedLines(text, width, 12);
    expect(lines).toBeGreaterThanOrEqual(atLeast === 5 ? 3 : 1);
    if (atLeast === 1) expect(lines).toBe(1);
  });

  it('takes more lines in a narrower column', () => {
    const text = 'A reasonably long answer label that needs room';
    expect(estimateWrappedLines(text, 80, 12)).toBeGreaterThan(estimateWrappedLines(text, 300, 12));
  });

  it('breaks a word that is longer than the line', () => {
    expect(estimateWrappedLines('x'.repeat(100), 60, 12)).toBeGreaterThan(5);
  });

  it('counts each paragraph', () => {
    expect(estimateWrappedLines('one\ntwo\nthree', 400, 12)).toBe(3);
  });
});

describe('estimateTableHeight', () => {
  it('grows with the number of rows', () => {
    expect(estimateTableHeight(grid(10, 4), 700, 12)).toBeGreaterThan(
      estimateTableHeight(grid(3, 4), 700, 12)
    );
  });

  it('grows when labels have to wrap', () => {
    const long = grid(4, 6, 'A long answer label that will not fit on one line of its column');
    expect(estimateTableHeight(long, 500, 12)).toBeGreaterThan(
      estimateTableHeight(grid(4, 6), 500, 12)
    );
  });

  it('is zero for an empty table', () => {
    expect(estimateTableHeight([], 500, 12)).toBe(0);
  });
});

describe('fitTableScale', () => {
  const base = { pagePx: PAGE, pageHeightPx: PAGE_H, fontPx: 14 };

  it.each([
    { name: 'a small table in a tall frame', rows: grid(3, 4), frame: { w: 0.84, h: 0.5 } },
    { name: 'two rows in a wide frame', rows: grid(2, 3), frame: { w: 0.9, h: 0.4 } },
  ])('leaves $name at full size', ({ rows, frame }) => {
    expect(fitTableScale({ ...base, rows, frame })).toBe(1);
  });

  it.each([
    { name: '12 rows, 5 columns', rows: grid(12, 5), frame: { w: 0.84, h: 0.4 } },
    {
      name: '8 rows with long labels, 7 columns',
      rows: grid(8, 7, 'A rather long answer label that wraps across several lines'),
      frame: { w: 0.7, h: 0.45 },
    },
    { name: '6 rows in a short frame', rows: grid(6, 3), frame: { w: 0.8, h: 0.22 } },
  ])('shrinks $name until it fits', ({ rows, frame }) => {
    const scale = fitTableScale({ ...base, rows, frame });
    expect(scale).toBeLessThan(1);
    expect(scale).toBeGreaterThanOrEqual(MIN_TABLE_FIT);
    const widthPx = frame.w * PAGE - 11;
    const needed = estimateTableHeight(rows, widthPx / scale, base.fontPx) * scale;
    if (scale > MIN_TABLE_FIT) expect(needed).toBeLessThanOrEqual(frame.h * PAGE_H - 11 + 0.5);
  });

  it('never goes below the smallest scale', () => {
    expect(fitTableScale({ ...base, rows: grid(60, 8), frame: { w: 0.5, h: 0.2 } })).toBe(
      MIN_TABLE_FIT
    );
  });

  it('makes room for a title and a footnote', () => {
    const rows = grid(7, 4);
    const frame = { w: 0.84, h: 0.4 };
    const plain = fitTableScale({ ...base, rows, frame });
    const withChrome = fitTableScale({
      ...base,
      rows,
      frame,
      title: 'Which of these words describe the brand, thinking about the last month?',
      caption: 'Base: all respondents (1,204) · Weighted · Letters: 95% vs column',
      hasMoreNote: true,
    });
    expect(withChrome).toBeLessThanOrEqual(plain);
  });

  it('is full size when there is nothing to draw', () => {
    expect(fitTableScale({ ...base, rows: [], frame: { w: 0.5, h: 0.5 } })).toBe(1);
  });
});

describe('pageHasBaseLineFor', () => {
  const text = (id: string, body: string, extra: Record<string, unknown> = {}) => ({
    id,
    kind: 'text',
    text: body,
    runs: [],
    binding: null,
    ...extra,
  });

  it.each([
    [
      'a sample-size line that follows this table',
      [text('b', 'Sample size', { binding: { kind: 'sample_size', sourceObjectId: 't' } })],
    ],
    [
      'a sample-size line with no table named',
      [text('b', 'Sample size', { binding: { kind: 'sample_size', sourceObjectId: null } })],
    ],
    ['a text box that starts with Base:', [text('b', 'Base: all adults (900)')]],
    ['a text box that starts with Base (', [text('b', 'Base (weighted): 2,400')]],
  ])('sees %s', (_name, others) => {
    expect(pageHasBaseLineFor([{ id: 't', kind: 'table' }, ...others], 't')).toBe(true);
  });

  it.each([
    ['no other objects', []],
    [
      'a sample-size line that follows another table',
      [text('b', 'x', { binding: { kind: 'sample_size', sourceObjectId: 'other' } })],
    ],
    ['a hidden base line', [text('b', 'Base: 10', { hidden: true })]],
    ['a headline that mentions a base', [text('b', 'Base of loyal fans is growing')]],
    ['a live value', [text('b', 'Base: 10', { binding: { kind: 'cell' } })]],
  ])('does not count %s', (_name, others) => {
    expect(pageHasBaseLineFor([{ id: 't', kind: 'table' }, ...others], 't')).toBe(false);
  });
});

describe('footnoteWithoutBase', () => {
  it.each([
    [
      'Base: all respondents (1,204) · Weighted · Letters: 95% vs column',
      'Weighted · Letters: 95% vs column',
    ],
    ['Base: 312 weighted (unweighted 300); Kish effective n = 250 · Weighted', 'Weighted'],
    ['Letters: 90% vs column', 'Letters: 90% vs column'],
    ['Base: answered 40 of 55', ''],
    ['', ''],
  ])('%j -> %j', (input, expected) => {
    expect(footnoteWithoutBase(input)).toBe(expected);
  });
});
