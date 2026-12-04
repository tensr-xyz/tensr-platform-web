import type { TableCheckReport } from './dataset-data-ops';
import {
  canUseCorrected,
  correctedTablesCsv,
  fixAllLabel,
  formatGridValue,
  isBaseRowLabel,
  tableCauseExplanation,
  tableCauseHeadline,
  tableCheckCards,
  tableCheckGrid,
  tableCheckReportCsv,
  tableHeading,
  tableListLine,
  tablesNeedingALook,
} from './table-check-panel';

type Table = TableCheckReport['tables'][number];

function cell(
  stub: string,
  banner: string,
  theirs: number,
  ours: number,
  status: Table['cells'][number]['status'],
  cause = status === 'matched' ? 'matched' : 'differs'
): Table['cells'][number] {
  return {
    stub_label: stub,
    banner_label: banner,
    uploaded: { percent: theirs, raw: `${theirs}%` },
    expected: { percent: ours },
    status,
    cause,
    cause_label: cause,
  };
}

function table(over: Partial<Table> & { title: string }): Table {
  const cells = over.cells ?? [];
  return {
    ok: cells.every(item => item.status === 'matched'),
    summary: {
      matched: cells.filter(item => item.status === 'matched').length,
      differs: cells.filter(item => item.status === 'differs').length,
      cant_tell: cells.filter(item => item.status === 'cant_tell').length,
      rounding: 0,
    },
    cells,
    ...over,
  } as Table;
}

function report(tables: Table[], over: Partial<TableCheckReport> = {}): TableCheckReport {
  const sum = (key: 'matched' | 'differs' | 'cant_tell') =>
    tables.reduce((n, item) => n + item.summary[key], 0);
  return {
    n_tables: tables.length,
    ok: tables.every(item => item.ok),
    summary: {
      matched: sum('matched'),
      differs: sum('differs'),
      cant_tell: sum('cant_tell'),
      rounding: 0,
    },
    cause_labels: {},
    tables,
    ...over,
  };
}

describe('table check panel', () => {
  const weightOff = table({
    title: 'Satisfaction by region',
    location: 'Slide 3',
    weight_text: 'Unweighted',
    cells: [
      cell('Very satisfied', 'North', 36, 34, 'differs', 'weight_not_applied'),
      cell('Very satisfied', 'South', 20, 22, 'differs', 'weight_not_applied'),
      cell('Satisfied', 'North', 41, 41, 'matched'),
      cell('Satisfied', 'South', 46, 46, 'matched'),
    ],
    corrected: {
      banner_columns: [
        { id: 'a', label: 'North' },
        { id: 'b', label: 'South' },
      ],
      rows: [
        {
          label: 'Very satisfied',
          cells: [
            { banner_id: 'a', percent: 34 },
            { banner_id: 'b', percent: 22 },
          ],
        },
        {
          label: 'Satisfied',
          cells: [
            { banner_id: 'a', percent: 41.4 },
            { banner_id: 'b', percent: 46 },
          ],
        },
      ],
    },
  });
  const fine = table({
    title: 'Awareness',
    weight_text: 'Design weight',
    cells: [cell('Yes', 'Total', 60, 60, 'matched'), cell('No', 'Total', 40, 40, 'matched')],
  });
  const unmatched = table({
    title: 'Mystery question',
    reason: 'Could not match the stub question to a column in this file.',
    cells: [cell('x', 'Total', 5, 0, 'cant_tell', 'cant_tell')],
  });

  it('lists only tables with something to look at, in file order', () => {
    expect(tablesNeedingALook(report([fine, weightOff, unmatched]))).toEqual([1, 2]);
    expect(tablesNeedingALook(report([fine]))).toEqual([]);
  });

  it.each([
    [[weightOff, fine], '4', '2', 'in 1 table'],
    [[weightOff, weightOff, fine], '6', '4', 'in 2 tables'],
    [[fine], '2', '0', 'in 0 tables'],
  ])('summary cards count cells and tables (%#)', (tables, matched, differ, inTables) => {
    const cards = tableCheckCards(report(tables as Table[]));
    expect(cards[0]).toMatchObject({ value: matched, label: 'cells match' });
    expect(cards[1].value).toBe(differ);
    expect(cards[1].label).toContain(inTables);
    expect(cards[3].value).toBe(String(tables.length));
  });

  it('mentions quoted numbers when a deck had text', () => {
    const cards = tableCheckCards(
      report([fine], {
        summary: {
          matched: 2,
          differs: 0,
          cant_tell: 0,
          rounding: 0,
          commentary_checked: 5,
          commentary_flagged: 2,
        },
      })
    );
    expect(cards[3].label).toBe('table read · 5 quoted numbers, 2 off');
  });

  it('names the likely cause in words, not codes', () => {
    const all = report([weightOff, fine]);
    expect(tableCauseHeadline(weightOff)).toBe('the weight was not applied');
    expect(tableListLine(weightOff)).toBe('2 cells · weight not applied');
    expect(tableListLine(unmatched)).toBe(
      '1 cell · Could not match the stub question to a column in this file.'
    );
    const text = tableCauseExplanation(weightOff, all);
    expect(text).toContain('match ours exactly when unweighted');
    expect(text).toContain('“Design weight”');
    expect(tableCauseExplanation(weightOff, report([weightOff]))).not.toContain(
      'Every other table'
    );
    for (const cause of [
      'weight_applied_unexpectedly',
      'net_built_wrong',
      'wrong_base',
      'sig_settings',
      'differs',
    ]) {
      const item = table({ title: 't', cells: [cell('a', 'b', 1, 2, 'differs', cause)] });
      expect(tableCauseExplanation(item, report([item]))).not.toMatch(/weight_|net_built|_/);
    }
  });

  it('puts the table location in the heading when the title does not say it', () => {
    expect(tableHeading(weightOff)).toBe('Slide 3 · Satisfaction by region');
    expect(tableHeading(fine)).toBe('Awareness');
    expect(tableHeading({ ...fine, location: 'Awareness' })).toBe('Awareness');
  });

  it('lays their numbers against ours with rows and columns in file order', () => {
    const grid = tableCheckGrid(weightOff);
    expect(grid.banners).toEqual(['North', 'South']);
    expect(grid.rows.map(row => row.label)).toEqual(['Very satisfied', 'Satisfied']);
    expect(grid.rows[0].cells[0]).toMatchObject({ theirs: 36, ours: 34, status: 'differs' });
    expect(grid.rows[1].cells[1]).toMatchObject({ theirs: 46, ours: 46, status: 'matched' });
    expect(formatGridValue(34.4, 'percent')).toBe('34%');
    expect(formatGridValue(null, 'percent')).toBe('—');
    expect(formatGridValue(3.456, 'mean')).toBe('3.46');
    const means = tableCheckGrid({
      ...weightOff,
      statistic: 'column_mean',
      cells: [{ ...weightOff.cells[0], uploaded: { mean: 3.1 }, expected: { mean: 3.3 } }],
    });
    expect(means.statistic).toBe('mean');
    expect(means.rows[0].cells[0]).toMatchObject({ theirs: 3.1, ours: 3.3 });
  });

  it.each([
    [1, 'Fix 1 table'],
    [6, 'Fix all 6 tables'],
    [1200, 'Fix all 1,200 tables'],
  ])('labels the fix button for %i tables', (n, label) => {
    expect(fixAllLabel(n)).toBe(label);
  });

  it('writes the check report with every cell and quotes safely', () => {
    const quoted = table({
      title: 'Brand, "overall"',
      cells: [cell('Yes, really', 'Total', 61, 60, 'differs', 'wrong_base')],
    });
    const csv = tableCheckReportCsv(
      report([quoted, fine], {
        commentary: [
          {
            location: 'Slide 2',
            text: 'Sales rose 12%.',
            raw: '12%',
            value: 12,
            status: 'differs',
            nearest: 9,
            cause_label: 'This number is not in any table on the page',
          },
        ],
      })
    );
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Where,Table,Row,Column,Their number,Our number,Result,Likely cause');
    expect(lines[1]).toContain('"Brand, ""overall"""');
    expect(lines[1]).toContain('"Yes, really"');
    expect(lines[1]).toContain('Differs,base differs');
    expect(lines.some(line => line.startsWith('Slide 2,Numbers in the text'))).toBe(true);
    expect(csv).not.toMatch(/wrong_base|weight_not_applied/);
  });

  it('writes only tables that have a recomputed version', () => {
    expect(canUseCorrected(weightOff)).toBe(true);
    expect(canUseCorrected(unmatched)).toBe(false);
    const csv = correctedTablesCsv([weightOff, unmatched, fine]);
    expect(csv).toContain('Slide 3 · Satisfaction by region');
    expect(csv).toContain('Very satisfied,34%,22%');
    expect(csv).not.toContain('Mystery');
    expect(correctedTablesCsv([unmatched])).toBe('');
  });

  it.each([
    ['row_percent_shown', 'across the row'],
    ['total_percent_shown', 'everyone in the table'],
    ['wrong_base', 'base'],
    ['missing_counted', 'missing answers'],
  ])('explains %s in words, never the code', (cause, words) => {
    const t = table({
      title: 'Q',
      cells: [
        cell('A', 'Men', 40, 20, 'differs', cause),
        cell('B', 'Men', 60, 30, 'differs', cause),
      ],
    });
    const r = report([t]);
    expect(tableCauseHeadline(t)).toContain(words);
    expect(tableCauseHeadline(t)).not.toContain('_');
    expect(tableCauseExplanation(t, r)).not.toContain('_');
    expect(tableListLine(t)).not.toContain('_');
  });

  it.each([
    ['Base', true],
    ['Unweighted base', true],
    ['Total base (n)', true],
    ['Effective base', true],
    ['Sample size', true],
    ['n', true],
    ['Baseball', false],
    ['Agree', false],
    ['Not at all likely to recommend us to a friend or a colleague at work', false],
  ])('knows %s is a base row: %s', (label, expected) => {
    expect(isBaseRowLabel(label)).toBe(expected);
  });

  it('shows a base row as people, not as a percent', () => {
    const base: Table['cells'][number] = {
      stub_label: 'Base',
      banner_label: 'Men',
      uploaded: { raw: '412', percent: 412, count: 412 },
      expected: { percent: null, count: 380 },
      status: 'differs',
      cause: 'wrong_base',
      cause_label: 'Base does not match',
    };
    const t = table({ title: 'Q', cells: [base, cell('A', 'Men', 40, 20, 'differs')] });
    const grid = tableCheckGrid(t);
    const baseRow = grid.rows.find(row => row.label === 'Base');
    expect(baseRow?.statistic).toBe('count');
    expect(baseRow?.cells[0]).toMatchObject({ theirs: 412, ours: 380 });
    expect(formatGridValue(baseRow!.cells[0]!.ours, baseRow!.statistic)).toBe('380');
    const csv = tableCheckReportCsv(report([t]));
    expect(csv).toContain('Base,Men,412,380,Differs');
    expect(csv).not.toContain('380%');
  });
});
