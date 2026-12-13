/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DriversDialog } from './agency-dialogs';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import { getDialogInitialBody } from '@/configs/analysis-config/menu-registry';

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-test',
    columns: ['outcome', 'driver_a'],
    options: [
      { name: 'outcome', label: 'Outcome' },
      { name: 'driver_a', label: 'Driver A' },
    ],
    loadingColumns: false,
  }),
}));

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      techniques: { run: jest.fn() },
      get: jest.fn().mockResolvedValue({ columns: [] }),
    },
  },
}));

describe('TEN-166 driver menu dialog presets method', () => {
  beforeEach(() => {
    useAnalysisSetupStore.setState({
      setupOp: null,
      setupInitialBody: null,
      dialogName: null,
      dialogNonce: 0,
      unavailableName: null,
      unavailableKind: null,
      commandPaletteOpen: false,
      workspaceDatasetId: 'ds-test',
      lastRun: null,
    });
  });

  it.each([
    ['Shapley Drivers', 'shapley', 'Shapley'],
    ['Jaccard Drivers', 'jaccard', 'Jaccard'],
    ['Hierarchical Bayes Drivers', 'hb', 'Hierarchical Bayes'],
  ] as const)('%s opens with %s selected', async (menuName, method, label) => {
    useAnalysisSetupStore.getState().openDialog(menuName, getDialogInitialBody(menuName));
    expect(useAnalysisSetupStore.getState().setupInitialBody).toEqual({ method });

    render(
      <DriversDialog>
        <button type="button">Open</button>
      </DriversDialog>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: new RegExp(label) })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
  });
});
