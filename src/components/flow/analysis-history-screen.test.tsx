import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AnalysisHistoryScreen } from './analysis-history-screen';

jest.mock('@/lib/analysis-runs', () => ({
  listDatasetAnalysisRuns: jest.fn(async () => [
    {
      id: 'r1',
      dataset_id: 'd1',
      op: 'banner_table',
      created_at: '2026-12-11T12:00:00Z',
      title: 'Satisfaction by region',
      status: 'complete',
    },
    {
      id: 'r2',
      dataset_id: 'd1',
      op: 'anova_oneway',
      created_at: '2026-12-11T11:00:00Z',
      title: 'Spend by age',
      status: 'complete',
    },
    {
      id: 'r3',
      dataset_id: 'd1',
      op: 'drivers',
      created_at: '2026-12-10T10:00:00Z',
      title: 'What drives satisfaction?',
      status: 'outdated',
    },
  ]),
  formatRunLabel: (run: { title?: string }) => run.title || 'Run',
  fetchAnalysisRun: jest.fn(async (id: string) => ({
    id,
    dataset_id: 'd1',
    op: 'banner_table',
    created_at: '2026-12-11T12:00:00Z',
    title: 'Satisfaction by region',
    report: { summary: 'ok', meta: { title: 'Satisfaction by region' }, tables: [] },
    result: {},
    body: {},
    provenance: {},
  })),
  openStoredAnalysisRun: jest.fn(async () => undefined),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
}));

describe('AnalysisHistoryScreen', () => {
  it('lists three runs and opens one', async () => {
    const { openStoredAnalysisRun } = jest.requireMock('@/lib/analysis-runs') as {
      openStoredAnalysisRun: jest.Mock;
    };
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    await waitFor(() => expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(3));
    expect(screen.getByText('Satisfaction by region')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]!);
    await waitFor(() => expect(openStoredAnalysisRun).toHaveBeenCalled());
  });

  it('filters the list by search text', async () => {
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    await waitFor(() => expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(3));
    fireEvent.change(screen.getByLabelText('Search runs'), {
      target: { value: 'drives' },
    });
    await waitFor(() => expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(1));
    expect(screen.getByText('What drives satisfaction?')).toBeInTheDocument();
  });

  it('shows empty state when there are no runs', async () => {
    const { listDatasetAnalysisRuns } = jest.requireMock('@/lib/analysis-runs') as {
      listDatasetAnalysisRuns: jest.Mock;
    };
    listDatasetAnalysisRuns.mockResolvedValueOnce([]);
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    await waitFor(() => expect(screen.getByText('No analyses yet')).toBeInTheDocument());
  });

  it('keeps the loaded rows when the parent passes a new files array', async () => {
    const { rerender } = render(
      <AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />
    );
    await waitFor(() => expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(3));
    rerender(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(3);
    expect(screen.getByText('Satisfaction by region')).toBeInTheDocument();
    expect(document.querySelector('.animate-pulse, [data-slot="skeleton"]')).toBeNull();
  });

  it('names a crosstab row with its table number and question', async () => {
    const { listDatasetAnalysisRuns } = jest.requireMock('@/lib/analysis-runs') as {
      listDatasetAnalysisRuns: jest.Mock;
    };
    listDatasetAnalysisRuns.mockResolvedValueOnce([
      {
        id: 'r-banner',
        dataset_id: 'd1',
        op: 'banner_table',
        created_at: '2026-12-17T21:40:00Z',
        title: 'Custom Tables',
        status: 'complete',
      },
    ]);
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/tables')) {
        return {
          specs: [
            {
              spec_id: 's1',
              table_number: 1,
              label: 'How satisfied are you with the coffee? by Region',
            },
          ],
        };
      }
      return {};
    });
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    await waitFor(() =>
      expect(
        screen.getByText('T1 · How satisfied are you with the coffee? by Region')
      ).toBeInTheDocument()
    );
    expect(screen.queryByText('Custom Tables')).not.toBeInTheDocument();
  });

  it('shows the run list without waiting for each table body', async () => {
    const { listDatasetAnalysisRuns, fetchAnalysisRun } = jest.requireMock(
      '@/lib/analysis-runs'
    ) as {
      listDatasetAnalysisRuns: jest.Mock;
      fetchAnalysisRun: jest.Mock;
    };
    let release: (rows: unknown) => void = () => undefined;
    const pendingRows = [
      {
        id: 'r-slow',
        dataset_id: 'd1',
        op: 'banner_table',
        created_at: '2026-12-17T21:40:00Z',
        title: 'Custom Tables',
        status: 'complete',
      },
      {
        id: 'r-slow-2',
        dataset_id: 'd1',
        op: 'banner_table',
        created_at: '2026-12-17T21:41:00Z',
        title: 'Custom Tables',
        status: 'complete',
      },
    ];
    listDatasetAnalysisRuns.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          release = resolve;
        })
    );
    fetchAnalysisRun.mockImplementation(() => new Promise(() => undefined));
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/tables')) {
        return {
          specs: [
            { spec_id: 's1', table_number: 1, label: 'Satisfaction by Region' },
            { spec_id: 's2', table_number: 2, label: 'Awareness by Age' },
          ],
        };
      }
      return {};
    });
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    expect(screen.getByText('Loading history')).toBeInTheDocument();
    release(pendingRows);
    await waitFor(() => expect(screen.getAllByTestId('analysis-history-row')).toHaveLength(2));
    expect(screen.queryByText('Loading history')).not.toBeInTheDocument();
  });

  it('names each Custom Tables row when several tables share that catalog title', async () => {
    const { listDatasetAnalysisRuns, fetchAnalysisRun } = jest.requireMock(
      '@/lib/analysis-runs'
    ) as {
      listDatasetAnalysisRuns: jest.Mock;
      fetchAnalysisRun: jest.Mock;
    };
    listDatasetAnalysisRuns.mockResolvedValueOnce([
      {
        id: 'r-t1',
        dataset_id: 'd1',
        op: 'banner_table',
        created_at: '2026-12-17T21:40:00Z',
        title: 'Custom Tables',
        status: 'complete',
      },
      {
        id: 'r-t2',
        dataset_id: 'd1',
        op: 'banner_table',
        created_at: '2026-12-17T21:41:00Z',
        title: 'Custom Tables',
        status: 'complete',
      },
    ]);
    fetchAnalysisRun.mockImplementation(async (id: string) => ({
      id,
      dataset_id: 'd1',
      op: 'banner_table',
      created_at: '2026-12-17T21:40:00Z',
      title: 'Custom Tables',
      report: { summary: 'ok', meta: { title: 'Custom Tables' }, tables: [] },
      result: {},
      body:
        id === 'r-t2'
          ? { stubs: [{ column: 'aware' }], banner: [{ column: 'age' }] }
          : { stubs: [{ column: 'sat' }], banner: [{ column: 'region' }] },
      provenance: {},
    }));
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/tables')) {
        return {
          specs: [
            {
              spec_id: 's1',
              table_number: 1,
              label: 'How satisfied are you with the coffee? by Region',
              definition: { stub_key: '["sat"]', banners: ['{"column":"region"}'] },
            },
            {
              spec_id: 's2',
              table_number: 2,
              label: 'Have you heard of this coffee? by Age',
              definition: { stub_key: '["aware"]', banners: ['{"column":"age"}'] },
            },
          ],
        };
      }
      return {};
    });
    render(<AnalysisHistoryScreen projectId="p1" files={[{ id: 'd1', name: 'Coffee' }]} ready />);
    await waitFor(() =>
      expect(
        screen.getByText('T1 · How satisfied are you with the coffee? by Region')
      ).toBeInTheDocument()
    );
    expect(screen.getByText('T2 · Have you heard of this coffee? by Age')).toBeInTheDocument();
    expect(screen.queryByText('Custom Tables')).not.toBeInTheDocument();
  });
});
