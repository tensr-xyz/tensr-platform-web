import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PublishedApp } from './published-app';
import type { AppGraph, AppWidget } from '@/lib/client-apps';

jest.mock('@/components/flow/public-share-viewer', () => ({
  RunBlock: ({ run }: { run: Record<string, unknown> }) => <div>numbers {String(run.tag)}</div>,
}));
jest.mock('@/lib/public-share', () => ({ fetchPublicAppOutputs: jest.fn() }));

type Fetch = jest.Mock<
  Promise<{ runs: Record<string, Record<string, unknown>>; hidden: Record<string, string> }>,
  [string, Record<string, string>, string[] | null, string | undefined]
>;
const fetchOutputs = () =>
  (jest.requireMock('@/lib/public-share') as { fetchPublicAppOutputs: Fetch })
    .fetchPublicAppOutputs;

function w(patch: Partial<AppWidget> & Pick<AppWidget, 'id' | 'type'>): AppWidget {
  return { label: '', visible_to_groups: [], ...patch };
}

function payloadOf(
  widgets: AppWidget[],
  extra: { data_restricted?: 'open' | 'groups' | 'blocked'; runs?: Record<string, never> } = {}
) {
  const graph: AppGraph = {
    nodes: widgets.map(widget => ({
      id: widget.id,
      type: widget.type,
      reads: widget.uses || [],
      writes: widget.type === 'control' && widget.variable ? [widget.variable] : [],
    })),
    edges: [],
    order: widgets.map(widget => widget.id),
    cycles: [],
  };
  return {
    app: { id: 'a', title: 'App', access: 'public' as const, css: '', js: '', widgets, graph },
    runs: { r1: { id: 'r1', tag: 'saved-1' }, r2: { id: 'r2', tag: 'saved-2' }, ...extra.runs },
    data_restricted: extra.data_restricted ?? ('open' as const),
  };
}

const control = (variable: string, options: string[]) =>
  w({
    id: `c-${variable}`,
    type: 'control',
    control: 'buttons',
    variable,
    options,
    default: options[0],
  });

describe('PublishedApp', () => {
  beforeEach(() => fetchOutputs().mockReset());

  it('shows the saved output and asks for nothing when no group or control narrows it', () => {
    const widgets = [
      control('Region', ['All', 'North']),
      w({ id: 'o', type: 'output', run_id: 'r1', uses: ['Region'] }),
    ];
    render(<PublishedApp token="t" payload={payloadOf(widgets)} groupIds={[]} />);
    expect(screen.getByText('numbers saved-1')).toBeTruthy();
    expect(fetchOutputs()).not.toHaveBeenCalled();
  });

  it.each([
    [['North', 'South'], 'North'],
    [['2023', '2024', '2025'], '2023'],
  ])('narrows on open when a control starts on a real choice (%j)', async (options, first) => {
    fetchOutputs().mockResolvedValue({ runs: { o: { id: 'r1', tag: 'narrow' } }, hidden: {} });
    const widgets = [
      control('Pick', options),
      w({ id: 'o', type: 'output', run_id: 'r1', uses: ['Pick'] }),
      w({ id: 'other', type: 'output', run_id: 'r2', uses: [] }),
    ];
    render(<PublishedApp token="t" payload={payloadOf(widgets)} groupIds={[]} password="pw" />);
    await waitFor(() => expect(screen.getByText('numbers narrow')).toBeTruthy());
    expect(fetchOutputs()).toHaveBeenCalledWith('t', { Pick: first }, ['o'], 'pw');
    // The output no control reaches keeps its saved numbers.
    expect(screen.getByText('numbers saved-2')).toBeTruthy();
  });

  it('never shows saved numbers to a limited login group, only what the server works out', async () => {
    let resolve: (value: {
      runs: Record<string, Record<string, unknown>>;
      hidden: Record<string, string>;
    }) => void = () => undefined;
    fetchOutputs().mockReturnValue(new Promise(done => (resolve = done)));
    const widgets = [
      w({ id: 'o1', type: 'output', run_id: 'r1' }),
      w({ id: 'o2', type: 'output', run_id: 'r2' }),
    ];
    render(
      <PublishedApp
        token="t"
        payload={payloadOf(widgets, { data_restricted: 'groups' })}
        groupIds={['g']}
      />
    );
    expect(screen.getAllByText('Updating the numbers…')).toHaveLength(2);
    expect(screen.queryByText(/saved-/)).toBeNull();
    expect(fetchOutputs()).toHaveBeenCalledWith('t', {}, ['o1', 'o2'], undefined);
    await act(async () =>
      resolve({
        runs: { o1: { id: 'r1', tag: 'group-1' } },
        hidden: { o2: 'Fewer than 30 respondents are available to your login group.' },
      })
    );
    expect(screen.getByText('numbers group-1')).toBeTruthy();
    expect(screen.getByText(/Fewer than 30 respondents/)).toBeTruthy();
    expect(screen.queryByText(/saved-/)).toBeNull();
  });

  it.each([['groups' as const], ['blocked' as const]])(
    'a %s viewer whose request fails sees a message, not saved numbers',
    async mode => {
      fetchOutputs().mockRejectedValue(new Error('boom'));
      const widgets = [w({ id: 'o1', type: 'output', run_id: 'r1' })];
      render(
        <PublishedApp
          token="t"
          payload={payloadOf(widgets, { data_restricted: mode })}
          groupIds={[]}
        />
      );
      expect(await screen.findByText(/could not be updated/)).toBeTruthy();
      expect(screen.queryByText(/saved-/)).toBeNull();
    }
  );

  it('re-runs only the outputs a changed control reaches', async () => {
    fetchOutputs().mockResolvedValue({ runs: { o1: { id: 'r1', tag: 'south' } }, hidden: {} });
    const widgets = [
      control('Region', ['All', 'South']),
      control('Wave', ['1', '2']),
      w({ id: 'o1', type: 'output', run_id: 'r1', uses: ['Region'] }),
      w({ id: 'o2', type: 'output', run_id: 'r2', uses: ['Wave'] }),
    ];
    render(<PublishedApp token="t" payload={payloadOf(widgets)} groupIds={[]} />);
    // Wave starts on "1", so o2 is narrowed on open; clear that call first.
    await waitFor(() => expect(fetchOutputs()).toHaveBeenCalledTimes(1));
    fetchOutputs().mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'South' }));
    await waitFor(() => expect(screen.getByText('numbers south')).toBeTruthy());
    expect(fetchOutputs()).toHaveBeenCalledTimes(1);
    const call = fetchOutputs().mock.calls[0];
    expect(call[2]).toEqual(['o1']);
    expect(call[1]).toMatchObject({ Region: 'South' });
  });

  it('hides the old numbers while a new pick is worked out, and ignores a late older answer', async () => {
    const answers: Array<
      (value: {
        runs: Record<string, Record<string, unknown>>;
        hidden: Record<string, string>;
      }) => void
    > = [];
    fetchOutputs().mockImplementation(() => new Promise(done => answers.push(done)));
    const widgets = [
      control('Region', ['All', 'North', 'South']),
      w({ id: 'o', type: 'output', run_id: 'r1', uses: ['Region'] }),
    ];
    render(<PublishedApp token="t" payload={payloadOf(widgets)} groupIds={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'North' }));
    fireEvent.click(screen.getByRole('button', { name: 'South' }));
    expect(screen.getByText('Updating the numbers…')).toBeTruthy();
    expect(screen.queryByText(/saved-1/)).toBeNull();
    // The answer for North arrives after the one for South was asked: it must not show.
    await act(async () => answers[1]({ runs: { o: { id: 'r1', tag: 'south' } }, hidden: {} }));
    await act(async () => answers[0]({ runs: { o: { id: 'r1', tag: 'north' } }, hidden: {} }));
    expect(screen.getByText('numbers south')).toBeTruthy();
    expect(screen.queryByText('numbers north')).toBeNull();
  });
});
