import { briefSummaryLine } from './study-brief';

describe('briefSummaryLine', () => {
  it('joins audience and study goal for the Overview one-liner', () => {
    expect(
      briefSummaryLine({
        audience: 'UK adults 18+, bill payers',
        question: 'Where awareness moved',
      })
    ).toBe('UK adults 18+, bill payers · Where awareness moved');
  });

  it('falls back to whichever field is set', () => {
    expect(briefSummaryLine({ audience: 'National sample' })).toBe('National sample');
    expect(briefSummaryLine({ question: 'Did loyalty hold?' })).toBe('Did loyalty hold?');
  });

  it('returns empty when both fields are blank', () => {
    expect(briefSummaryLine({})).toBe('');
    expect(briefSummaryLine({ audience: '  ', question: '' })).toBe('');
    expect(briefSummaryLine(null)).toBe('');
    expect(briefSummaryLine(undefined)).toBe('');
  });
});
