import { translateConfirmLabel, translateRowCaption } from './open-end-translate';

describe('open-end translate helpers', () => {
  it('confirm copy covers zero, one and many', () => {
    expect(translateConfirmLabel(0)).toBe('Save translations');
    expect(translateConfirmLabel(1)).toBe('Translate 1 answer');
    expect(translateConfirmLabel(4)).toBe('Translate 4 answers');
  });

  it('row caption names the detected language', () => {
    expect(
      translateRowCaption({
        row: 0,
        original: 'Le café',
        language: 'French',
        translation: 'The coffee',
      })
    ).toContain('French');
  });
});
