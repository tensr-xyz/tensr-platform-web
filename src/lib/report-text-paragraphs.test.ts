import {
  lineIndexAtCaret,
  normalizeTextParagraphs,
  patchParagraphAt,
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
});
