import {
  lineIndexAtCaret,
  lineIndexesInRange,
  normalizeTextParagraphs,
  patchParagraphAt,
  patchParagraphsInRange,
  textParagraphsFromObject,
} from '@/lib/report-text-paragraphs';

describe('report text paragraphs (TEN-143 C10)', () => {
  it.each([
    {
      text: '• Level one\nLevel two\nLevel three',
      style: { listStyle: 'bullet' as const, listIndent: 0 },
      expected: ['Level one', 'Level two', 'Level three'],
    },
    {
      text: '1. Lead\n2. Follow',
      style: { listStyle: 'number' as const, listIndent: 0 },
      expected: ['Lead', 'Follow'],
    },
    {
      text: 'Plain\nlines\nonly',
      style: { listStyle: 'none' as const, listIndent: 0 },
      expected: ['Plain', 'lines', 'only'],
    },
  ])('strips literal markers and keeps lines: $expected', ({ text, style, expected }) => {
    const paras = textParagraphsFromObject({ text, textStyle: style as never });
    expect(paras.map(p => p.text)).toEqual(expected);
  });

  it('patches indent on one line only', () => {
    const base = normalizeTextParagraphs(
      [
        { text: 'A', list_style: 'bullet', list_indent: 0 },
        { text: 'B', list_style: 'bullet', list_indent: 0 },
        { text: 'C', list_style: 'bullet', list_indent: 0 },
      ],
      { boxStyle: { listStyle: 'bullet', listIndent: 0 } }
    );
    const next = patchParagraphAt(base, 1, { listIndent: 2 });
    expect(next.map(p => p.listIndent)).toEqual([0, 2, 0]);
  });

  it.each([
    { text: 'a\nb\nc', caret: 0, line: 0 },
    { text: 'a\nb\nc', caret: 2, line: 1 },
    { text: 'a\nb\nc', caret: 4, line: 2 },
  ])('lineIndexAtCaret($caret) → $line', ({ text, caret, line }) => {
    expect(lineIndexAtCaret(text, caret)).toBe(line);
  });

  // Failed before the fix: Cmd-A used only selection.start → line 0 (QA 10 Dec).
  it.each([
    { text: 'Level one\nLevel two\nLevel three', start: 0, end: 34, expected: [0, 1, 2] },
    { text: 'Alpha\nBeta\nGamma\nDelta', start: 0, end: 4, expected: [0] },
    { text: 'Alpha\nBeta\nGamma\nDelta', start: 6, end: 16, expected: [1, 2] },
    { text: 'Only', start: 2, end: 2, expected: [0] },
    { text: 'a\nb\nc', start: 4, end: 4, expected: [2] },
  ])(
    'lineIndexesInRange covers selected paragraphs: $expected',
    ({ text, start, end, expected }) => {
      expect(lineIndexesInRange(text, start, end)).toEqual(expected);
    }
  );

  it.each([
    {
      name: 'bullets on every selected line',
      indexes: [0, 1, 2],
      patch: { listStyle: 'bullet' as const },
      seedStyles: ['none', 'none', 'none'] as const,
      seedIndents: [0, 0, 0],
      expectStyle: ['bullet', 'bullet', 'bullet'],
      expectIndent: [0, 0, 0],
    },
    {
      name: 'numbering on a middle span only',
      indexes: [1, 2],
      patch: { listStyle: 'number' as const },
      seedStyles: ['none', 'none', 'none'] as const,
      seedIndents: [0, 0, 0],
      expectStyle: ['none', 'number', 'number'],
      expectIndent: [0, 0, 0],
    },
    {
      name: 'indent delta per selected line',
      indexes: [1, 2],
      patch: { listIndentDelta: 1 },
      seedStyles: ['bullet', 'bullet', 'bullet'] as const,
      seedIndents: [0, 1, 0],
      expectStyle: ['bullet', 'bullet', 'bullet'],
      expectIndent: [0, 2, 1],
    },
  ])(
    'patchParagraphsInRange: $name',
    ({ indexes, patch, seedStyles, seedIndents, expectStyle, expectIndent }) => {
      const seeded = normalizeTextParagraphs(
        seedStyles.map((listStyle, i) => ({
          text: ['A', 'B', 'C'][i],
          list_style: listStyle,
          list_indent: seedIndents[i],
        })),
        { boxStyle: { listStyle: 'none', listIndent: 0 } }
      );
      const next = patchParagraphsInRange(seeded, indexes, patch);
      expect(next.map(p => p.listStyle)).toEqual(expectStyle);
      expect(next.map(p => p.listIndent)).toEqual(expectIndent);
    }
  );
});
