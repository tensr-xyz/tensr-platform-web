import { chartBuilderParameters } from './chart-builder-parameters';
import {
  chartColumnRoles,
  chartKindForPaletteKind,
  isServerOnlyChartKind,
  buildChartFromDataset,
} from './agent-chart-from-dataset';

describe('chart builder columns', () => {
  it.each([
    ['sankey', 'From (source)', 'To (target)'],
    ['venn', 'First yes/no column', 'Second yes/no column'],
    ['bump', 'Period (time)', 'Item to rank'],
    ['stream', 'Period (time)', 'Item shown as a band'],
    ['palm', 'Brand / case', 'First attribute'],
    ['parallel', 'Brand / case', 'First attribute'],
    ['bar', 'X axis', 'Y axis'],
  ] as const)('names the %s columns by what they mean', (kind, x, y) => {
    expect(chartColumnRoles(kind)).toMatchObject({ x, y });
    expect(chartColumnRoles(kind).label).toBeUndefined();
  });

  it.each(['palm', 'parallel'] as const)('asks %s for more attribute columns', kind => {
    expect(chartColumnRoles(kind).attributes).toBe('More attributes');
  });

  it.each(['labelled_scatter', 'labelled_bubble'] as const)('asks %s for a label column', kind => {
    expect(chartColumnRoles(kind).label).toBe('Point label');
  });

  it('draws a labelled chart as a scatter and every other chart as itself', () => {
    expect(chartKindForPaletteKind('labelled_scatter')).toBe('scatter');
    expect(chartKindForPaletteKind('labelled_bubble')).toBe('scatter');
    expect(chartKindForPaletteKind('bump')).toBe('bump');
    expect(chartKindForPaletteKind('sankey')).toBe('sankey');
  });

  it('has no client copy of charts the server draws', () => {
    for (const kind of [
      'bump',
      'venn',
      'palm',
      'parallel',
      'labelled_scatter',
      'labelled_bubble',
    ] as const) {
      expect(isServerOnlyChartKind(kind)).toBe(true);
      expect(
        buildChartFromDataset('', [{ id: 'a', header: 'A' }], [{ a: 1 }], null, {
          kind,
          xId: 'a',
          yId: 'a',
        })
      ).toBeNull();
    }
    expect(isServerOnlyChartKind('bar')).toBe(false);
  });

  it('keeps the label column in the parameters so a different label never reuses a tab', () => {
    const base = {
      kind: 'labelled_scatter',
      x: 'a',
      y: 'b',
      weightColumn: null,
      errorBars: 'none',
      filters: [],
    };
    expect(chartBuilderParameters({ ...base, labelColumn: 'brand' })).toMatchObject({
      label_column: 'brand',
    });
    expect(chartBuilderParameters(base)).not.toHaveProperty('label_column');
  });

  it('keeps attribute columns in the parameters for palm and parallel', () => {
    expect(
      chartBuilderParameters({
        kind: 'palm',
        x: 'brand',
        y: 'price',
        weightColumn: null,
        errorBars: 'none',
        attributeColumns: ['quality', 'service'],
        filters: [],
      })
    ).toMatchObject({ attribute_columns: ['quality', 'service'] });
  });
});
