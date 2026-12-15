/**
 * @jest-environment jsdom
 *
 * TEN-160 C3: Paste must POST import-paste (never silent-close). While the paste
 * form is open, Drop a file is hidden so an outside/drop click cannot dismiss
 * without creating a data set.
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

const EXISTING = [
  {
    id: 'ds-already',
    original_filename: 'coffee_tracker_demo.sav',
    n_rows: 120,
  },
] as never[];

function renderSources() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SourcesScreen
        project={{ id: 'proj-paste', name: '13c QA files' } as never}
        datasets={EXISTING}
        onChanged={onChanged}
      />
    </QueryClientProvider>
  );
}

describe('Sources paste create (TEN-160 C3)', () => {
  beforeEach(() => {
    flowJson.mockReset().mockResolvedValue({});
    moveDatasetToProject.mockReset().mockResolvedValue(undefined);
    importPastedData.mockReset();
    onChanged.mockReset();
  });

  it('hides the drop zone while Paste or type data is open', async () => {
    renderSources();
    fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
    expect(screen.getByTestId('import-drop-zone')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
    expect(screen.queryByTestId('import-drop-zone')).toBeNull();
    expect(screen.getByLabelText('Pasted data')).toBeInTheDocument();
  });

  it.each([
    {
      label: 'tab',
      text: 'city\tbrand\tscore\nN\tA\t1\nS\tB\t2\nE\tC\t3\nW\tD\t4\nC\tE\t5',
    },
    {
      label: 'comma',
      text: 'id,score,region\n1,9,A\n2,6,B\n3,4,C\n4,2,D\n5,1,E',
    },
    {
      label: 'semicolon',
      text: 'brand;share\nA;10\nB;20\nC;30\nD;40\nE;50',
    },
  ])(
    'POSTs import-paste for a 5-row paste ($label) on a project that already has a file',
    async ({ text }) => {
      importPastedData.mockResolvedValue({
        dataset_id: 'ds-paste-new',
        n_rows: 5,
        original_filename: 'Pasted data.csv',
      });
      renderSources();
      fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
      fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
      expect(screen.queryByTestId('import-drop-zone')).toBeNull();
      fireEvent.change(screen.getByLabelText('Pasted data'), { target: { value: text } });
      fireEvent.click(screen.getByRole('button', { name: 'Add data' }));

      await waitFor(() => expect(importPastedData).toHaveBeenCalled());
      expect(importPastedData).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({ text, scope: 'personal' })
      );
      await waitFor(() =>
        expect(moveDatasetToProject).toHaveBeenCalledWith('proj-paste', 'ds-paste-new')
      );
    }
  );

  it('keeps the dialog open with a warn alert when paste is empty', async () => {
    renderSources();
    fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add data' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Paste or type/i);
    expect(alert.className).toMatch(/flow-warn/);
    expect(importPastedData).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Pasted data')).toBeInTheDocument();
  });

  it('keeps the dialog open with a warn alert when import fails', async () => {
    importPastedData.mockRejectedValue(new Error('That did not come in.'));
    renderSources();
    fireEvent.click(screen.getByRole('button', { name: 'Add data from elsewhere' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paste or type data' }));
    fireEvent.change(screen.getByLabelText('Pasted data'), {
      target: { value: 'a,b\n1,2\n3,4\n5,6\n7,8\n9,10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add data' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/did not come in/i);
    expect(alert.className).toMatch(/flow-warn/);
    expect(screen.getByLabelText('Pasted data')).toBeInTheDocument();
    expect(moveDatasetToProject).not.toHaveBeenCalled();
  });
});
