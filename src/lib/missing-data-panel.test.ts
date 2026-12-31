import {
  missingDataCanSaveFilter,
  missingDataEyebrow,
  missingDataFooterNote,
  missingDataSaveLabel,
  missingDataTitle,
} from './missing-data-panel';

describe('missing-data-panel (TEN-161 C7)', () => {
  it('matches Paper TEN-161 Missing data copy', () => {
    expect(missingDataEyebrow()).toBe('Responses → Missing data');
    expect(missingDataTitle()).toBe('Missing data');
    expect(missingDataSaveLabel()).toBe('Save complete-cases filter');
    expect(missingDataFooterNote()).toMatch(/new version/i);
  });

  it('only enables save when some respondents are incomplete', () => {
    expect(
      missingDataCanSaveFilter({ n_rows: 800, n_complete: 500, mcar_line: 'x', complete_line: 'y' })
    ).toBe(true);
    expect(
      missingDataCanSaveFilter({ n_rows: 100, n_complete: 100, mcar_line: 'x', complete_line: 'y' })
    ).toBe(false);
    expect(missingDataCanSaveFilter(null)).toBe(false);
  });

  it('enables save from the incomplete count when complete is missing', () => {
    expect(
      missingDataCanSaveFilter({
        n_rows: 800,
        n_complete: Number.NaN,
        n_incomplete: 40,
        mcar_line: 'x',
        complete_line: 'y',
      })
    ).toBe(true);
  });
});
