import { confirmedLoopLevels, tableLevelCaption, tableLevelForRequest } from './table-level-logic';

const brandLoop = {
  id: 'aware+likes+owns',
  item_title: 'Brand',
  items: ['A', 'B', 'C'],
  status: 'confirmed',
};

const regionLoop = {
  id: 'prefers+visits',
  item_title: 'Region',
  items: ['North', 'South'],
  status: 'confirmed',
};

describe('table / responses loop level', () => {
  it('hides when there is no confirmed loop', () => {
    expect(confirmedLoopLevels([], 400)).toEqual([]);
    expect(confirmedLoopLevels([{ id: 'x', status: 'proposal', items: ['A'] }], 400)).toEqual([]);
    expect(confirmedLoopLevels(null, 10)).toEqual([]);
  });

  it('lists respondents then each confirmed loop with row captions', () => {
    const options = confirmedLoopLevels([brandLoop, regionLoop], 400);
    expect(options.map(item => item.id)).toEqual([
      'respondent',
      'aware+likes+owns',
      'prefers+visits',
    ]);
    expect(options[0].caption).toBe('400 respondents');
    expect(options[1].caption).toBe('1,200 rows from 400 respondents');
    expect(options[2].label).toBe('Region');
    expect(options[2].caption).toBe('800 rows from 400 respondents');
  });

  it('handles a single respondent and missing item lists', () => {
    const options = confirmedLoopLevels(
      [{ id: 'only', item_title: 'SKU', items: null, status: 'confirmed' }],
      1
    );
    expect(options[0].caption).toBe('1 respondent');
    expect(options[1].caption).toMatch(/per sku/i);
  });

  it('omits respondent from the request body and keeps a loop id', () => {
    expect(tableLevelForRequest('respondent')).toBeUndefined();
    expect(tableLevelForRequest(null)).toBeUndefined();
    expect(tableLevelForRequest('aware+likes+owns')).toBe('aware+likes+owns');
  });

  it('captions the active level chip', () => {
    const options = confirmedLoopLevels([brandLoop], 250);
    expect(tableLevelCaption(options, 'respondent')).toBe('250 respondents');
    expect(tableLevelCaption(options, 'aware+likes+owns')).toBe('750 rows from 250 respondents');
    expect(tableLevelCaption(options, 'missing')).toBe('250 respondents');
  });

  it('works for a larger weighted-style panel size', () => {
    const options = confirmedLoopLevels(
      [
        {
          id: 'q1+q2+q3+q4',
          item_title: 'Statement',
          items: Array.from({ length: 12 }, (_, i) => `S${i + 1}`),
          status: 'confirmed',
        },
      ],
      5000
    );
    expect(options[1].caption).toBe('60,000 rows from 5,000 respondents');
  });
});
