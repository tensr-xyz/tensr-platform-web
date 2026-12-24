/** TEN-163 C9: Question settings lets a user change an answer code and confirms the remap. */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QuestionSettingsDrawer } from './question-settings-drawer';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  saveFailureMessage: (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback,
}));

jest.mock('@/lib/dataset-version-undo', () => ({
  showDatasetVersionUndoToast: jest.fn(),
}));

const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

function renderDrawer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <QuestionSettingsDrawer
        datasetId="ds-region"
        projectId="proj-1"
        question={{
          key: 'region',
          label: 'Region',
          kind: 'single',
          columns: ['region'],
          measureColumn: 'region',
        }}
        itemLabels={[]}
        otherSets={[]}
        onClose={() => undefined}
      />
    </QueryClientProvider>
  );
}

describe('Question settings answer codes (TEN-163 C9)', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('/values')) {
        return Promise.resolve({
          values: ['1', '2'],
          counts: { '1': 10, '2': 12 },
          value_labels: { '1': 'North', '2': 'South' },
          flagged_missing: [],
        });
      }
      if (String(path).includes('/treat-as-wave')) {
        return Promise.resolve({ treat_as_wave: false });
      }
      if (String(path).includes('/value-attributes')) {
        return Promise.resolve({
          dry_run: true,
          changes: [{ field: 'code', before: '2', after: '20' }],
          will_remap: { audiences: ['South'], tables: ['South only'] },
          unmatched: [],
        });
      }
      return Promise.resolve({});
    });
  });

  it('lets the user change a code and lists what will be remapped before saving', async () => {
    renderDrawer();
    const code = await screen.findByLabelText('Code for answer 2');
    fireEvent.change(code, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Confirm code remap' })).toBeInTheDocument();
    });
    expect(screen.getByText('Audience · South')).toBeInTheDocument();
    expect(screen.getByText('Table · South only')).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      '/datasets/ds-region/columns/region/value-attributes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          labels: {},
          missing: [],
          not_missing: [],
          codes: { '2': '20' },
          apply: false,
        }),
      })
    );
  });
});
