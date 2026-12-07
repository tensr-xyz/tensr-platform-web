import {
  ANSWERS_FILE_ACCEPT,
  isAnswersFileName,
  structureCanAttachAnswers,
} from './attach-answers';

describe('attach answers helpers', () => {
  it('knows answers file extensions and never treats a .sss as answers', () => {
    expect(isAnswersFileName('wave.asc')).toBe(true);
    expect(isAnswersFileName('WAVE.DAT')).toBe(true);
    expect(isAnswersFileName('rows.csv')).toBe(true);
    expect(isAnswersFileName('rows.tsv')).toBe(true);
    expect(isAnswersFileName('rows.txt')).toBe(true);
    expect(isAnswersFileName('wave.sss')).toBe(false);
    expect(isAnswersFileName('wave.sav')).toBe(false);
    expect(ANSWERS_FILE_ACCEPT).toContain('.asc');
  });

  it('only offers attach on Triple-S structure notes', () => {
    expect(structureCanAttachAnswers({ kind: 'structure', format: 'triple_s' })).toBe(true);
    expect(structureCanAttachAnswers({ kind: 'structure', format: 'Triple_S' })).toBe(true);
    expect(structureCanAttachAnswers({ kind: 'structure', format: 'forsta_mdd_subset' })).toBe(
      false
    );
    expect(structureCanAttachAnswers({ kind: 'structure', format: 'displayr_q_excel' })).toBe(
      false
    );
    expect(structureCanAttachAnswers({ kind: 'data', format: 'triple_s' })).toBe(false);
    expect(structureCanAttachAnswers({ kind: 'structure' })).toBe(false);
  });
});
