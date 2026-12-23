/**
 * @jest-environment jsdom
 *
 * TEN-182 C1, QA 21 Dec: the purchase-intent picker listed every column, left
 * the real intent questions at the bottom, preselected nothing, had no search,
 * and left Run enabled with none selected.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { CalibratedPurchaseIntentDialog } from './agency-dialogs';
import { apiClient } from '@/lib/api-client';
import { fetchDatasetMetadataDocument } from '@/lib/dataset-metadata';

const intent = {
  '1': 'Definitely would not buy',
  '2': 'Probably would not buy',
  '3': 'Might or might not buy',
  '4': 'Probably would buy',
  '5': 'Definitely would buy',
};

const rating = {
  '1': 'Very poor',
  '2': 'Poor',
  '3': 'Fair',
  '4': 'Good',
  '5': 'Excellent',
};

const columns = [
  'segment',
  'weight',
  'md_t1_best',
  'drv_taste',
  'pi_offer_north',
  'pi_offer_south',
];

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
    columns,
    options: columns.map(name => ({ name, label: name, numeric: true })),
    loadingColumns: false,
    tabName: 'Choice',
  }),
}));

jest.mock('@/lib/dataset-metadata', () => ({
  fetchDatasetMetadataDocument: jest.fn(),
}));

jest.mock('@/lib/survey-technique-report', () => ({
  isTechniqueRun: () => false,
  openSurveyTechniqueReport: jest.fn(),
  techniqueRun: (payload: unknown) => payload,
}));

const run = apiClient.datasets.techniques.run as jest.Mock;
const metadata = fetchDatasetMetadataDocument as jest.Mock;

function openDialog() {
  render(
    <CalibratedPurchaseIntentDialog>
      <button type="button">Open</button>
    </CalibratedPurchaseIntentDialog>
  );
  fireEvent.click(screen.getByText('Open'));
}

describe('Calibrated purchase intent dialog', () => {
  beforeEach(() => {
    run.mockReset();
    run.mockResolvedValue({
      categories: Object.entries(intent).map(([category, label], index) => ({
        category,
        label,
        n: [37, 105, 116, 74, 68][index],
        factor: [0, 5, 10, 25, 75][index],
      })),
    });
    metadata.mockReset();
    metadata.mockResolvedValue({
      column_metadata: {
        segment: {
          label: 'Shopper segment',
          type: 'categorical',
          value_labels: { '1': 'Mainstream', '2': 'Premium' },
        },
        weight: { label: 'Weight', type: 'numeric', role: 'weight', column_kind: 'weight' },
        md_t1_best: {
          label: 'MaxDiff task 1 best',
          type: 'categorical',
          value_labels: {
            '1': 'Price',
            '2': 'Taste',
            '3': 'Health',
            '4': 'Convenience',
            '5': 'Brand trust',
            '6': 'Packaging',
            '7': 'Availability',
            '8': 'Sustainability',
          },
        },
        drv_taste: {
          label: 'How would you rate the taste?',
          type: 'numeric',
          value_labels: rating,
        },
        pi_offer_north: {
          label: 'How likely would you be to buy Offer North?',
          type: 'numeric',
          value_labels: intent,
        },
        pi_offer_south: {
          label: 'How likely would you be to buy Offer South?',
          type: 'numeric',
          value_labels: intent,
        },
      },
    });
  });

  it('lists intent scales, leaves other questions out, and preselects them', async () => {
    openDialog();
    expect(await screen.findByText('How likely would you be to buy Offer North?')).toBeTruthy();
    expect(screen.getByText('How likely would you be to buy Offer South?')).toBeTruthy();
    expect(screen.queryByText('Weight')).toBeNull();
    expect(screen.queryByText('Shopper segment')).toBeNull();
    expect(screen.queryByText('MaxDiff task 1 best')).toBeNull();
    expect(screen.queryByText('How would you rate the taste?')).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Offer North/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Offer South/ })).toBeChecked();
  });

  it('searches the intent questions and keeps Run off when none are selected', async () => {
    openDialog();
    const search = await screen.findByPlaceholderText('Search questions');
    fireEvent.change(search, { target: { value: 'Offer South' } });
    expect(screen.getByText('How likely would you be to buy Offer South?')).toBeTruthy();
    expect(screen.queryByText('How likely would you be to buy Offer North?')).toBeNull();

    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Offer North/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Offer South/ }));
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });

  it('shows the weights grid for the preselected question before Run', async () => {
    openDialog();
    await waitFor(() => {
      expect(run).toHaveBeenCalledWith('ds-choice', 'calibrated-purchase-intent/categories', {
        column: 'pi_offer_north',
      });
    });
    expect(await screen.findByText('How much each answer counts · 0 to 100')).toBeTruthy();
    expect(screen.getByText('Definitely would buy')).toBeTruthy();
    expect(run.mock.calls.some(call => call[1] === 'calibrated-purchase-intent')).toBe(false);
  });
});
