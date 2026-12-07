import { importNoteFrom } from './import-note';

describe('importNoteFrom', () => {
  it('reads a data note with its lists', () => {
    expect(
      importNoteFrom({
        kind: 'data',
        headline: 'Read 3 responses and 2 questions from your CSV file.',
        came_across: ['Category labels kept for 1 question'],
        not_included: [],
      })
    ).toEqual({
      kind: 'data',
      format: null,
      headline: 'Read 3 responses and 2 questions from your CSV file.',
      cameAcross: ['Category labels kept for 1 question'],
      notIncluded: [],
    });
  });

  it('keeps a structure note and drops blank or non-text lines', () => {
    const note = importNoteFrom({
      kind: 'structure',
      format: 'triple_s',
      headline: '  Read 12 questions from your Triple-S file.  ',
      came_across: ['', 4, 'Category labels kept for 12 questions'],
      not_included: ['Respondent answers: nothing to tabulate yet'],
    });
    expect(note?.kind).toBe('structure');
    expect(note?.format).toBe('triple_s');
    expect(note?.headline).toBe('Read 12 questions from your Triple-S file.');
    expect(note?.cameAcross).toEqual(['Category labels kept for 12 questions']);
    expect(note?.notIncluded).toHaveLength(1);
  });

  it('treats missing, empty or malformed values as no note', () => {
    for (const value of [null, undefined, 'text', 7, {}, { headline: '  ' }, { headline: 4 }]) {
      expect(importNoteFrom(value)).toBeNull();
    }
  });
});
