import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChartBuilderDialog } from './index';

const mockWorkspace = jest.fn();
const mockChartData = jest.fn();
const mockMetadata = jest.fn();
const mockOpenTab = jest.fn();
const mockNoteRun = jest.fn();
const mockCloseDialog = jest.fn();

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => mockWorkspace(),
}));
jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: (...args: unknown[]) => mockOpenTab(...args),
}));
jest.mock('@/stores/analysis-setup-store', () => ({
  useAnalysisSetupStore: {
    getState: () => ({
      noteRun: (...args: unknown[]) => mockNoteRun(...args),
      closeDialog: (...args: unknown[]) => mockCloseDialog(...args),
    }),
  },
}));
jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      getMetadata: (...args: unknown[]) => mockMetadata(...args),
      chartData: (...args: unknown[]) => mockChartData(...args),
    },
  },
}));
jest.mock('@/components/molecules/report-chart', () => ({
  ReportChart: ({ chart }: { chart: { kind?: string; title?: string } }) => (
    <div data-testid="report-chart-stub">
      {chart.kind}:{chart.title}
    </div>
  ),
}));

beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error test stub
  global.ResizeObserver = RO;
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockChartData.mockResolvedValue({
    chart: { kind: 'venn', title: 't' },
    n_rows_filtered: 5,
  });
});

describe('chart builder on a dataset with no sheet loaded', () => {
  it.each([
    ['Venn', ['aware_a', 'aware_b', 'region'], 'wt', 'aware_a', 'aware_b'],
    ['Sankey', ['region', 'job'], null, 'region', 'job'],
    ['Bar Chart', ['q9', 'q10', 'q11', 'q12'], 'weight_v2', 'q9', 'q10'],
  ])(
    '%s reads columns from the schema and starts on the project weight',
    async (menu, names, activeWeight, x, y) => {
      mockWorkspace.mockReturnValue({
        datasetId: '11111111-1111-4111-8111-111111111111',
        columns: names,
        loadingColumns: false,
        tab: undefined,
        tabName: undefined,
      });
      mockMetadata.mockResolvedValue({ active_weight_column: activeWeight });
      // let the metadata effect settle before pressing Create
      const [datasetId, body] = await createChartAfterMetadata(menu);
      expect(datasetId).toBe('11111111-1111-4111-8111-111111111111');
      expect(body).toMatchObject({ x, y, weight_column: activeWeight });
    }
  );
});

describe('venn builder offers the yes/no questions by label', () => {
  const stored = (name: string, label: string, value_labels?: Record<string, string>) => ({
    name,
    label,
    value_labels,
  });
  it.each([
    [
      'two awareness items among demographics',
      ['region', 'gender', 'aware_a', 'aware_b', 'weight'],
      [
        stored('region', 'Region', { '1': 'North', '2': 'South' }),
        stored('gender', 'Gender', { '1': 'Male', '2': 'Female' }),
        stored('aware_a', 'Have you heard of A?', { '1': 'Yes', '0': 'No' }),
        stored('aware_b', 'Have you heard of B?', { '1': 'Selected', '0': 'Not selected' }),
        stored('weight', 'Design weight'),
      ],
      'weight',
      'Design weight',
      'aware_a',
      'aware_b',
    ],
    [
      'three flags, the first two are the defaults',
      ['id', 'x1', 'x2', 'x3', 'wt2'],
      [
        stored('id', 'Respondent'),
        stored('x1', 'Owns a car', { '1': 'Yes', '0': 'No' }),
        stored('x2', 'Owns a bike', { '1': 'Yes', '0': 'No' }),
        stored('x3', 'Owns a boat', { '1': 'Yes', '0': 'No' }),
        stored('wt2', 'Raked weight'),
      ],
      'wt2',
      'Raked weight',
      'x1',
      'x2',
    ],
  ])('%s', async (_name, names, columns, weight, weightLabel, x, y) => {
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: names,
      options: [],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({
      active_weight_column: weight,
      weight_columns: [weight],
      columns,
    });
    const [, body] = await createChartAfterMetadata('Venn');
    expect(body).toMatchObject({ x, y, weight_column: weight });
    expect(screen.getAllByText(weightLabel).length).toBeGreaterThan(0);
    expect(screen.queryByText(weight)).toBeNull();
    expect(screen.queryByText('region')).toBeNull();
  });

  it('shows question labels rather than names in the pickers', async () => {
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: ['s1', 's2', 's3'],
      options: [
        { name: 's1', label: 'Seen the advert?', numeric: false },
        { name: 's2', label: 'Bought it?', numeric: false },
        { name: 's3', label: 'Recommend it?', numeric: false },
      ],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({
      active_weight_column: null,
      weight_columns: [],
      columns: [
        stored('s1', 'Seen the advert?', { '1': 'Yes', '0': 'No' }),
        stored('s2', 'Bought it?', { '1': 'Yes', '0': 'No' }),
        stored('s3', 'Recommend it?', { '1': 'Yes', '0': 'No' }),
      ],
    });
    await createChartAfterMetadata('Venn');
    expect(screen.getAllByText('Seen the advert?').length).toBeGreaterThan(0);
    expect(screen.queryByText('s1')).toBeNull();
  });
});

async function createChartAfterMetadata(menu: string) {
  render(
    <ChartBuilderDialog chartMenuName={menu}>
      <button>open</button>
    </ChartBuilderDialog>
  );
  await waitFor(() => expect(mockMetadata).toHaveBeenCalled());
  await new Promise(resolve => setTimeout(resolve, 0));
  fireEvent.click(screen.getByText('open'));
  fireEvent.click(await screen.findByText('Create chart'));
  await waitFor(() => expect(mockChartData).toHaveBeenCalled());
  return mockChartData.mock.calls[0];
}

describe('chart builder without a dataset', () => {
  it('asks for a dataset instead of building', async () => {
    mockWorkspace.mockReturnValue({
      datasetId: null,
      columns: [],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    render(
      <ChartBuilderDialog chartMenuName="Venn">
        <button>open</button>
      </ChartBuilderDialog>
    );
    fireEvent.click(screen.getByText('open'));
    fireEvent.click(await screen.findByText('Create chart'));
    expect(await screen.findByText('Open a dataset first')).toBeTruthy();
    expect(mockChartData).not.toHaveBeenCalled();
  });
});

describe('palm and parallel builders send attribute columns', () => {
  it.each([
    ['Palm', 'palm'],
    ['Parallel Coordinates', 'parallel'],
  ])('%s posts the brand, first attribute, and extra attributes', async (menu, kind) => {
    mockChartData.mockResolvedValue({
      chart: { kind, title: 't', attributes: ['Price', 'Quality'], trees: [], series: [] },
      n_rows_filtered: 4,
      run_id: 'run-chart-1',
      report: { meta: { title: 't' }, chart: { kind, title: 't' } },
    });
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: ['brand', 'price', 'quality', 'service'],
      options: [
        { name: 'brand', label: 'Brand', numeric: false },
        { name: 'price', label: 'Price', numeric: true },
        { name: 'quality', label: 'Quality', numeric: true },
        { name: 'service', label: 'Service', numeric: true },
      ],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({ active_weight_column: null, weight_columns: [], columns: [] });
    const [, body] = await createChartAfterMetadata(menu);
    expect(body).toMatchObject({
      kind,
      x: 'brand',
      y: 'price',
      attribute_columns: ['quality'],
      persist: true,
    });
    expect(mockNoteRun).toHaveBeenCalledWith({
      op: 'chart_builder',
      runId: 'run-chart-1',
      datasetId: '11111111-1111-4111-8111-111111111111',
    });
  });

  it('defaults the first attribute to a numeric column, not a categorical', async () => {
    mockChartData.mockResolvedValue({
      chart: {
        kind: 'palm',
        title: 'Palms',
        attributes: ['Satisfaction', 'Trust'],
        trees: [{ name: 'North', stem: 1, values: [1, 2] }],
      },
      n_rows_filtered: 3,
    });
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: ['region', 'gender', 'satisfaction', 'trust', 'value'],
      options: [
        { name: 'region', label: 'Region', numeric: false },
        { name: 'gender', label: 'Gender', numeric: false },
        { name: 'satisfaction', label: 'Satisfaction', numeric: true },
        { name: 'trust', label: 'Trust', numeric: true },
        { name: 'value', label: 'Value for money', numeric: true },
      ],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({ active_weight_column: null, weight_columns: [], columns: [] });
    const [, body] = await createChartAfterMetadata('Palm');
    expect(body).toMatchObject({
      kind: 'palm',
      x: 'region',
      y: 'satisfaction',
      persist: true,
    });
    expect(body.y).not.toBe('gender');
  });

  it('shows the chart in the dialog when persist did not return a run id', async () => {
    mockChartData.mockResolvedValue({
      chart: {
        kind: 'palm',
        title: 'Visible palm',
        attributes: ['A', 'B'],
        trees: [{ name: 'X', stem: 2, values: [1, 2] }],
      },
      n_rows_filtered: 2,
    });
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: ['brand', 'a', 'b'],
      options: [
        { name: 'brand', label: 'Brand', numeric: false },
        { name: 'a', label: 'A', numeric: true },
        { name: 'b', label: 'B', numeric: true },
      ],
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({ active_weight_column: null, weight_columns: [], columns: [] });
    await createChartAfterMetadata('Palm');
    expect(mockNoteRun).not.toHaveBeenCalled();
    expect(await screen.findByTestId('chart-builder-preview')).toBeTruthy();
    expect(screen.getByTestId('report-chart-stub').textContent).toContain('palm');
  });
});

describe('TEN-170 Sankey builder', () => {
  const coffeeNames = [
    'resp_id',
    'region',
    'gender',
    'age_band',
    'aware_brewco',
    'usage_brewco',
    'sat_brewco',
    'trust_brewco',
    'design_weight',
  ];
  const coffeeColumns = [
    { name: 'resp_id', label: 'Respondent ID', n_unique: 800, missing_count: 0 },
    {
      name: 'region',
      label: 'Region',
      n_unique: 5,
      missing_count: 0,
      value_labels: { '1': 'North', '2': 'South' },
    },
    {
      name: 'gender',
      label: 'Gender',
      n_unique: 2,
      missing_count: 0,
      value_labels: { '1': 'Male', '2': 'Female' },
    },
    {
      name: 'age_band',
      label: 'Age band',
      n_unique: 3,
      missing_count: 0,
      value_labels: { '1': '18-34', '2': '35-54', '3': '55+' },
    },
    {
      name: 'aware_brewco',
      label: 'Have you heard of Brew & Co?',
      n_unique: 2,
      missing_count: 0,
      value_labels: { '0': 'No', '1': 'Yes' },
    },
    {
      name: 'usage_brewco',
      label: 'How often do you visit Brew & Co?',
      n_unique: 5,
      missing_count: 197,
      value_labels: { '1': 'Never', '5': 'Daily' },
    },
    {
      name: 'sat_brewco',
      label: 'How satisfied are you with Brew & Co overall?',
      n_unique: 5,
      missing_count: 300,
      value_labels: { '1': 'Very dissatisfied', '5': 'Very satisfied' },
    },
    {
      name: 'trust_brewco',
      label: 'Brew & Co is a brand I trust',
      n_unique: 5,
      missing_count: 197,
      value_labels: { '1': 'Strongly disagree', '5': 'Strongly agree' },
    },
    {
      name: 'design_weight',
      label: 'Design weight',
      n_unique: 30,
      missing_count: 0,
      role: 'weight',
    },
  ];

  beforeEach(() => {
    mockChartData.mockResolvedValue({
      chart: {
        kind: 'sankey',
        title: 'Visit → Satisfaction',
        nodes: [
          { id: 's:Weekly', name: 'Weekly' },
          { id: 't:Satisfied', name: 'Satisfied' },
        ],
        links: [{ source: 's:Weekly', target: 't:Satisfied', value: 12 }],
        source_label: 'How often do you visit Brew & Co?',
        target_label: 'How satisfied are you with Brew & Co overall?',
        weighting: 'weighted',
      },
      n_rows_filtered: 500,
      run_id: 'run-sankey-1',
      report: { meta: { title: 'Visit → Satisfaction' }, chart: { kind: 'sankey' } },
    });
    mockWorkspace.mockReturnValue({
      datasetId: '11111111-1111-4111-8111-111111111111',
      columns: coffeeNames,
      options: coffeeColumns.map(column => ({
        name: column.name,
        label: column.label,
        numeric: false,
      })),
      schema: coffeeColumns,
      loadingColumns: false,
      tab: undefined,
      tabName: undefined,
    });
    mockMetadata.mockResolvedValue({
      active_weight_column: 'design_weight',
      weight_columns: ['design_weight'],
      columns: coffeeColumns,
    });
  });

  it('starts on visit frequency to satisfaction and sends the project weight', async () => {
    const [, body] = await createChartAfterMetadata('Sankey');
    expect(body).toMatchObject({
      kind: 'sankey',
      x: 'usage_brewco',
      y: 'sat_brewco',
      weight_column: 'design_weight',
    });
    expect(body.x).not.toBe('region');
    expect(body.y).not.toBe('gender');
  });

  it('shows the Sankey after Create, even when the run is saved', async () => {
    await createChartAfterMetadata('Sankey');
    expect(await screen.findByTestId('chart-builder-preview')).toBeTruthy();
    expect(screen.getByTestId('report-chart-stub').textContent).toContain('sankey');
  });

  it('does not create the chart before the project weight has loaded', async () => {
    let resolveMeta: (value: unknown) => void = () => undefined;
    mockMetadata.mockReturnValue(
      new Promise(resolve => {
        resolveMeta = resolve;
      })
    );
    render(
      <ChartBuilderDialog chartMenuName="Sankey">
        <button>open</button>
      </ChartBuilderDialog>
    );
    fireEvent.click(screen.getByText('open'));
    fireEvent.click(await screen.findByText('Create chart'));
    expect(mockChartData).not.toHaveBeenCalled();
    resolveMeta({
      active_weight_column: 'design_weight',
      weight_columns: ['design_weight'],
      columns: coffeeColumns,
    });
    await waitFor(() => expect(mockMetadata).toHaveBeenCalled());
    fireEvent.click(await screen.findByText('Create chart'));
    await waitFor(() => expect(mockChartData).toHaveBeenCalled());
    expect(mockChartData.mock.calls[0][1]).toMatchObject({ weight_column: 'design_weight' });
  });
});
