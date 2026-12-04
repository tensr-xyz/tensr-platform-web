import { openOutputLabel, openOutputSpec } from './open-output';

const table = (title: string, rows: string[][], columns = ['Answer', 'Share']) => ({
  title,
  columns,
  rows,
});

describe('openOutputSpec', () => {
  it('sends nothing when the output panel is closed', () => {
    expect(openOutputSpec({ open: false, title: 'T', tables: [table('a', [['Yes', '1%']])] })).toBe(
      null
    );
  });

  it.each([
    [[]],
    [[table('empty', [])]],
    [[table('blank rows', [['', '']])]],
    [[{ title: 'no columns', columns: [], rows: [['a']] }]],
  ])('sends nothing when no printed table has rows (%j)', tables => {
    expect(openOutputSpec({ open: true, title: 'T', tables })).toBe(null);
  });

  it('keeps the printed columns and rows of each table, trimmed', () => {
    const spec = openOutputSpec({
      open: true,
      title: '  Satisfaction  by region ',
      tables: [table(' T1 ', [['Agree ', ' 40.0%']], ['', 'North'])],
    });
    expect(spec).toEqual({
      title: 'Satisfaction by region',
      tables: [{ title: 'T1', columns: ['', 'North'], rows: [['Agree', '40.0%']] }],
    });
  });

  it('caps tables, rows and columns for any size of output', () => {
    const wide = Array.from({ length: 30 }, (_, i) => `c${i}`);
    const rows = Array.from({ length: 200 }, (_, i) => wide.map(() => `r${i}`));
    const spec = openOutputSpec({
      open: true,
      title: 'Big',
      tables: [1, 2, 3, 4, 5].map(n => table(`T${n}`, rows, wide)),
    });
    expect(spec?.tables).toHaveLength(3);
    expect(spec?.tables[0].rows).toHaveLength(40);
    expect(spec?.tables[0].columns).toHaveLength(14);
    expect(spec?.tables[0].rows[0]).toHaveLength(14);
  });
});

describe('openOutputLabel', () => {
  it.each([
    ['Satisfaction by region', 'Open output · Satisfaction by region'],
    ['  Spend by age ', 'Open output · Spend by age'],
    ['', 'Open output'],
    [null, 'Open output'],
  ])('names %p', (title, expected) => {
    expect(openOutputLabel(title)).toBe(expected);
  });
});
