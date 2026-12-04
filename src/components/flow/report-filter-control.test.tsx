import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReportFilterBanner, ReportFilterControl } from './report-filter-control';
import { useReportFilterStore } from '@/stores/report-filter-store';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

const flowJson = (jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock }).flowJson;

function serve(filters: unknown[], count = { n_rows: 1000, n_rows_filtered: 249 }) {
  flowJson.mockImplementation((path: string) => {
    if (path.includes('viewer-control-options')) {
      return Promise.resolve({
        dataset_id: 'd1',
        filters,
        weights: [{ column: 'w', label: 'Weight' }],
      });
    }
    if (path.includes('chart-data')) return Promise.resolve(count);
    return Promise.resolve({});
  });
}

const regionAndAge = [
  {
    column: 'c_region',
    label: 'Region',
    type: 'dropdown',
    options: [
      { value: '1', label: 'London' },
      { value: '2', label: 'Wales' },
    ],
  },
  {
    column: 'c_age',
    label: 'Age group',
    type: 'dropdown',
    options: [
      { value: '1', label: '18-34' },
      { value: '2', label: '35+' },
    ],
  },
];

describe('ReportFilterControl', () => {
  beforeEach(() => {
    flowJson.mockReset();
    Element.prototype.scrollIntoView = jest.fn();
    act(() => useReportFilterStore.setState({ byDataset: {} }));
  });

  it('offers questions and their answers by label, not a row list of every table', async () => {
    serve(regionAndAge);
    render(<ReportFilterControl datasetId="d1" projectId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(await screen.findByText('Filter respondents')).toBeInTheDocument();
    expect(screen.getByText(/Loading the questions|Pick up to 3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('combobox', { name: 'Add a question' }));
    expect(await screen.findByRole('option', { name: 'Region' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Age group' })).toBeInTheDocument();
    expect(screen.queryByText(/T\d+ /)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/p1/shares/viewer-control-options?dataset_id=d1'
    );
  });

  it.each([
    [['London'], 'Filter · Region'],
    [['London', 'Wales'], 'Filter · Region'],
  ])('applies the ticked answers to the whole report (%j)', async (labels, buttonText) => {
    serve(regionAndAge);
    useReportFilterStore.setState({ byDataset: {} });
    render(<ReportFilterControl datasetId="d1" projectId="p1" />);
    // Start from a one-question draft so the answer chips are on screen.
    act(() =>
      useReportFilterStore
        .getState()
        .set('d1', [
          { column: 'c_region', label: 'Region', answers: [{ value: '1', label: 'London' }] },
        ])
    );
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    for (const label of labels) {
      const chip = await screen.findByRole('button', { name: label });
      if (chip.getAttribute('aria-pressed') !== 'true') fireEvent.click(chip);
    }
    const apply = screen.getByRole('button', { name: 'Apply' });
    if (!(apply as HTMLButtonElement).disabled) fireEvent.click(apply);
    const kept = useReportFilterStore.getState().byDataset.d1;
    expect(kept[0].answers.map(item => item.label)).toEqual(labels);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: buttonText })).toBeInTheDocument()
    );
  });

  it('clears the filter', async () => {
    serve(regionAndAge);
    act(() =>
      useReportFilterStore
        .getState()
        .set('d1', [
          { column: 'c_age', label: 'Age group', answers: [{ value: '2', label: '35+' }] },
        ])
    );
    render(<ReportFilterControl datasetId="d1" projectId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter · Age group' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(useReportFilterStore.getState().byDataset.d1).toBeUndefined();
  });
});

describe('ReportFilterBanner', () => {
  beforeEach(() => {
    flowJson.mockReset();
    act(() => useReportFilterStore.setState({ byDataset: {} }));
  });

  it('shows nothing without a filter', () => {
    const { container } = render(<ReportFilterBanner datasetId="d1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    [{ n_rows: 1000, n_rows_filtered: 249 }, 'n = 249', 'of 1,000 respondents'],
    [{ n_rows: 52, n_rows_filtered: 7 }, 'n = 7', 'of 52 respondents'],
    [{ n_rows: 12345, n_rows_filtered: 12000 }, 'n = 12,000', 'of 12,345 respondents'],
  ])('says who is kept and how many (%j)', async (count, nText, totalText) => {
    serve(regionAndAge, count);
    act(() =>
      useReportFilterStore
        .getState()
        .set('d1', [
          { column: 'c_region', label: 'Region', answers: [{ value: '1', label: 'London' }] },
        ])
    );
    render(<ReportFilterBanner datasetId="d1" />);
    expect(await screen.findByText(new RegExp(nText))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(totalText))).toBeInTheDocument();
    expect(screen.getByText(/London/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(useReportFilterStore.getState().byDataset.d1).toBeUndefined();
  });
});

describe('a date question in the report filter', () => {
  const dateQuestion = [
    { column: 'c_when', label: 'Interview date', type: 'date', options: [] },
    ...regionAndAge,
  ];

  beforeEach(() => {
    flowJson.mockReset();
    Element.prototype.scrollIntoView = jest.fn();
    act(() => useReportFilterStore.setState({ byDataset: {} }));
  });

  it.each([
    ['Last month', { n: 1, unit: 'months' }, 'last month'],
    ['Last 3 months', { n: 3, unit: 'months' }, 'last 3 months'],
    ['Last 12 months (MAT)', { n: 12, unit: 'months' }, 'last 12 months'],
  ])('applies %s as a rolling period', async (pick, period, bannerText) => {
    serve(dateQuestion);
    act(() =>
      useReportFilterStore
        .getState()
        .set('d1', [
          {
            column: 'c_when',
            label: 'Interview date',
            answers: [],
            period: { n: 6, unit: 'months' },
          },
        ])
    );
    render(<ReportFilterControl datasetId="d1" projectId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: /Filter/ }));
    expect(await screen.findByText(/same filter moves to its latest months/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: pick }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(useReportFilterStore.getState().byDataset.d1[0].period).toEqual(period);
    render(<ReportFilterBanner datasetId="d1" />);
    expect(await screen.findByText(new RegExp(bannerText))).toBeInTheDocument();
    expect(screen.queryByText(/n = /)).not.toBeInTheDocument();
    expect(screen.queryByText(/c_when/)).not.toBeInTheDocument();
  });
});
