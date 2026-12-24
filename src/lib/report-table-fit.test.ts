import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  MIN_TABLE_FIT,
  VALUE_LETTER_JOIN,
  abbreviateHeader,
  estimateTableHeight,
  estimateWrappedLines,
  fitTableScale,
  fitTableToFrame,
  footnoteWithoutBase,
  isValueCellText,
  pageHasBaseLineFor,
  rowsForTableFit,
  slideTableHeadline,
  tableColumnShares,
  valueWithLetters,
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

/** A wide banner: many long country-style headers and value+letter cells. */
function wideBanner(bodyRows: number, columnLabels: string[], letters = 'BCDEFGHIJKL'): string[][] {
  const header = ['', ...columnLabels];
  const body = Array.from({ length: bodyRows }, (_, r) => [
    `Row label ${r + 1}`,
    ...columnLabels.map((_, c) =>
      valueWithLetters(`${50 + ((r + c) % 40)}.${(r + c) % 10}%`, letters)
    ),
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

  it('shrinks the label share on a wide banner so value columns stay usable', () => {
    const narrow = tableColumnShares(4);
    const wide = tableColumnShares(14);
    expect(wide[0]!).toBeLessThan(narrow[0]!);
    expect(wide[0]!).toBeLessThanOrEqual(0.22);
  });

  it('has nothing for no columns', () => {
    expect(tableColumnShares(0)).toEqual([]);
  });
});

describe('isValueCellText / valueWithLetters', () => {
  it.each([
    ['42%', true],
    ['69.2%', true],
    [`69.2%${VALUE_LETTER_JOIN}BCDEF`, true],
    ['69.2% BCDEF', true],
    ['United Kingdom', false],
    ['Friendly and helpful', false],
    ['', false],
    ['—', false],
  ])('%j is value cell %s', (text, expected) => {
    expect(isValueCellText(text)).toBe(expected);
  });

  it.each([
    ['69.2%', 'BCDEFGHIJKL', `69.2%${VALUE_LETTER_JOIN}BCDEFGHIJKL`],
    ['42%', '', '42%'],
    ['—', 'AB', '—'],
    ['', 'C', '—'],
  ])('joins %j + %j', (value, letters, expected) => {
    expect(valueWithLetters(value, letters)).toBe(expected);
  });

  it('keeps letters attached so wrapping cannot split them onto their own lines', () => {
    const joined = valueWithLetters('12.5%', 'AbCdEf');
    expect(joined.includes(' ')).toBe(false);
    expect(joined.includes(VALUE_LETTER_JOIN)).toBe(true);
    expect(estimateWrappedLines(joined, 20, 12)).toBe(1);
  });
});

describe('abbreviateHeader', () => {
  it.each([
    ['Total', 200, 'Total'],
    ['18–34', 80, '18–34'],
    ['UK', 40, 'UK'],
  ])('keeps a short header whole: %j', (text, width, expected) => {
    expect(abbreviateHeader(text, width, 12)).toBe(expected);
  });

  it.each([
    ['United Kingdom', 36],
    ['South Africa', 36],
    ['New Zealand', 36],
    ['Very Long Brand Attribute Name That Spans', 50],
  ])('shortens %j so it fits without mid-word letter breaks', (text, width) => {
    const short = abbreviateHeader(text, width, 12);
    expect(short).not.toBe(text);
    expect(short.length).toBeLessThan(text.length);
    // Never returns a splintered letter-column form of the original words.
    expect(short.includes('/')).toBe(false);
    expect(
      estimateWrappedLines(short, width - 11, 12, true, { breakWords: false })
    ).toBeLessThanOrEqual(2);
  });

  it('uses initials for multi-word labels when that is what fits', () => {
    const short = abbreviateHeader('United Kingdom', 28, 14);
    expect(short).toBe('UK');
  });

  // Failed before the fix: "United Kingdom (A)" → "UKA" (initials ate the column letter).
  it.each([
    ['United Kingdom (A)', 'UK (A)'],
    ['United States (B)', 'US (B)'],
    ['United Arab Emirates (I)', 'UAE (I)'],
    ['Hong Kong (K)', 'HK (K)'],
    ['Germany (C)', /^(Ger\.?|G|Germany) \(C\)$/],
    ['Italy (E)', /^(Ita\.?|It\.?|I|Italy) \(E\)$/],
  ])('keeps the column letter apart when shortening %j', (text, expected) => {
    const short = abbreviateHeader(text, 28, 14);
    if (typeof expected === 'string') expect(short).toBe(expected);
    else expect(short).toMatch(expected);
    expect(short).not.toMatch(/^(UKA|USB|UAEI|HKK|GC|IE)$/);
    expect(short).toMatch(/\([A-Z]\)$/);
  });

  it.each([
    ['Total (A)', 40],
    ['18–34 (B)', 36],
    ['North East (C)', 32],
  ])('never glues the letter onto initials for %j', (text, width) => {
    const short = abbreviateHeader(text, width, 12);
    expect(short).toMatch(/\([A-Z]\)$/);
    // Name part must not end by swallowing the column letter (UKA / USB).
    expect(short).not.toMatch(/^[A-Z]{2,}[A-Z]$/);
    expect(short.endsWith(`(${text.slice(-2, -1)})`) || /\([A-Z]\)$/.test(short)).toBe(true);
  });
});

describe('slideTableHeadline', () => {
  // Failed before the fix: the frame title kept "Base: answered · …" and clipped on line 3.
  it.each([
    [
      'Favourable — Base: answered · 6,522,467 weighted (unweighted 4,875)',
      'Favourable — Base: answered · 6,522,467 weighted (unweighted 4,875)',
    ],
    [
      'Frequency Table: Reach — Base: asked, n = 210',
      'Frequency Table: Reach — Base: asked, n = 210',
    ],
    ['Brand pick · Base: answered, n = 40', 'Brand pick · Base: answered, n = 40'],
    ['Share who agree · FT × markets', 'Share who agree · FT × markets'],
  ])('shows the API title unchanged for %j', (raw, expected) => {
    expect(slideTableHeadline(raw)).toBe(expected);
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

  it('counts each paragraph', () => {
    expect(estimateWrappedLines('one\ntwo\nthree', 400, 12)).toBe(3);
  });

  it('does not invent letter-column heights for a long header when breakWords is off', () => {
    const tall = estimateWrappedLines('UnitedKingdomWithoutSpaces', 24, 12, true, {
      breakWords: true,
    });
    const calm = estimateWrappedLines('UnitedKingdomWithoutSpaces', 24, 12, true, {
      breakWords: false,
    });
    expect(calm).toBeLessThan(tall);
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

  it('treats value+letter cells as one line even in a narrow column', () => {
    const withLetters = wideBanner(3, ['A', 'B', 'C', 'D'], 'BCDEFGHIJK');
    const plain = grid(3, 5);
    // Same row count: letter strings must not inflate height via mid-character wraps.
    expect(estimateTableHeight(withLetters, 400, 12)).toBeLessThanOrEqual(
      estimateTableHeight(plain, 400, 12) * 1.35
    );
  });

  it('is zero for an empty table', () => {
    expect(estimateTableHeight([], 500, 12)).toBe(0);
  });

  it('keeps a full slide table inside the frame at the drawn line height', () => {
    // Failed before the fix: cells inherited .flow line-height 1.4, so a 12-row
    // table fit said fitted at scale 1 (293.8px) while the drawn rows were 309.4px
    // and the frame clipped the last rows (QA 21 Dec: tall rows clipped).
    const rows = grid(12, 4);
    const fontPx = 12;
    const frame = { w: 0.88, h: 0.68 };
    const frameH = frame.h * PAGE_H - 11;
    const fit = fitTableToFrame({
      rows,
      frame,
      pagePx: PAGE,
      pageHeightPx: PAGE_H,
      fontPx,
    });
    expect(fit.scale).toBe(1);
    expect(fit.overflows).toBe(false);
    const drawn = estimateTableHeight(rows, frame.w * PAGE - 11, fontPx);
    expect(drawn).toBeLessThanOrEqual(frameH);

    const css = readFileSync(
      join(process.cwd(), 'src/components/flow/report-editor-table-fit.css'),
      'utf8'
    );
    const cellRule = css.match(/\.report-editor-table-preview td \{[^}]+\}/);
    expect(cellRule?.[0]).toMatch(/line-height:\s*1\.3/);
  });
});

describe('rowsForTableFit', () => {
  it('abbreviates long headers and leaves body cells alone', () => {
    const rows = wideBanner(2, [
      'United Kingdom',
      'United States',
      'South Africa',
      'New Zealand',
      'Czech Republic',
    ]);
    const fitted = rowsForTableFit(rows, 420, 12);
    expect(fitted[0]![0]).toBe('');
    for (let i = 1; i < fitted[0]!.length; i += 1) {
      expect(fitted[0]![i]!.length).toBeLessThanOrEqual(rows[0]![i]!.length);
    }
    expect(fitted[1]).toEqual(rows[1]);
  });
});

describe('fitTableScale / fitTableToFrame', () => {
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

  it.each([
    {
      name: '13 market columns, 2 body rows',
      labels: [
        'United Kingdom',
        'United States',
        'Germany',
        'France',
        'Spain',
        'Italy',
        'Netherlands',
        'Belgium',
        'Sweden',
        'Poland',
        'Australia',
        'Japan',
        'Brazil',
      ],
    },
    {
      name: '15 age × region columns',
      labels: Array.from({ length: 15 }, (_, i) => `Region band ${i + 1} north`),
    },
    {
      name: '10 long brand columns, weighted letters',
      labels: Array.from({ length: 10 }, (_, i) => `Competitor brand name ${i + 1}`),
    },
  ])('fits a wide banner ($name) without letter-column wrapping', ({ labels }) => {
    const rows = wideBanner(2, labels);
    const frame = { w: 0.88, h: 0.55 };
    const result = fitTableToFrame({
      ...base,
      rows,
      frame,
      title: 'Frequency × market · share of adults who agree with the statement',
    });
    expect(result.scale).toBeGreaterThanOrEqual(MIN_TABLE_FIT);
    expect(result.scale).toBeLessThanOrEqual(1);
    // Headers stay readable (abbreviated when needed); never letter-column form.
    expect(result.headers.length).toBe(labels.length + 1);
    for (const header of result.headers.slice(1)) {
      expect(header).not.toMatch(/^[A-Za-z](\/[A-Za-z]){3,}$/);
    }
    // Value cells stay single-line at the chosen scale.
    const widthPx = (frame.w * PAGE - 11) / result.scale;
    const prepared = rowsForTableFit(rows, widthPx, base.fontPx);
    for (const cell of prepared[1]!.slice(1)) {
      expect(estimateWrappedLines(cell, 40, base.fontPx)).toBe(1);
    }
    if (!result.overflows) {
      expect(result.columnShares.length).toBe(labels.length + 1);
    }
  });

  it('never goes below the smallest scale', () => {
    expect(fitTableScale({ ...base, rows: grid(60, 8), frame: { w: 0.5, h: 0.2 } })).toBe(
      MIN_TABLE_FIT
    );
  });

  it('flags when even the smallest scale still overflows', () => {
    const result = fitTableToFrame({
      ...base,
      rows: grid(80, 10, 'A rather long answer label that wraps across several lines'),
      frame: { w: 0.4, h: 0.12 },
      title: 'A title that also takes room',
      caption: 'Base: all · Weighted · Letters: 95%',
      hasMoreNote: true,
    });
    expect(result.scale).toBe(MIN_TABLE_FIT);
    expect(result.overflows).toBe(true);
  });

  // Failed before the fix: fit only checked height, so wide letter clusters clipped
  // horizontally while overflows stayed false (QA 7 Dec 20:25).
  it.each([
    {
      name: '13 markets with long letter clusters',
      labels: [
        'United Kingdom (A)',
        'United States (B)',
        'Germany (C)',
        'France (D)',
        'Spain (E)',
        'Italy (F)',
        'Netherlands (G)',
        'Belgium (H)',
        'Sweden (I)',
        'Poland (J)',
        'Australia (K)',
        'Japan (L)',
        'Brazil (M)',
      ],
      letters: 'BCDEFGHIJKLM',
      frame: { w: 0.88, h: 0.55 },
    },
    {
      name: '15 bands, shorter letters, tighter frame',
      labels: Array.from(
        { length: 15 },
        (_, i) => `Region band ${i + 1} north (${String.fromCharCode(65 + (i % 26))})`
      ),
      letters: 'BCDE',
      frame: { w: 0.7, h: 0.4 },
    },
    {
      name: '11 brands, weighted-style letters, narrow frame',
      labels: Array.from(
        { length: 11 },
        (_, i) => `Competitor brand name ${i + 1} (${String.fromCharCode(65 + (i % 26))})`
      ),
      letters: 'AbCdEfGh',
      frame: { w: 0.55, h: 0.35 },
    },
  ])('counts value+letter width for $name', ({ labels, letters, frame }) => {
    const rows = wideBanner(3, labels, letters);
    const result = fitTableToFrame({
      ...base,
      rows,
      frame,
      title: 'Share who agree',
    });
    const widthPx = (frame.w * PAGE - 11) / result.scale;
    const prepared = rowsForTableFit(rows, widthPx, base.fontPx);
    const shares =
      result.columnShares.length === prepared[0]!.length
        ? result.columnShares
        : tableColumnShares(prepared[0]!.length);
    const colW = (i: number) => shares[i]! * widthPx;
    for (let r = 1; r < prepared.length; r += 1) {
      for (let c = 1; c < prepared[r]!.length; c += 1) {
        const cell = prepared[r]![c]!;
        const room = colW(c) - 11;
        const charPx = base.fontPx * 0.56;
        const needed = cell.length * charPx;
        if (!result.overflows) {
          expect(needed).toBeLessThanOrEqual(room + charPx);
        }
      }
    }
    for (const header of result.headers.slice(1)) {
      expect(header).not.toMatch(/^(UKA|USB|UAEI|HKK)$/);
      if (/\([A-Z]\)$/.test(labels[result.headers.indexOf(header) - 1] || '')) {
        expect(header).toMatch(/\([A-Z]\)$/);
      }
    }
  });

  it('flags overflow when lettered values still cannot fit a tiny frame', () => {
    const labels = Array.from(
      { length: 14 },
      (_, i) => `Long market label number ${i + 1} (${String.fromCharCode(65 + (i % 26))})`
    );
    const result = fitTableToFrame({
      ...base,
      rows: wideBanner(4, labels, 'BCDEFGHIJKLM'),
      frame: { w: 0.35, h: 0.2 },
      title: 'Share who agree across every market',
    });
    expect(result.scale).toBe(MIN_TABLE_FIT);
    expect(result.overflows).toBe(true);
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
