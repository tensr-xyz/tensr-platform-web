/**
 * @jest-environment jsdom
 *
 * TEN-160 C7: Sources file ··· menu must offer Mark as a Team file in an
 * organisation workspace (or say why not on personal), so existing uploads can
 * join Team files without re-uploading.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { SourcesScreen } from './sources-screen';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';

const push = jest.fn();
const onChanged = jest.fn();
const markTeamFile = jest.fn();
const listTeamFiles = jest.fn(async () => []);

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
  flowJson: jest.fn(async () => ({})),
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

jest.mock('@/lib/survey-connectors', () => {
  const actual = jest.requireActual('@/lib/survey-connectors') as Record<string, unknown>;
  return {
    ...actual,
    fetchSavedConnectorCredentials: jest.fn(async () => []),
    fetchSurveyConnectors: jest.fn(async () => []),
  };
});

jest.mock('@/lib/data-sources', () => {
  const actual = jest.requireActual('@/lib/data-sources') as Record<string, unknown>;
  return {
    ...actual,
    markTeamFile: (...args: unknown[]) => markTeamFile(...args),
    listTeamFiles: (...args: unknown[]) => listTeamFiles(...args),
    useTeamFile: jest.fn(),
  };
});

/** Keep menu items in the DOM so a real click can select them (jsdom + Radix). */
jest.mock('@/components/ui/rest', () => {
  const actual = jest.requireActual('@/components/ui/rest') as Record<string, unknown>;
  return {
    ...actual,
    DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
    DropdownMenuContent: ({ children }: { children: ReactNode }) => (
      <div role="menu">{children}</div>
    ),
    DropdownMenuItem: ({
      children,
      onSelect,
      disabled,
    }: {
      children: ReactNode;
      onSelect?: (event: { preventDefault: () => void }) => void;
      disabled?: boolean;
    }) => (
      <button
        type="button"
        role="menuitem"
        disabled={Boolean(disabled)}
        aria-disabled={disabled ? 'true' : undefined}
        onClick={() => {
          if (disabled) return;
          onSelect?.({ preventDefault() {} });
        }}
      >
        {children}
      </button>
    ),
    DropdownMenuSeparator: () => <hr />,
  };
});

const coffee = {
  id: 'ds-coffee',
  dataset_id: 'ds-coffee',
  original_filename: 'coffee_tracker_demo.sav',
  n_rows: 800,
  project_id: 'proj-team',
  owner_type: 'organization',
};

function renderSources(datasets: unknown[] = [coffee]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SourcesScreen
        project={{ id: 'proj-team', name: 'Team trial repro' } as never}
        datasets={datasets as never}
        onChanged={onChanged}
      />
    </QueryClientProvider>
  );
}

describe('Sources Team file menu (TEN-160 C7)', () => {
  beforeEach(() => {
    onChanged.mockReset();
    markTeamFile.mockReset().mockResolvedValue({
      dataset_id: 'ds-coffee',
      original_filename: 'coffee_tracker_demo.sav',
      shared_in_projects: ['proj-team'],
    });
    listTeamFiles.mockReset().mockResolvedValue([]);
    window.localStorage.setItem('activeOrganizationId', 'org-team-trial');
  });

  afterEach(() => {
    window.localStorage.removeItem('activeOrganizationId');
  });

  it.each([
    {
      label: 'SPSS demo',
      file: { ...coffee, original_filename: 'wave_a.sav', id: 'ds-a', dataset_id: 'ds-a' },
    },
    {
      label: 'CSV tracker',
      file: {
        ...coffee,
        original_filename: 'Brand tracker W3.csv',
        id: 'ds-b',
        dataset_id: 'ds-b',
        n_rows: 1486,
      },
    },
    {
      label: 'TSV paste shape',
      file: {
        ...coffee,
        original_filename: 'pasted-grid.tsv',
        id: 'ds-c',
        dataset_id: 'ds-c',
        n_rows: 5,
      },
    },
  ])(
    'marks an existing $label as a Team file from the file menu with a real click',
    async ({ file }) => {
      markTeamFile.mockResolvedValue({
        dataset_id: file.dataset_id,
        original_filename: file.original_filename,
        shared_in_projects: ['proj-team'],
      });
      renderSources([file]);
      expect(
        await screen.findByRole('button', { name: `Actions for ${file.original_filename}` })
      ).toBeTruthy();
      const item = await screen.findByRole('menuitem', { name: 'Mark as a Team file' });
      fireEvent.pointerDown(item);
      fireEvent.click(item);
      await waitFor(() => expect(markTeamFile).toHaveBeenCalledWith('tok', file.dataset_id));
      expect(onChanged).toHaveBeenCalled();
    }
  );

  it('shows In Team files when the file is already shared', async () => {
    renderSources([{ ...coffee, team_library: true }]);
    const item = await screen.findByRole('menuitem', { name: 'In Team files' });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('menuitem', { name: 'Mark as a Team file' })).toBeNull();
  });

  it('explains why Mark is unavailable on a personal workspace', async () => {
    window.localStorage.setItem('activeOrganizationId', PERSONAL_ACCOUNT_KEY);
    renderSources();
    const item = await screen.findByRole('menuitem', {
      name: /Mark as a Team file \(organisation workspace only\)/i,
    });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(markTeamFile).not.toHaveBeenCalled();
    expect(
      within(screen.getByText('Team files').closest('.sources-block') as HTMLElement).getByText(
        /organisation workspace/i
      )
    ).toBeInTheDocument();
  });
});
