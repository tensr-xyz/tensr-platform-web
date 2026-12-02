import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { projectQueryKeys } from '@/lib/project-query-cache';
import { OverviewDeck } from './overview-deck';

jest.mock('@/lib/output-pptx', () => ({
  exportResultAsPptx: jest.fn(async () => undefined),
  appendResultToDeck: jest.fn(async () => undefined),
}));
jest.mock('@/components/flow/export-dialog', () => ({
  workbookFromRunDocument: jest.fn(async () => undefined),
}));
jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

function openDeck(client: QueryClient, datasetId: string) {
  return render(
    <QueryClientProvider client={client}>
      <OverviewDeck
        audience="Everyone"
        datasetId={datasetId}
        dataLabel="file.sav"
        onBuild={async () => undefined}
        onClose={() => undefined}
      />
    </QueryClientProvider>
  );
}

describe('dialogs reuse the file columns the screen already holds', () => {
  beforeEach(() => {
    flowJson.mockReset();
    flowJson.mockImplementation(async (path: string) =>
      String(path).includes('/values') ? { values: [], counts: {} } : {}
    );
  });

  it.each([
    ['d-one', 'Region'],
    ['d-two', 'Store format'],
    ['d-three', 'Age band'],
  ])('opens on file %s without asking for its metadata again', async (id, label) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(projectQueryKeys.columns(id), {
      columns: [{ name: 'g', label, measure: 'nominal' }],
      original_filename: 'file.sav',
    });
    openDeck(client, id);
    await screen.findByRole('button', { name: /Build/ });
    const paths = flowJson.mock.calls.map(call => String(call[0]));
    expect(paths.filter(path => path.includes('/metadata'))).toEqual([]);
  });

  it('reads metadata once when the cache is empty, and not again on reopen', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    flowJson.mockImplementation(async (path: string) =>
      String(path).includes('/metadata')
        ? { columns: [{ name: 'g', label: 'Group', measure: 'nominal' }] }
        : { values: [], counts: {} }
    );
    const first = openDeck(client, 'd-cold');
    await screen.findByRole('button', { name: /Build/ });
    first.unmount();
    openDeck(client, 'd-cold');
    await screen.findByRole('button', { name: /Build/ });
    const reads = flowJson.mock.calls.filter(call => String(call[0]).includes('/metadata'));
    expect(reads).toHaveLength(1);
  });
});
