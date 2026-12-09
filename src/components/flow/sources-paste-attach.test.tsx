/**
 * @jest-environment jsdom
 *
 * TEN-160 C3: Paste or type data from Sources → Add data from elsewhere must
 * attach the file AND open it (active_dataset_id), same as a normal upload.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesScreen } from './sources-screen';

const push = jest.fn();
const flowJson = jest.fn(async () => ({}));
const moveDatasetToProject = jest.fn(async () => undefined);
const importPastedData = jest.fn();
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

jest.mock('@/components/flow/move-dataset', () => ({
  moveDatasetToProject: (...args: unknown[]) => moveDatasetToProject(...args),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useProjectContextDocs: () => ({ isPending: false, data: [] }),
}));

jest.mock('@/lib/upload-dataset', () => {
  const actual = jest.requireActual('@/lib/upload-dataset') as Record<string, unknown>;
  return {
    ...actual,
    uploadDatasetFile: jest.fn(),
    pendingUploadPrep: jest.fn(async () => null),
  };
});

jest.mock('@/lib/data-import', () => {
  const actual = jest.requireActual('@/lib/data-import') as Record<string, unknown>;
  return {
    ...actual,
    importPastedData: (...args: unknown[]) => importPastedData(...args),
    importFromLink: jest.fn(),
    importEnteredTable: jest.fn(),
    importScope: () => 'personal',
  };
});

jest.mock('@/lib/survey-connectors', () => {
  const actual = jest.requireActual('@/lib/survey-connectors') as Record<string, unknown>;
  return {
    ...actual,
    fetchSavedConnectorCredentials: jest.fn(async () => []),
    fetchSurveyConnectors: jest.fn(async () => []),
  };
});

function renderSources() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SourcesScreen
        project={{ id: 'proj-paste', name: '13c QA files' } as never}
        datasets={[]}
        onChanged={onChanged}
      />
    </QueryClientProvider>
  );
}

describe('Sources paste attach (TEN-160 C3)', () => {
  beforeEach(() => {
    flowJson.mockReset().mockResolvedValue({});
    moveDatasetToProject.mockReset().mockResolvedValue(undefined);
    importPastedData.mockReset();
    onChanged.mockReset();
  });

  it.each([
    {
      label: 'tab grid',
      text: 'city\tbrand\tscore\nNorth\tAlpha\t10\nSouth\tBeta\t20\nEast\tGamma\t30\nWest\tDelta\t40\nCentral\tEpsilon\t50',
    },
    {
      label: 'comma grid',
      text: 'id,score,region\n1,9,A\n2,6,B\n3,4,C',
    },
    {
      label: 'semicolon grid',
      text: 'brand;share\nAlpha;40\nBeta;60',
    },
  ])('opens the pasted file on the project after Add data ($label)', async ({ text }) => {
    importPastedData.mockResolvedValue({
      dataset_id: 'ds-paste-1',
      n_rows: 5,
      original_filename: 'Pasted data.csv',
    });
    renderSources();
    fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
    fireEvent.change(screen.getByLabelText('Pasted data'), { target: { value: text } });
    fireEvent.change(screen.getByLabelText('Name for this data'), {
      target: { value: 'QA paste check' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add data' }));

    await waitFor(() => expect(importPastedData).toHaveBeenCalled());
    await waitFor(() =>
      expect(moveDatasetToProject).toHaveBeenCalledWith('proj-paste', 'ds-paste-1')
    );
    await waitFor(() =>
      expect(flowJson).toHaveBeenCalledWith(
        '/api/projects/proj-paste',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ active_dataset_id: 'ds-paste-1' }),
        })
      )
    );
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the dialog open and shows an error when paste fails', async () => {
    importPastedData.mockRejectedValue(new Error('That did not come in.'));
    renderSources();
    fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
    fireEvent.change(screen.getByLabelText('Pasted data'), {
      target: { value: 'a,b\n1,2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add data' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/did not come in/i);
    expect(moveDatasetToProject).not.toHaveBeenCalled();
    expect(flowJson).not.toHaveBeenCalledWith(
      '/api/projects/proj-paste',
      expect.objectContaining({ method: 'PATCH' })
    );
  });
});
