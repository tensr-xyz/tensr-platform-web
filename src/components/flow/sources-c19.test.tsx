/**
 * TEN-161 C19: after three changes, Sources can switch back to the original
 * upload in one click, and the later versions stay listed.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesScreen } from './sources-screen';

const push = jest.fn();
const flowJson = jest.fn(async () => ({}));
const onChanged = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'tok',
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useProjectContextDocs: () => ({ isPending: false, data: [] }),
}));

jest.mock('@/lib/upload-dataset', () => {
  const actual = jest.requireActual('@/lib/upload-dataset') as Record<string, unknown>;
  return {
    ...actual,
    pendingUploadPrep: jest.fn(async () => null),
  };
});

const datasets = [
  {
    dataset_id: 'upload-1',
    project_id: 'proj-1',
    original_filename: 'places.csv',
    producing_operation: 'upload',
    offer_switch_back: true,
    n_rows: 3,
  },
  {
    dataset_id: 'v1',
    project_id: 'proj-1',
    original_filename: 'places.csv',
    parent_dataset_id: 'upload-1',
    origin_dataset_id: 'upload-1',
    lineage_label: 'Recoded band1 · 25 Dec 01:00:00',
    producing_operation: 'recode',
    updated_at: '2026-12-25T01:00:00Z',
  },
  {
    dataset_id: 'v2',
    project_id: 'proj-1',
    original_filename: 'places.csv',
    parent_dataset_id: 'v1',
    origin_dataset_id: 'upload-1',
    lineage_label: 'Recoded band2 · 25 Dec 01:01:00',
    producing_operation: 'recode',
    updated_at: '2026-12-25T01:01:00Z',
  },
  {
    dataset_id: 'v3',
    project_id: 'proj-1',
    original_filename: 'places.csv',
    parent_dataset_id: 'v2',
    origin_dataset_id: 'upload-1',
    lineage_label: 'Recoded band3 · 25 Dec 01:02:00',
    producing_operation: 'recode',
    updated_at: '2026-12-25T01:02:00Z',
  },
];

describe('TEN-161 C19 original upload', () => {
  beforeEach(() => {
    push.mockReset();
    flowJson.mockClear();
    onChanged.mockReset();
  });

  it('switches back to the upload and still lists the three later versions', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SourcesScreen
          project={{ id: 'proj-1', name: 'Places', active_dataset_id: 'v3' } as never}
          datasets={datasets as never}
          onChanged={onChanged}
        />
      </QueryClientProvider>
    );

    expect(screen.getAllByText(/Recoded band3/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Older versions' }));
    expect(screen.getAllByText(/Recoded band2/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Recoded band1/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Switch back' }));
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ active_dataset_id: 'upload-1' }),
        })
      )
    );
    expect(screen.getAllByText(/Recoded band3/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Recoded band2/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Recoded band1/).length).toBeGreaterThan(0);
  });
});
