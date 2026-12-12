import JSZip from 'jszip';

import type { TableCheckReport } from '@/lib/dataset-data-ops';
import { correctedTablesXlsx } from './table-check-xlsx';

type CheckedTable = TableCheckReport['tables'][number];

function table(partial: Partial<CheckedTable> & Pick<CheckedTable, 'title'>): CheckedTable {
  const defaultCorrected = {
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'men', label: 'Men' },
    ],
    rows: [
      {
        label: 'North',
        cells: [
          { banner_id: 'total', percent: 24.9 },
          { banner_id: 'men', percent: 23.6 },
        ],
      },
      {
        label: 'South',
        cells: [
          { banner_id: 'total', percent: 40.1 },
          { banner_id: 'men', percent: 41.2 },
        ],
      },
    ],
  };
  return {
    title: partial.title,
    location: partial.location || partial.title,
    sheet_name: partial.sheet_name || partial.title,
    statistic: partial.statistic || 'column_proportion',
    weight: partial.weight || 'design_weight',
    weight_text: partial.weight_text || 'Design weight',
    summary: partial.summary || { matched: 0, differs: 2, cant_tell: 0, rounding: 0 },
    cells: partial.cells || [],
    ok: false,
    corrected: Object.prototype.hasOwnProperty.call(partial, 'corrected')
      ? partial.corrected
      : defaultCorrected,
  };
}

describe('correctedTablesXlsx', () => {
  it('builds an xlsx with a sheet per corrected table and engine percents', async () => {
    const blob = await correctedTablesXlsx([
      table({ title: 'Region by Gender', location: 'Weight off' }),
      table({
        title: 'Mystery',
        corrected: undefined,
        summary: { matched: 0, differs: 0, cant_tell: 4, rounding: 0 },
      }),
      table({ title: 'Satisfaction', location: 'Missing in base', weight_text: 'Design weight' }),
    ]);
    expect(blob).not.toBeNull();
    expect(blob!.type).toContain('spreadsheetml');
    const zip = await JSZip.loadAsync((await blob!.arrayBuffer?.()) ?? blob!);
    const workbook = await zip.file('xl/workbook.xml')?.async('string');
    expect(workbook).toContain('Weight off');
    expect(workbook).toContain('Missing in base');
    expect(workbook).not.toContain('Mystery');
    const sheet1 = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(sheet1).toContain('24.9%');
    expect(sheet1).toContain('Weighted by Design weight');
    expect(sheet1).toContain('North');
  });

  it('returns null when nothing is fixable', async () => {
    const blob = await correctedTablesXlsx([table({ title: 'No fix', corrected: undefined })]);
    expect(blob).toBeNull();
  });

  it('keeps three varied shapes (mean, count, percent) as readable cells', async () => {
    const mean = table({
      title: 'Means',
      statistic: 'column_mean',
      corrected: {
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [{ label: 'Age', cells: [{ banner_id: 'total', mean: 42.5 }] }],
      },
    });
    const counts = table({
      title: 'Counts',
      statistic: 'count',
      corrected: {
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [{ label: 'Base', cells: [{ banner_id: 'total', count: 800 }] }],
      },
    });
    const blob = await correctedTablesXlsx([mean, counts, table({ title: 'Shares' })]);
    const zip = await JSZip.loadAsync((await blob!.arrayBuffer?.()) ?? blob!);
    const texts = await Promise.all(
      [1, 2, 3].map(async index => zip.file(`xl/worksheets/sheet${index}.xml`)?.async('string'))
    );
    expect(texts.join('\n')).toMatch(/42\.5/);
    expect(texts.join('\n')).toMatch(/800/);
    expect(texts.join('\n')).toMatch(/24\.9%/);
  });
});
