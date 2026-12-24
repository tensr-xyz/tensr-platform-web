import { fireEvent, render, screen, within } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { CONJOINT_PANEL_TABLES, conjointPanelFromTables } from './conjoint-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(input: {
  importance: Array<[string, string]>;
  levels: Array<[string, string, string]>;
}): RunTable[] {
  return [
    {
      title: 'Attribute importance',
      columns: ['Attribute', 'Importance'],
      rows: input.importance,
    },
    {
      title: 'Level utilities',
      columns: ['Attribute', 'Level', 'Utility'],
      rows: input.levels,
    },
  ];
}

const CASES = [
  {
    name: 'grocery drink, brand and price',
    importance: [
      ['Brand', '38.0%'],
      ['Price', '62.0%'],
    ] as Array<[string, string]>,
    levels: [
      ['Brand', 'North', '0.000'],
      ['Brand', 'South', '0.420'],
      ['Price', 'Low', '0.000'],
      ['Price', 'High', '-0.810'],
    ] as Array<[string, string, string]>,
    flip: { product: 'A', attribute: 'Price', level: 'High' },
  },
  {
    name: 'subscription app, three attributes',
    importance: [
      ['Maker', '22.5%'],
      ['Pack', '31.0%'],
      ['Price', '46.5%'],
    ] as Array<[string, string]>,
    levels: [
      ['Maker', 'Atlas', '0.000'],
      ['Maker', 'Beacon', '0.310'],
      ['Pack', 'Small', '0.000'],
      ['Pack', 'Large', '0.180'],
      ['Price', '9', '0.000'],
      ['Price', '15', '-0.640'],
    ] as Array<[string, string, string]>,
    flip: { product: 'B', attribute: 'Maker', level: 'Atlas' },
  },
  {
    name: 'snack pack, size and price labels',
    importance: [
      ['Size', '41.2%'],
      ['Price', '58.8%'],
    ] as Array<[string, string]>,
    levels: [
      ['Size', '250 ml', '0.000'],
      ['Size', '1 litre', '0.550'],
      ['Price', 'Cheap', '0.000'],
      ['Price', 'Dear', '-0.470'],
    ] as Array<[string, string, string]>,
    flip: { product: 'C', attribute: 'Size', level: '250 ml' },
  },
];

describe('conjointPanelFromTables', () => {
  it.each(CASES)('reads labelled importance and levels: $name', ({ importance, levels }) => {
    const panel = conjointPanelFromTables(tables({ importance, levels }));
    expect(panel).not.toBeNull();
    expect(panel?.importance.map(row => row.label)).toEqual(importance.map(([label]) => label));
    const total = (panel?.importance || []).reduce((sum, row) => sum + row.share, 0);
    expect(total).toBeGreaterThan(99);
    expect(total).toBeLessThan(101);
    for (const row of panel?.levels || []) {
      expect(row.level).not.toMatch(/=/);
      expect(row.attribute).not.toMatch(/^[a-z]+_[a-z0-9]+$/i);
    }
  });

  it('uses the level-utility labels when importance rows still name the codes', () => {
    const panel = conjointPanelFromTables(
      tables({
        importance: [
          ['brand', '20.034'],
          ['price', '43.464'],
          ['pack', '36.502'],
        ],
        levels: [
          ['Brand', 'Field Fresh', '0.000'],
          ['Brand', 'Oat Co', '0.259'],
          ['Price', '£1.99', '0.000'],
          ['Price', '£3.49', '-0.724'],
          ['Pack', '1 litre', '0.000'],
          ['Pack', '500 ml', '-1.792'],
        ],
      })
    );
    expect(panel?.importance.map(row => row.label)).toEqual(['Brand', 'Price', 'Pack']);
    expect(panel?.levels.map(row => row.attribute)).toEqual([
      'Brand',
      'Brand',
      'Price',
      'Price',
      'Pack',
      'Pack',
    ]);
  });

  it('is absent without both conjoint tables', () => {
    expect(conjointPanelFromTables([])).toBeNull();
    expect(
      conjointPanelFromTables([
        {
          title: 'Attribute importance',
          columns: ['Attribute', 'Importance'],
          rows: [['Price', '100%']],
        },
      ])
    ).toBeNull();
  });
});

describe('AnalysisResult with a conjoint run', () => {
  it.each(CASES)('shows the card and updates shares when a level changes: $name', input => {
    render(<AnalysisResult tables={tables(input)} />);
    const panel = screen.getByTestId('conjoint-panel');
    expect(panel).toHaveTextContent('Attribute importance');
    expect(panel).toHaveTextContent('Level utilities');
    expect(panel).toHaveTextContent('Share of preference');
    for (const [label] of input.importance) expect(panel).toHaveTextContent(label);
    for (const [, level] of input.levels) expect(panel).toHaveTextContent(level);
    expect(screen.queryByRole('table')).toBeNull();
    expect(CONJOINT_PANEL_TABLES).toEqual(['Attribute importance', 'Level utilities']);
    const before = ['A', 'B', 'C'].map(
      name => screen.getByTestId(`conjoint-share-${name}`).textContent
    );
    fireEvent.click(
      screen.getByRole('combobox', {
        name: `Product ${input.flip.product} ${input.flip.attribute}`,
      })
    );
    fireEvent.click(
      within(screen.getByRole('listbox')).getByRole('option', { name: input.flip.level })
    );
    const after = ['A', 'B', 'C'].map(
      name => screen.getByTestId(`conjoint-share-${name}`).textContent
    );
    expect(after).not.toEqual(before);
    const total = after.reduce((sum, text) => sum + Number(String(text).replace('%', '')), 0);
    expect(total).toBeGreaterThan(99);
    expect(total).toBeLessThan(101);
  });
});
