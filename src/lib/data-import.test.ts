import {
  OTHER_PLACES,
  driveProviderFor,
  enteredTableProblem,
  linkProblem,
  pasteProblem,
  pastedShape,
  pastedSummary,
} from './data-import';
import { sourceFileNote, type SourceFile } from '@/components/flow/sources-screen';
import { ACCEPTED_UPLOAD_SHORT_LABEL } from './accepted-upload-types';

describe('driveProviderFor', () => {
  it.each([
    ['https://drive.google.com/file/d/abc/view', 'Google Drive'],
    ['https://docs.google.com/spreadsheets/d/abc/edit', 'Google Drive'],
    ['https://1drv.ms/x/s!abc', 'OneDrive'],
    ['https://acme-my.sharepoint.com/:x:/g/file.xlsx', 'OneDrive'],
    ['https://www.dropbox.com/s/abc/file.csv?dl=0', 'Dropbox'],
    ['https://app.box.com/shared/static/abc.csv', 'Box'],
    ['dropbox.com/s/abc/file.csv', 'Dropbox'],
    ['https://data.example.org/file.csv', ''],
    ['', ''],
    ['not a link', ''],
  ])('%s -> %s', (link, expected) => {
    expect(driveProviderFor(link)).toBe(expected);
  });
});

describe('linkProblem', () => {
  it.each([
    ['', 'Paste a link'],
    ['   ', 'Paste a link'],
    ['https://x.example/a b.csv', 'no spaces'],
    ['ftp://x.example/a.csv', 'Only web links'],
    ['hello', 'web address'],
  ])('%j is refused', (link, fragment) => {
    expect(linkProblem(link)).toContain(fragment);
  });

  it.each([
    'https://data.example.org/a.csv',
    'http://data.example.org/a.csv',
    'drive.google.com/file/d/abc/view',
  ])('%s is accepted', link => {
    expect(linkProblem(link)).toBe('');
  });
});

describe('pasted data', () => {
  it('reads the header as the column names and counts the rows', () => {
    expect(pastedShape('a,b,c\n1,2,3\n4,5,6')).toEqual({ rows: 2, columns: 3, delimiter: 'comma' });
  });

  it.each([
    ['name\tscore\r\nA\t1\r\nB\t2\r\n', 'tab', 2, 2],
    ['name;score;n\n\nA;1;5\n\n', 'semicolon', 1, 3],
    ['x|y\n1|2\n2|3\n3|4', 'pipe', 3, 2],
    ['only\n1\n2', 'comma', 2, 1],
  ])('%j', (text, delimiter, rows, columns) => {
    expect(pastedShape(text)).toEqual({ rows, columns, delimiter });
  });

  it('says what is missing before anything is sent', () => {
    expect(pasteProblem('')).toContain('Paste or type');
    expect(pasteProblem('  \n \n')).toContain('Paste or type');
    expect(pasteProblem('a,b')).toContain('at least one row');
    expect(pasteProblem('a,b\n1,2')).toBe('');
  });

  it('summarises in words, singular and plural', () => {
    expect(pastedSummary('a,b\n1,2')).toBe('1 row · 2 columns');
    expect(pastedSummary('a\n1\n2\n3')).toBe('3 rows · 1 column');
    expect(pastedSummary('a,b')).toBe('');
  });
});

describe('other places', () => {
  it('lists drive, url, database, paste and paste-or-enter-a-table; only database is held back', () => {
    expect(OTHER_PLACES.map(place => place.id)).toEqual([
      'drive',
      'url',
      'database',
      'paste',
      'entered_table',
    ]);
    expect(OTHER_PLACES.filter(place => !place.available).map(place => place.id)).toEqual([
      'database',
    ]);
    expect(OTHER_PLACES.find(place => place.id === 'entered_table')?.label).toMatch(/table/i);
  });

  it('says Excel tables can come in as tables on the drop zone line', () => {
    expect(ACCEPTED_UPLOAD_SHORT_LABEL).toContain('Excel tables can come in as tables');
  });
});

describe('entered table paste', () => {
  it.each([
    ['', false, 'Paste a finished table'],
    ['Brand\tTotal', false, 'at least one row'],
    ['Brand\nAlpha', false, 'row labels'],
    ['Brand\tTotal\nAlpha\t40', false, ''],
    ['anything', true, ''],
  ])('text %j file=%s', (text, hasFile, fragment) => {
    const problem = enteredTableProblem(text, hasFile);
    if (!fragment) expect(problem).toBe('');
    else expect(problem).toContain(fragment);
  });
});

describe('sourceFileNote for imported files', () => {
  it('names the cloud drive for a linked file', () => {
    const file: SourceFile = { id: '1', linked_source: { label: 'Dropbox link' } };
    expect(sourceFileNote(file)).toBe('Dropbox link');
  });

  it('shows the label a pasted file was saved with', () => {
    const file: SourceFile = {
      id: '2',
      producing_operation: 'upload',
      lineage_label: 'Pasted data',
    };
    expect(sourceFileNote(file)).toBe('Pasted data');
  });

  it('shows Entered table for a finished-table import', () => {
    const file: SourceFile = {
      id: '2b',
      producing_operation: 'entered_table',
      lineage_label: 'Entered table',
    };
    expect(sourceFileNote(file)).toBe('Entered table');
  });

  it('keeps Raw upload for an ordinary file', () => {
    expect(sourceFileNote({ id: '3', producing_operation: 'upload' })).toBe('Raw upload');
  });
});
