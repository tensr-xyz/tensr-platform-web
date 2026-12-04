import { render, screen } from '@testing-library/react';
import { ClientOutput } from './client-output';

jest.mock('@/components/molecules/report-chart', () => ({
  ReportChart: ({ chart }: { chart: { title: string } }) => <div>chart {chart.title}</div>,
}));

const internal = {
  trust: { notes: ['Traceability unknown. This run has no stored provenance.'], warnings: [] },
  approach: { plan: 'spend_month by age_band' },
  r_syntax_verification: { kind: 'verified', statement: 'Verified against R' },
  summary: 'Traceability unknown.',
};

function run(over: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    id: 'r',
    ...extra,
    report: {
      meta: {
        analysis_key: 'k',
        title: 'raw_name by other_name',
        subtitle: '',
        generated_at: '',
        rows_dataset: 10,
      },
      metrics: [],
      tables: [],
      ...internal,
      ...over,
    },
  };
}

describe('ClientOutput', () => {
  it.each([
    [
      'Spend by age',
      ['Group', 'Mean'],
      [
        ['Young', '3.1'],
        ['Older', '2.2'],
      ],
      'Base: 300 respondents',
      300,
    ],
    ['Awareness', ['Brand', '%'], [['Alpha', '52']], 'Base: 18 respondents', 18],
    [
      'Wave tracker',
      ['Wave', 'Score', 'n'],
      [
        ['1', '7', '40'],
        ['2', '8', '44'],
        ['3', '9', '41'],
      ],
      'Base: 1,250 respondents',
      1250,
    ],
  ])(
    'shows %s as a titled table with its base and none of the analyst report',
    (label, columns, rows, base, n) => {
      render(
        <ClientOutput
          label={label}
          run={run(
            {
              tables: [
                { id: 't', title: 'Table', columns, rows, notes: ['Small bases are marked.'] },
              ],
            },
            { viewer_filter: { base_n: n } }
          )}
        />
      );
      expect(screen.getByRole('heading', { name: label })).toBeTruthy();
      for (const column of columns) expect(screen.getByText(column)).toBeTruthy();
      expect(screen.getAllByRole('row')).toHaveLength(rows.length + 1);
      expect(screen.getByText(base)).toBeTruthy();
      expect(screen.getByText('Small bases are marked.')).toBeTruthy();
      expect(document.body.textContent).not.toMatch(
        /Traceability|Verified against R|Approach|spend_month|age_band|raw_name/
      );
      expect(screen.queryByRole('button')).toBeNull();
    }
  );

  it('draws a chart on its own when there is no table', () => {
    render(
      <ClientOutput
        label="Share"
        run={run({
          charts: [{ kind: 'pie', title: 'Share', categories: ['a', 'b'], values: [1, 2] }],
        })}
      />
    );
    expect(screen.getByText('chart Share')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('says there is nothing to show instead of an empty box', () => {
    render(<ClientOutput label="x" run={{ id: 'r' }} />);
    expect(screen.getByText(/nothing to show/)).toBeTruthy();
  });
});
