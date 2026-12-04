import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppsScreen } from './apps-screen';

jest.mock('@/hooks/api/use-project-data', () => ({
  ensureMe: jest.fn(() => Promise.resolve({ active_organization: { id: 'org-1' } })),
  useProjectOutputs: jest.fn(() => ({ data: { runs: [] } })),
}));

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

let groupsFixture: unknown[] = [];

type Handler = (path: string, init?: { method?: string; body?: string }) => Promise<unknown>;

function mockApi(handler: Handler) {
  const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
  flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
    if (path.endsWith('/login-groups') && !init?.method) {
      return Promise.resolve({ groups: groupsFixture });
    }
    if (path.endsWith('/login-groups')) {
      return Promise.resolve({ groups: JSON.parse(init?.body || '{}').groups });
    }
    if (path.includes('/viewer-control-options')) {
      return Promise.resolve({
        filters: [
          {
            column: 'q1',
            label: 'Region of residence',
            options: [
              { value: '1', label: 'North' },
              { value: '2', label: 'South' },
            ],
          },
          { column: 'q2', label: 'Age band', options: [] },
        ],
      });
    }
    if (path.endsWith('/shares')) return Promise.resolve({ shares: [] });
    if (path.endsWith('/members') || path.includes('/organizations/')) {
      return Promise.resolve({ members: [] });
    }
    return handler(path, init);
  });
  return flowJson;
}

function renderScreen(projectId = 'p1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppsScreen projectId={projectId} projectName="Brand tracker" files={[]} />
    </QueryClientProvider>
  );
}

describe('AppsScreen', () => {
  beforeEach(() => {
    groupsFixture = [];
  });

  it.each(['p1', 'proj with space', 'a/b'])(
    'shows the blank state for an empty list in project %s',
    async projectId => {
      const flowJson = mockApi(() => Promise.resolve({ apps: [] }));
      renderScreen(projectId);
      expect(await screen.findByRole('heading', { name: 'Client apps' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'New app' }).length).toBeGreaterThan(0);
      expect(screen.queryByText('Could not load your apps.')).not.toBeInTheDocument();
      expect(flowJson).toHaveBeenCalledWith(
        `/api/projects/${encodeURIComponent(projectId)}/client-apps`
      );
    }
  );

  it.each([
    ['a rejected create', () => Promise.reject(new Error('404 Not Found'))],
    ['a server refusal', () => Promise.reject(Object.assign(new Error('boom'), { status: 500 }))],
  ])('says the app could not be created after %s', async (_name, fail) => {
    mockApi((_path, init) => (init?.method === 'POST' ? fail() : Promise.resolve({ apps: [] })));
    renderScreen();
    await screen.findByRole('heading', { name: 'Client apps' });
    fireEvent.click(screen.getAllByRole('button', { name: 'New app' })[0]);
    expect(await screen.findByText('Could not create the app.')).toBeInTheDocument();
    // Still on the blank state, so the user can try again.
    expect(screen.getByRole('heading', { name: 'Client apps' })).toBeInTheDocument();
  });

  it('opens the new app after a create succeeds, and clears an earlier error', async () => {
    let creates = 0;
    mockApi((_path, init) => {
      if (init?.method !== 'POST') return Promise.resolve({ apps: [] });
      creates += 1;
      if (creates === 1) return Promise.reject(new Error('down'));
      return Promise.resolve({
        app: { id: 'a1', title: 'New app', access: 'public', css: '', js: '', widgets: [] },
      });
    });
    renderScreen();
    await screen.findByRole('heading', { name: 'Client apps' });
    fireEvent.click(screen.getAllByRole('button', { name: 'New app' })[0]);
    await screen.findByText('Could not create the app.');
    fireEvent.click(screen.getAllByRole('button', { name: 'New app' })[0]);
    await waitFor(() =>
      expect(screen.queryByText('Could not create the app.')).not.toBeInTheDocument()
    );
    expect(await screen.findByText(/Draft · public · 0 widgets/)).toBeInTheDocument();
  });

  it('says the apps could not be loaded, and loads them on Try again', async () => {
    let loads = 0;
    mockApi(() => {
      loads += 1;
      if (loads === 1) return Promise.reject(new Error('404'));
      return Promise.resolve({
        apps: [{ id: 'a1', title: 'Wave 3', access: 'signed_in', css: '', js: '', widgets: [] }],
      });
    });
    renderScreen();
    expect(await screen.findByText(/Could not load your apps\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Wave 3')).toBeInTheDocument();
    expect(screen.queryByText(/Could not load your apps\./)).not.toBeInTheDocument();
  });

  it.each([
    ['North', 'Region of residence', ['1']],
    ['South', 'Region of residence', ['2']],
  ])('limits a login group to the respondents ticked (%s)', async (label, question, expected) => {
    groupsFixture = [{ id: 'g1', label: 'Team', member_user_ids: [] }];
    const flowJson = mockApi(() =>
      Promise.resolve({
        apps: [{ id: 'a1', title: 'Wave 3', access: 'public', css: '', js: '', widgets: [] }],
      })
    );
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Logins' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Limit by a question' }));
    expect(await screen.findByText(question)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('checkbox', { name: label }));
    await waitFor(() => {
      const puts = flowJson.mock.calls.filter(
        ([path, init]) => String(path).endsWith('/login-groups') && init?.method === 'PUT'
      );
      const last = JSON.parse(puts[puts.length - 1][1].body);
      expect(last.groups[0].data_filters).toEqual([{ column: 'q1', values: expected }]);
    });
  });

  it('says a group with no limits sees all respondents', async () => {
    groupsFixture = [{ id: 'g1', label: 'Team', member_user_ids: [] }];
    mockApi(() =>
      Promise.resolve({
        apps: [{ id: 'a1', title: 'Wave 3', access: 'public', css: '', js: '', widgets: [] }],
      })
    );
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Logins' }));
    expect(await screen.findByText(/Everyone in the data/)).toBeInTheDocument();
  });

  it('links a control to a column on an output', async () => {
    const widgets = [
      {
        id: 'c',
        type: 'control',
        label: 'Region',
        variable: 'Region',
        control: 'select',
        options: ['North'],
        default: 'North',
        visible_to_groups: [],
      },
      { id: 'o', type: 'output', label: 'Table', run_id: 'run-9', uses: [], visible_to_groups: [] },
    ];
    const flowJson = mockApi((path, init) => {
      if (path.includes('/datasets/analysis-runs/')) return Promise.resolve({ dataset_id: 'ds-1' });
      if (init?.method === 'PUT') return Promise.resolve({ app: JSON.parse(init.body || '{}') });
      return Promise.resolve({
        apps: [{ id: 'a1', title: 'Wave 3', access: 'public', css: '', js: '', widgets }],
      });
    });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Table' }));
    expect(await screen.findByLabelText('Narrow by controls')).toBeInTheDocument();
    expect(screen.getByLabelText('Narrow by Region')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        flowJson.mock.calls.some(([path]) =>
          String(path).includes('viewer-control-options?dataset_id=ds-1')
        )
      ).toBe(true)
    );
  });
});
