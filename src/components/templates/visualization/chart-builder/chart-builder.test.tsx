import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChartBuilderDialog } from './index';

const mockWorkspace = jest.fn();
const mockChartData = jest.fn();
const mockMetadata = jest.fn();
const mockOpenTab = jest.fn();

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => mockWorkspace(),
}));
jest.mock('@/lib/open-analysis-result-tab', () => ({
  openAnalysisResultTab: (...args: unknown[]) => mockOpenTab(...args),
}));
jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      getMetadata: (...args: unknown[]) => mockMetadata(...args),
      chartData: (...args: unknown[]) => mockChartData(...args),
    },
  },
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
    });
    expect(screen.getByText('Brand / case')).toBeTruthy();
    expect(screen.getByText('More attributes')).toBeTruthy();
  });
});
