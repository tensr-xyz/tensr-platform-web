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
