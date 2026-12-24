/**
 * @jest-environment jsdom
 *
 * TEN-182 C1, QA 17 Dec 18:40: the purchase-intent picker listed Weight and
 * Shopper segment, and the weights grid appeared only after the first Run click.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { CalibratedPurchaseIntentDialog } from './agency-dialogs';
import { apiClient } from '@/lib/api-client';

const five = {
  '1': 'Definitely would not buy',
  '2': 'Probably would not buy',
  '3': 'Might or might not buy',
  '4': 'Probably would buy',
  '5': 'Definitely would buy',
};

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      techniques: { run: jest.fn() },
    },
  },
}));

jest.mock('@/hooks/use-workspace-dataset', () => ({
  useWorkspaceDataset: () => ({
    datasetId: 'ds-choice',
    columns: ['pi_concept_A', 'segment', 'weight', 'md_t1_best'],
    options: [
      {
        name: 'pi_concept_A',
        label: 'How likely would you be to buy Concept A?',
        numeric: true,
        valueLabelCount: 0,
      },
      { name: 'segment', label: 'Shopper segment', numeric: false, valueLabelCount: 0 },
      { name: 'weight', label: 'Weight', numeric: true, valueLabelCount: 0 },
      { name: 'md_t1_best', label: 'MaxDiff task 1 best', numeric: false, valueLabelCount: 0 },
    ],
    loadingColumns: false,
    tabName: 'Choice',
  }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({
    columns: [
      {
        name: 'pi_concept_A',
        label: 'How likely would you be to buy Concept A?',
        type: 'numeric',
        value_labels: five,
      },
      {
        name: 'segment',
        label: 'Shopper segment',
        type: 'categorical',
        value_labels: { '1': 'Value', '2': 'Premium', '3': 'Mixed' },
      },
      { name: 'weight', label: 'Weight', type: 'numeric' },
      {
        name: 'md_t1_best',
        label: 'MaxDiff task 1 best',
        type: 'categorical',
        value_labels: { '1': 'A', '2': 'B', '3': 'C', '4': 'D' },
      },
    ],
  })),
}));

jest.mock('@/lib/survey-technique-report', () => ({
  isTechniqueRun: () => false,
  openSurveyTechniqueReport: jest.fn(),
  techniqueRun: (payload: unknown) => payload,
}));

const run = apiClient.datasets.techniques.run as jest.Mock;

describe('Calibrated purchase intent dialog', () => {
  beforeEach(() => {
    run.mockReset();
    run.mockResolvedValue({
      categories: Object.entries(five).map(([category, label], index) => ({
        category,
        label,
        n: [37, 105, 116, 74, 68][index],
        factor: [0, 5, 10, 25, 75][index],
      })),
    });
  });

  it('lists the 5-point intent question and leaves out Weight', async () => {
    render(
      <CalibratedPurchaseIntentDialog>
        <button type="button">Open</button>
      </CalibratedPurchaseIntentDialog>
    );
    fireEvent.click(screen.getByText('Open'));
    expect(await screen.findByText('How likely would you be to buy Concept A?')).toBeTruthy();
    expect(screen.queryByText('Weight')).toBeNull();
    expect(screen.queryByText('Shopper segment')).toBeNull();
    expect(screen.queryByText('MaxDiff task 1 best')).toBeNull();
  });

  it('shows the weights grid when the question is ticked, before Run', async () => {
    render(
      <CalibratedPurchaseIntentDialog>
        <button type="button">Open</button>
      </CalibratedPurchaseIntentDialog>
    );
    fireEvent.click(screen.getByText('Open'));
    // The 5-point intent question is preselected, so the weights load before Run.
    expect(await screen.findByText('How likely would you be to buy Concept A?')).toBeTruthy();
    await waitFor(() => {
      expect(run).toHaveBeenCalledWith('ds-choice', 'calibrated-purchase-intent/categories', {
        column: 'pi_concept_A',
      });
    });
    expect(await screen.findByText('How much each answer counts · 0 to 100')).toBeTruthy();
    expect(screen.getByText('Definitely would buy')).toBeTruthy();
    expect(run.mock.calls.some(call => call[1] === 'calibrated-purchase-intent')).toBe(false);
  });
});
