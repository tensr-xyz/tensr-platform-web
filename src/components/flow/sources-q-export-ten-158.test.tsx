/**
 * TEN-158 C4: a Q Excel table export lands as Report tables on the open file.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesScreen } from './sources-screen';

const uploadDatasetFile = jest.fn();
const flowJson = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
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
    uploadDatasetFile: (...args: unknown[]) => uploadDatasetFile(...args),
    pendingUploadPrep: jest.fn(async () => null),
  };
});

jest.mock('@/lib/text-encoding', () => ({
  readFileHead: jest.fn(async () => new Uint8Array([0x50, 0x4b])),
  needsEncodingPicker: jest.fn(() => false),
  detectTextEncoding: jest.fn(() => 'utf-8'),
}));

jest.mock('@/components/flow/move-dataset', () => ({
  moveDatasetToProject: jest.fn(async () => undefined),
}));

describe('TEN-158 C4 Q Excel upload', () => {
  beforeEach(() => {
    uploadDatasetFile.mockReset();
    flowJson.mockReset();
    flowJson.mockResolvedValue({});
  });

  it('imports q_export.xlsx as tables on the open tracker, not as 1 respondent', async () => {
    uploadDatasetFile.mockResolvedValue({
      dataset_id: 'ds-q',
      n_rows: 1,
      n_cols: 3,
      import_note: {
        kind: 'structure',
        format: 'displayr_q_excel',
        headline: 'Read 1 table from your Displayr or Q export.',
        came_across: [],
        not_included: [],
      },
    });
    flowJson.mockImplementation(async (path: string) => {
      if (String(path).includes('/import/displayr-tables')) {
        return { ok: true, n_tables: 1, tables: [{ title: 'Awareness' }] };
      }
      return {};
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SourcesScreen
          project={{ id: 'proj-c4', name: 'TEN-158 C4', active_dataset_id: 'ds-tracker' } as never}
          datasets={[
            {
              dataset_id: 'ds-tracker',
              original_filename: 'tracker.csv',
              n_rows: 3,
              n_cols: 5,
            } as never,
          ]}
          onChanged={() => undefined}
        />
      </QueryClientProvider>
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'q_export.xlsx');
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [file] } });

    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-tracker/import/displayr-tables',
        expect.objectContaining({ method: 'POST' })
      )
    );
    expect(flowJson).not.toHaveBeenCalledWith(
      '/api/projects/proj-c4',
      expect.objectContaining({
        body: expect.stringContaining('ds-q'),
      })
    );
  });
});
