import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { StandoutStatsDialog } from './standout-stats-dialog';
import { useTabsStore, ViewType } from '@/stores/tabs-store';

const runDatasetAnalysis = jest.fn();

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-standout',
    tabName: 'Harbour file',
  }),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useDatasetAudiences: () => ({
    isPending: false,
    data: {
      audiences: [
        {
          name: 'harbour_clinicians',
          label: 'Harbour clinicians',
          filter: { combine: 'and', filters: [{ column: 'role', op: 'eq', value: 'clinician' }] },
        },
      ],
    },
  }),
}));

jest.mock('@/lib/workspace-analysis', () => ({
  runDatasetAnalysis: (...args: unknown[]) => runDatasetAnalysis(...args),
}));

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('Standout stats dialog', () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  beforeEach(() => {
    runDatasetAnalysis.mockReset();
    useTabsStore.setState({ tabs: [], activeTabId: null });
  });

  it('keeps Run off until an audience is picked, then runs that audience', async () => {
    runDatasetAnalysis.mockResolvedValue({
      run_id: 'run-standout',
      result: {
        analysis_type: 'standout_stats',
        audience_label: 'Harbour clinicians',
        themes: [{ theme: 'Care', stats: [{ label: 'Would recommend', index: 180 }] }],
        lead: 'Harbour clinicians stand out on Would recommend.',
      },
      report: {
        meta: { title: 'Standout stats', analysis_key: 'standout_stats' },
        summary: 'Harbour clinicians stand out on Would recommend.',
        tables: [],
      },
    });

    render(
      wrap(
        <StandoutStatsDialog>
          <button type="button">Standout stats</button>
        </StandoutStatsDialog>
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Standout stats' }));
    const run = await screen.findByRole('button', { name: 'Run' });
    expect(run).toBeDisabled();

    fireEvent.click(screen.getByRole('combobox', { name: 'Audience' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Harbour clinicians' }));
    expect(run).not.toBeDisabled();
    fireEvent.click(run);

    await waitFor(() => {
      expect(runDatasetAnalysis).toHaveBeenCalledWith('ds-standout', 'standout_stats', {
        audience_filter: {
          combine: 'and',
          filters: [{ column: 'role', op: 'eq', value: 'clinician' }],
        },
        audience_label: 'Harbour clinicians',
        audience_matched: true,
      });
    });

    const tab = useTabsStore.getState().tabs.find(item => item.type === ViewType.ANALYSIS_RESULT);
    expect(tab?.data?.analysisOp).toBe('standout_stats');
    expect(tab?.data?.analysisResult).toEqual(
      expect.objectContaining({ audience_label: 'Harbour clinicians' })
    );
  });
});
