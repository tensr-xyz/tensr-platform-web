/** TEN-303 C9: Use newer must switch Tables onto the interview-code file. */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InterviewCodeVariablesPanel } from './interview-code-variables-panel';
import { TablesBuilder } from './survey-screens';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

describe('Interview code variables switch Tables (TEN-303 C9)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('offers Use newer when the prepare is not the file Tables is showing', async () => {
    const onUseNewer = jest.fn();
    flowJson.mockResolvedValue({
      linked_respondent_count: 10,
      variables: [{ label: 'Bill clarity (interview)', name: 'int_bill_clarity' }],
      dataset_id: 'ds-interview-codes',
      usable_on_active: false,
    });
    render(
      <InterviewCodeVariablesPanel
        projectId="proj-1"
        activeDatasetId="ds-raked"
        onUseNewer={onUseNewer}
      />
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Use newer$/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /^Use newer$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
    expect(onUseNewer).toHaveBeenCalledWith('ds-interview-codes');
  });

  it('asks Tables to open the prepare after Use newer', async () => {
    const onAdopted = jest.fn();
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('interview-code-variables')) {
        return Promise.resolve({
          linked_respondent_count: 2,
          variables: [{ label: 'Bill clarity (interview)', name: 'int_bill_clarity' }],
          dataset_id: 'ds-interview-codes',
          usable_on_active: false,
        });
      }
      return Promise.resolve({});
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TablesBuilder datasetId="ds-raked" projectId="proj-1" ready onAdopted={onAdopted} />
      </QueryClientProvider>
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Use newer$/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: /^Use newer$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Switch to newer/i }));
    await waitFor(() => expect(onAdopted).toHaveBeenCalledWith('ds-interview-codes'));
  });
});
