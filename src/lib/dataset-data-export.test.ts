import {
  exportDatasetFormat,
  exportStem,
  exportStemFromVersion,
  scriptFilesFrom,
} from '@/lib/dataset-data-export';
import { runDatasetJobDownload } from '@/lib/dataset-job';

jest.mock('@/lib/dataset-job', () => ({ runDatasetJobDownload: jest.fn() }));

describe('dataset data export helpers', () => {
  it('builds a download stem from the file name', () => {
    expect(exportStem('wave_final.sav')).toBe('wave_final');
    expect(exportStem('coded themes.xlsx')).toBe('coded-themes');
    expect(exportStem(undefined)).toBe('dataset');
  });

  it('collapses runs of separators so downloads are not triple-dashed', () => {
    expect(exportStem('coffee_tracker_demo - weighted - 23 Nov 13:05:21')).toBe(
      'coffee_tracker_demo-weighted-23-Nov-13-05-21'
    );
    expect(exportStem('wave · coded · themes.csv')).toBe('wave-coded-themes');
  });

  it('uses the working-version label the user sees, not the parent file name', () => {
    expect(
      exportStemFromVersion({
        parent_dataset_id: 'parent-1',
        original_filename: 'coffee_tracker_demo-weighted-25-Nov-18-25-26',
        lineage_label: 'Edited labels',
      })
    ).toBe('Edited-labels');
  });

  it('falls back to the upload name for a root file', () => {
    expect(
      exportStemFromVersion({
        original_filename: 'wave_final.sav',
        lineage_label: 'Raw upload',
      })
    ).toBe('wave_final');
  });
});

describe('exportDatasetFormat', () => {
  beforeEach(() => jest.mocked(runDatasetJobDownload).mockReset());

  it.each([
    ['xlsx', undefined, 'wave.xlsx', { format: 'xlsx' }],
    ['dta', undefined, 'wave.dta', { format: 'dta' }],
    ['csv', { headers: 'names' as const }, 'wave.csv', { format: 'csv', headers: 'names' }],
    ['csv', undefined, 'wave.csv', { format: 'csv', headers: 'labels' }],
    [
      'xlsx',
      { values: 'labels' as const },
      'wave-labels.xlsx',
      { format: 'xlsx', values: 'labels' },
    ],
    ['xlsx', { values: 'codes' as const }, 'wave.xlsx', { format: 'xlsx' }],
    ['csv', { values: 'labels' as const }, 'wave.csv', { format: 'csv', headers: 'labels' }],
  ])('starts one export job for %s', async (format, opts, filename, body) => {
    await exportDatasetFormat('d1', 'wave', format as 'xlsx' | 'dta' | 'csv', opts);
    expect(runDatasetJobDownload).toHaveBeenCalledWith(
      'd1',
      '/datasets/d1/export',
      body,
      filename,
      { onProgress: undefined }
    );
  });

  it('refuses to export before a file is open', async () => {
    await expect(exportDatasetFormat('', 'wave', 'xlsx')).rejects.toThrow('Open a file first.');
  });
});

describe('scriptFilesFrom', () => {
  it.each([
    [
      'all three languages',
      { r_script: 'library(haven)', python_script: 'import pandas', spss_syntax: 'GET FILE.' },
      ['wave.R', 'wave.py', 'wave-steps.sps'],
    ],
    [
      'only R when the others came back empty',
      { r_script: 'x <- 1', python_script: '  ', spss_syntax: '' },
      ['wave.R'],
    ],
    ['nothing when no script was written', {}, []],
    ['SPSS syntax alone', { spss_syntax: 'WEIGHT BY w.' }, ['wave-steps.sps']],
  ])('names the files for %s', (_label, scripts, names) => {
    expect(Object.keys(scriptFilesFrom('wave', scripts))).toEqual(names);
  });
});
