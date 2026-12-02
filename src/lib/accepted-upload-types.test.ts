import {
  ACCEPTED_UPLOAD_ACCEPT,
  isAcceptedUploadExtension,
  uploadRejectionMessage,
} from './accepted-upload-types';

describe('accepted upload types', () => {
  it('allows SPSS sav/zsav, TSV and Stata dta alongside csv/xlsx', () => {
    expect(isAcceptedUploadExtension('wave.sav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.zsav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.tsv')).toBe(true);
    expect(isAcceptedUploadExtension('wave.dta')).toBe(true);
    expect(isAcceptedUploadExtension('wave.csv')).toBe(true);
    expect(isAcceptedUploadExtension('wave.xlsx')).toBe(true);
    expect(isAcceptedUploadExtension('wave.exe')).toBe(false);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.sav');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.zsav');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.tsv');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.dta');
    expect(isAcceptedUploadExtension('wave.sss')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.sss');
    expect(isAcceptedUploadExtension('wave.parquet')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.parquet');
    expect(isAcceptedUploadExtension('wave.json')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.json');
    expect(isAcceptedUploadExtension('survey.mdd')).toBe(true);
    expect(isAcceptedUploadExtension('study.QPack')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.mdd');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.qpack');
    expect(isAcceptedUploadExtension('wave.sav.ZIP')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.zip');
  });

  it('points table definitions and syntax to where they belong', () => {
    expect(uploadRejectionMessage('tabs.job')).toMatch(/WinCross.*Tables/);
    expect(uploadRejectionMessage('Axes.AXIS')).toMatch(/Quantum.*Tables/);
    expect(uploadRejectionMessage('recode.sps')).toMatch(/SPSS syntax.*data file/);
    expect(uploadRejectionMessage('labels.spss')).toMatch(/SPSS syntax/);
    for (const name of ['notes.docx', 'noextension']) {
      expect(uploadRejectionMessage(name)).toContain('Triple-S (.sss)');
    }
  });
});
