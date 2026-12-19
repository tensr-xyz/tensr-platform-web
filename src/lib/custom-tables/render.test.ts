import { displayBannerTable } from './render';

const BOOK = {
  banner_columns: [
    { id: 'total', label: 'Total', letter_slot: undefined, span: 'total' },
    { id: 'age_band=18-34', label: 'age_band=18-34', letter_slot: 'A', span: '18-34' },
    { id: 'age_band=35-54', label: 'age_band=35-54', letter_slot: 'B', span: '35-54' },
  ],
  rows: [
    {
      id: 'gender:Male',
      label: 'Male',
      kind: 'value',
      cells: [
        {
          banner_id: 'total',
          stub_row_id: 'gender:Male',
          percent: 50,
          row_percent: 100,
          unweighted_n: 2,
          weighted_n: 2,
          kish_ess: 2,
          low_base_suppressed: false,
        },
        {
          banner_id: 'age_band=18-34',
          stub_row_id: 'gender:Male',
          percent: 66.7,
          row_percent: 50,
          unweighted_n: 1,
          weighted_n: 1,
          kish_ess: 1,
          low_base_suppressed: false,
        },
        {
          banner_id: 'age_band=35-54',
          stub_row_id: 'gender:Male',
          percent: 33.3,
          row_percent: 50,
          unweighted_n: 1,
          weighted_n: 1,
          kish_ess: 1,
          low_base_suppressed: true,
        },
      ],
    },
  ],
  letters: [
    {
      stub_row_id: 'gender:Male',
      banner_id: 'age_band=18-34',
      letter: 'b',
      letter_display: 'b',
    },
  ],
};

describe('banner table renderer model', () => {
  it('places letters, column %, row %, and bases on the cell', () => {
    const table = displayBannerTable(BOOK);
    const cell = table.rows[0].cells[1];
    expect(cell.columnPercent).toBe('66.7%');
    expect(cell.rowPercent).toBe('50.0%');
    expect(cell.letters).toBe('b');
    expect(cell.bases).toMatch(/n=1/);
    expect(cell.bases).toMatch(/ESS/);
    expect(cell.stubRowId).toBe('gender:Male');
    expect(cell.bannerId).toBe('age_band=18-34');
    expect(table.rows[0].id).toBe('gender:Male');
  });

  it('keeps the percent and adds a caution mark when the base is low', () => {
    const table = displayBannerTable({
      ...BOOK,
      rows: [
        {
          ...BOOK.rows[0],
          cells: BOOK.rows[0].cells.map((cell, index) =>
            index === 2 ? { ...cell, low_base: true, low_base_suppressed: false } : cell
          ),
        },
      ],
    });
    expect(table.rows[0].cells[2].columnPercent).toBe('33.3% *');
    expect(table.rows[0].cells[2].lowBase).toBe(true);
  });

  it('shows a suppression marker instead of a fake percent on low base', () => {
    const table = displayBannerTable(BOOK);
    const suppressed = table.rows[0].cells[2];
    expect(suppressed.columnPercent).toBe('*');
    expect(suppressed.lowBase).toBe(true);
  });

  it('concatenates every significant letter in one cell', () => {
    const table = displayBannerTable({
      ...BOOK,
      letters: [
        {
          stub_row_id: 'gender:Male',
          banner_id: 'age_band=18-34',
          letter: 'B',
          letter_display: 'B',
        },
        {
          stub_row_id: 'gender:Male',
          banner_id: 'age_band=18-34',
          letter: 'D',
          letter_display: 'D',
        },
      ],
    });
    expect(table.rows[0].cells[1].letters).toBe('BD');
  });

  it('shows mean and SD on a numeric stub row', () => {
    const table = displayBannerTable({
      ...BOOK,
      rows: [
        {
          id: 'score:mean',
          label: 'score',
          kind: 'mean',
          cells: [
            {
              banner_id: 'age_band=18-34',
              stub_row_id: 'score:mean',
              mean: 3.5,
              sd: 1.2,
              unweighted_n: 40,
              weighted_n: 40,
              kish_ess: 40,
              low_base_suppressed: false,
            },
          ],
        },
      ],
    });
    expect(table.rows[0].cells[0].columnPercent).toBe('3.50 (SD 1.20)');
    expect(table.rows[0].cells[0].bases).toMatch(/n=40/);
  });

  it('shows the standard deviation on an SD row, not the mean', () => {
    const table = displayBannerTable({
      ...BOOK,
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'fare:mean',
          label: 'Mean',
          kind: 'mean',
          cells: [
            {
              banner_id: 'total',
              stub_row_id: 'fare:mean',
              mean: 42.5,
              sd: 11.25,
              unweighted_n: 60,
              weighted_n: 60,
              kish_ess: 60,
              low_base_suppressed: false,
            },
          ],
        },
        {
          id: 'fare:sd',
          label: 'Standard deviation',
          kind: 'sd',
          cells: [
            {
              banner_id: 'total',
              stub_row_id: 'fare:sd',
              mean: 42.5,
              sd: 11.25,
              unweighted_n: 60,
              weighted_n: 60,
              kish_ess: 60,
              low_base_suppressed: false,
            },
          ],
        },
      ],
    });
    expect(table.rows[0].cells[0].columnPercent).toBe('42.50 (SD 11.25)');
    expect(table.rows[1].cells[0].columnPercent).toBe('11.25');
  });

  it('keeps stub group header rows as labels without percents', () => {
    const table = displayBannerTable({
      ...BOOK,
      rows: [
        {
          id: 'q1:header',
          label: 'Which region did you visit?',
          kind: 'header',
          cells: [],
        },
        BOOK.rows[0],
      ],
    });
    expect(table.rows[0].kind).toBe('header');
    expect(table.rows[0].label).toBe('Which region did you visit?');
    expect(table.rows[0].cells.every(cell => cell.columnPercent === '')).toBe(true);
    expect(table.rows[1].label).toBe('Male');
  });
});
