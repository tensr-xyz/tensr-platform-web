/**
 * TEN-159 C5/C6: Sources shows live connector cards (no Coming soon), Ask for
 * another connector, and Remove on saved logins.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesScreen, SURVEY_PLATFORM_CHIPS } from './sources-screen';

const push = jest.fn();
const fetchSaved = jest.fn();
const removeSaved = jest.fn();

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
    fetchSavedConnectorCredentials: (...args: unknown[]) => fetchSaved(...args),
    removeConnectorCredentials: (...args: unknown[]) => removeSaved(...args),
    fetchSurveyConnectors: jest.fn(async () => []),
  };
});

function renderSources() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SourcesScreen
        project={{ id: 'proj-1', name: 'Brand tracker' } as never}
        datasets={[]}
        onChanged={() => undefined}
      />
    </QueryClientProvider>
  );
}

describe('Sources connectors (TEN-159 C5 C6)', () => {
  beforeEach(() => {
    fetchSaved.mockReset();
    removeSaved.mockReset();
    fetchSaved.mockResolvedValue([]);
    removeSaved.mockResolvedValue(undefined);
  });

  it('shows the four live platforms as working cards with no Coming soon', async () => {
    renderSources();
    expect(SURVEY_PLATFORM_CHIPS).toEqual(['qualtrics', 'surveymonkey', 'forsta', 'alchemer']);
    for (const label of ['Qualtrics', 'SurveyMonkey', 'Forsta / Decipher', 'Alchemer']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ask for another connector/i })).toBeInTheDocument();
  });

  it.each([
    { platform: 'qualtrics', label: 'Qualtrics' },
    { platform: 'surveymonkey', label: 'SurveyMonkey' },
    { platform: 'forsta', label: 'Forsta / Decipher' },
  ])(
    'removes a saved $label login from Sources without showing the token',
    async ({ platform, label }) => {
      fetchSaved.mockResolvedValue([
        { platform, label, has_secrets: true, saved_at: '2026-12-09T00:00:00Z' },
      ]);
      removeSaved.mockResolvedValue(undefined);
      renderSources();
      await waitFor(() => expect(screen.getByText(label)).toBeInTheDocument());
      expect(screen.queryByText(/qt-|sm-|secret|token-/i)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
      await waitFor(() => expect(removeSaved).toHaveBeenCalledWith('tok', platform));
    }
  );
});
