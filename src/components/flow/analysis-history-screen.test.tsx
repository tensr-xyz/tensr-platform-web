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
});
