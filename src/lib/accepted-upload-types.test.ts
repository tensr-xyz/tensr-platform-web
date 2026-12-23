import {
  ACCEPTED_UPLOAD_ACCEPT,
  ACCEPTED_UPLOAD_SHORT_LABEL,
  CHAT_ATTACHMENT_ACCEPT,
  IMPORT_UPLOAD_SHORT_LABEL,
  isAcceptedChatAttachment,
  isAcceptedUploadExtension,
  isSetupFileName,
  refusedAttachmentNote,
  uploadRejectionMessage,
} from './accepted-upload-types';

describe('accepted upload types', () => {
  it('allows SPSS sav/zsav, TSV, Excel binary and Stata dta alongside csv/xlsx', () => {
    expect(isAcceptedUploadExtension('wave.sav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.zsav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.tsv')).toBe(true);
    expect(isAcceptedUploadExtension('wave.dta')).toBe(true);
    expect(isAcceptedUploadExtension('wave.csv')).toBe(true);
    expect(isAcceptedUploadExtension('wave.xlsx')).toBe(true);
    expect(isAcceptedUploadExtension('wave.xlsb')).toBe(true);
    expect(isAcceptedUploadExtension('wave.exe')).toBe(false);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.sav');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.zsav');
    expect(ACCEPTED_UPLOAD_SHORT_LABEL).toContain('.zsav');
    expect(ACCEPTED_UPLOAD_SHORT_LABEL).toContain('.dta');
    expect(IMPORT_UPLOAD_SHORT_LABEL).toContain('.zsav');
    expect(IMPORT_UPLOAD_SHORT_LABEL).toContain('.dta');
    expect(IMPORT_UPLOAD_SHORT_LABEL).not.toContain('.por');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.tsv');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.dta');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.xlsb');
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

  it('takes delimited text under any common name and says so in the help text', () => {
    for (const name of ['wave.tab', 'export.TXT', 'legacy.dat', 'my.data.tsv']) {
      expect(isAcceptedUploadExtension(name)).toBe(true);
      expect(isAcceptedChatAttachment(name)).toBe(true);
    }
    for (const ext of ['.tab', '.txt', '.dat']) expect(ACCEPTED_UPLOAD_ACCEPT).toContain(ext);
    expect(uploadRejectionMessage('notes.rtf')).toContain('.tab, .txt, .dat');
  });

  it('points table definitions and syntax to where they belong', () => {
    expect(uploadRejectionMessage('tabs.job')).toMatch(/WinCross.*data file first/);
    expect(uploadRejectionMessage('Axes.AXIS')).toMatch(/Quantum.*data file first/);
    expect(uploadRejectionMessage('recode.sps')).toMatch(/SPSS syntax.*data file first/);
    expect(uploadRejectionMessage('labels.spss')).toMatch(/SPSS syntax/);
    for (const name of ['notes.docx', 'noextension']) {
      expect(uploadRejectionMessage(name)).toContain('Triple-S (.sss)');
    }
  });

  it('lets chat take a deck or a Word report of tables, but never uploads one as a dataset', () => {
    for (const name of [
      'client.pptx',
      'slides.pdf',
      'Report FINAL.docx',
      'tables.xlsx',
      'wave.sav',
    ]) {
      expect(isAcceptedChatAttachment(name)).toBe(true);
    }
    for (const name of ['client.pptx', 'slides.pdf', 'report.docx']) {
      expect(isAcceptedUploadExtension(name)).toBe(false);
    }
    for (const name of ['run.exe', 'noextension']) {
      expect(isAcceptedChatAttachment(name)).toBe(false);
    }
    expect(CHAT_ATTACHMENT_ACCEPT).toContain('.pptx');
    expect(CHAT_ATTACHMENT_ACCEPT).toContain('.pdf');
    expect(CHAT_ATTACHMENT_ACCEPT).toContain('.docx');
    expect(CHAT_ATTACHMENT_ACCEPT).toContain('.sav');
    expect(ACCEPTED_UPLOAD_ACCEPT).not.toContain('.pptx');
  });

  it('tells the agent which files the composer turned away', () => {
    expect(refusedAttachmentNote([])).toBe('');
    expect(refusedAttachmentNote(['  '])).toBe('');
    expect(refusedAttachmentNote(['slides.pdf must be CSV'])).toBe(
      'Not attached (the app refused this file): slides.pdf must be CSV'
    );
    expect(refusedAttachmentNote(['a.pdf must be X', 'b.exe is larger than 8 MB'])).toContain(
      'these files'
    );
  });

  it('knows a setup file from another tool by its extension, and never uploads one as a dataset', () => {
    for (const name of [
      'tabs.job',
      'TABS.JOB',
      'axes.axis',
      'axes.qax',
      'run.sps',
      'run.SP',
      'x.spss',
    ]) {
      expect(isSetupFileName(name)).toBe(true);
      expect(isAcceptedUploadExtension(name)).toBe(false);
    }
    for (const name of ['wave.sav', 'plan.xlsx', 'noextension', 'job']) {
      expect(isSetupFileName(name)).toBe(name === 'job');
    }
  });
});
