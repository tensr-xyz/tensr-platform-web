import { unmatchedQuestionsNotice } from './unmatched-questions-notice';

describe('unmatchedQuestionsNotice', () => {
  it('says nothing when every question matched or the note is missing', () => {
    for (const value of [undefined, null, [], '', 'Region', {}, ['', '  ', null]]) {
      expect(unmatchedQuestionsNotice(value)).toBeNull();
    }
  });

  it('names one question in the singular', () => {
    expect(unmatchedQuestionsNotice(['Weekly spend'])).toEqual({
      title: '1 question not found in this version',
      detail: 'Weekly spend. Tables that use it are kept but cannot be rebuilt on this version.',
    });
  });

  it('lists two or three questions in plain words', () => {
    expect(unmatchedQuestionsNotice(['Region', 'Age band'])?.detail).toMatch(
      /^Region and Age band\./
    );
    const three = unmatchedQuestionsNotice(['Region', 'Age band', 'Income']);
    expect(three?.title).toBe('3 questions not found in this version');
    expect(three?.detail).toMatch(/^Region, Age band and Income\. Tables that use them/);
  });

  it('counts the rest when there are many, ignoring blanks and repeats', () => {
    const notice = unmatchedQuestionsNotice([
      'Brand A',
      ' Brand  A ',
      'Brand B',
      '',
      'Brand C',
      'Brand D',
      'Brand E',
    ]);
    expect(notice?.title).toBe('5 questions not found in this version');
    expect(notice?.detail).toMatch(/^Brand A, Brand B, Brand C and 2 more\./);
  });
});
