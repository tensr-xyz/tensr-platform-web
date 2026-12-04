import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { projectQueryKeys } from '@/lib/project-query-cache';
import { WeightPanel } from './weight-modal';
import { CodingReview } from './coding-review';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

function mount(client: QueryClient, datasetId: string) {
  return render(
    <QueryClientProvider client={client}>
      <WeightPanel datasetId={datasetId} datasets={[]} onClose={() => {}} />
    </QueryClientProvider>
  );
}

const metadataReads = () =>
  flowJson.mock.calls.map(call => String(call[0])).filter(path => path.endsWith('/metadata'));

describe('the weight panel reads columns through the shared cache', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string) =>
      path.endsWith('/metadata') ? { columns: [], weight_columns: [] } : {}
    );
  });

  it.each([
    ['f-one', 'Region'],
    ['f-two', 'Age band'],
    ['f-three', 'Store format'],
  ])('opens on file %s with no metadata request when its columns are fresh', async (id, label) => {
    const client = new QueryClient();
    client.setQueryData(projectQueryKeys.columns(id), {
      columns: [{ name: 'g', label, measure: 'nominal' }],
      weight_columns: [],
    });
    mount(client, id);
    await screen.findByText(/Starts from equal weights/);
    expect(metadataReads()).toEqual([]);
  });

  it('reads a cold file once and not again when the panel reopens', async () => {
    const client = new QueryClient();
    const first = mount(client, 'f-cold');
    await screen.findByText(/Starts from equal weights/);
    first.unmount();
    mount(client, 'f-cold');
    await screen.findByText(/Starts from equal weights/);
    expect(metadataReads()).toEqual(['/datasets/f-cold/metadata']);
  });

  it.each([
    ['the same file', 'f-same', 'f-same'],
    ['a derived file', 'f-base', 'f-derived'],
  ])('drops the cached columns once a weight is saved (%s)', async (_name, from, to) => {
    const client = new QueryClient();
    flowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/metadata')) {
        return {
          columns: [{ name: 'a', label: 'A' }],
          weight_columns: [],
          weight_vector: { needs_refresh: true, diagnostics: { targets: { a: { '1': 50 } } } },
        };
      }
      if (path.endsWith('/explore/column_frequencies')) {
        return {
          total_count: 10,
          frequencies: [
            { value: '1', count: 5, percentage: 0.5 },
            { value: '2', count: 5, percentage: 0.5 },
          ],
        };
      }
      if (path.endsWith('/weights/rake')) {
        return { ok: true, cells: [], derived_dataset_id: to, original_filename: 'weighted.sav' };
      }
      return {};
    });
    render(
      <QueryClientProvider client={client}>
        <WeightPanel datasetId={from} datasets={[]} onClose={() => {}} rerake />
      </QueryClientProvider>
    );
    const save = await screen.findByRole('button', { name: 'Save as new weight' });
    await waitFor(() => expect(save).not.toBeDisabled(), { timeout: 3000 });
    client.setQueryData(projectQueryKeys.columns(to), { columns: [] });
    await act(async () => {
      fireEvent.click(save);
    });
    await waitFor(() =>
      expect(client.getQueryState(projectQueryKeys.columns(to))?.isInvalidated).toBe(true)
    );
    expect(client.getQueryState(projectQueryKeys.columns(from))?.isInvalidated).toBe(true);
  });
});

describe('the coding review reads the code frame through the shared cache', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string) =>
      path.endsWith('/metadata')
        ? { column_metadata: {} }
        : { variable_names: ['txt', 'txt_codes'], rows: [], truncated: false }
    );
  });

  it.each([
    ['r-one', 'comment', 'comment_themes'],
    ['r-two', 'why', 'why_codes'],
    ['r-three', 'Q12_other', 'Q12_other_themes'],
  ])(
    'opens on file %s with no metadata request while its frame is fresh',
    async (id, text, code) => {
      const client = new QueryClient();
      client.setQueryData(projectQueryKeys.columns(id), {
        column_metadata: { [code]: { value_labels: { a: 'Price' } } },
      });
      render(
        <QueryClientProvider client={client}>
          <CodingReview datasetId={id} textColumn={text} codeColumn={code} onDone={() => {}} />
        </QueryClientProvider>
      );
      await waitFor(() =>
        expect(flowJson.mock.calls.some(call => String(call[0]).includes('/preview'))).toBe(true)
      );
      expect(metadataReads()).toEqual([]);
    }
  );

  it('reads the frame again once the cached columns were dropped by a frame edit', async () => {
    const client = new QueryClient();
    client.setQueryData(projectQueryKeys.columns('r-edit'), { column_metadata: {} });
    await client.invalidateQueries({ queryKey: projectQueryKeys.columns('r-edit') });
    render(
      <QueryClientProvider client={client}>
        <CodingReview datasetId="r-edit" textColumn="t" codeColumn="t_codes" onDone={() => {}} />
      </QueryClientProvider>
    );
    await waitFor(() => expect(metadataReads()).toEqual(['/datasets/r-edit/metadata']));
  });
});
