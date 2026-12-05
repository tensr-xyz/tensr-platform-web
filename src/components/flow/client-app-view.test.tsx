import { fireEvent, render, screen } from '@testing-library/react';
import { ClientAppView, type ViewableApp } from './client-app-view';
import type { AppGraph, AppWidget } from '@/lib/client-apps';

jest.mock('@/components/flow/client-output', () => ({
  ClientOutput: ({ run }: { run: Record<string, unknown> }) => <div>run {String(run.id)}</div>,
}));

function w(patch: Partial<AppWidget> & Pick<AppWidget, 'id' | 'type'>): AppWidget {
  return { label: '', visible_to_groups: [], ...patch };
}

function graphFor(widgets: AppWidget[]): AppGraph {
  return {
    nodes: widgets.map(widget => ({
      id: widget.id,
      type: widget.type,
      reads: [...(widget.content || '').matchAll(/\{\{(.+?)\}\}/g)].map(m => m[1]),
      writes: widget.type === 'control' && widget.variable ? [widget.variable] : [],
    })),
    edges: [],
    order: widgets.map(widget => widget.id),
    cycles: [],
  };
}

function appOf(widgets: AppWidget[], extra: Partial<ViewableApp> = {}): ViewableApp {
  return { id: 'app', css: '', js: '', widgets, graph: graphFor(widgets), ...extra };
}

describe('ClientAppView', () => {
  it.each([
    ['Region', ['North', 'South'], 'South', 'Sales in South'],
    ['Year', ['2023', '2024', '2025'], '2025', 'Sales in 2025'],
  ])('a %s control changes the text that reads it', (label, options, pick, expected) => {
    const widgets = [
      w({
        id: 'c',
        type: 'control',
        control: 'buttons',
        variable: label,
        options,
        default: options[0],
      }),
      w({ id: 't', type: 'heading', content: `Sales in {{${label}}}` }),
      w({ id: 's', type: 'text', content: 'Static note' }),
    ];
    render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} />);
    expect(screen.getByText(`Sales in ${options[0]}`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: pick }));
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.getByText('Static note')).toBeTruthy();
  });

  it('re-runs only the custom code that depends on the changed value', () => {
    const widgets = [
      w({
        id: 'c',
        type: 'control',
        control: 'buttons',
        variable: 'Wave',
        options: ['1', '2'],
        default: '1',
      }),
      w({ id: 'dep', type: 'html', label: 'Depends', html: '<p>a</p>', js: 'Tensr.get("Wave")' }),
      w({ id: 'free', type: 'html', label: 'Free', html: '<p>b</p>', js: 'run()' }),
    ];
    const app = appOf(widgets, {
      graph: {
        nodes: [
          { id: 'c', type: 'control', reads: [], writes: ['Wave'] },
          { id: 'dep', type: 'html', reads: ['Wave'], writes: [] },
          { id: 'free', type: 'html', reads: [], writes: [] },
        ],
        edges: [],
        order: ['c', 'dep', 'free'],
        cycles: [],
      },
    });
    render(<ClientAppView app={app} runs={{}} groupIds={null} />);
    const frame = (title: string) => screen.getByTitle(title) as HTMLIFrameElement;
    const before = { dep: frame('Depends').srcdoc, free: frame('Free').srcdoc };
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(frame('Depends').srcdoc).not.toBe(before.dep);
    expect(frame('Depends').srcdoc).toContain('"Wave":"2"');
    expect(frame('Free').srcdoc).toBe(before.free);
  });

  it('keeps custom code in a sandbox with no access to the page around it', () => {
    const widgets = [w({ id: 'h', type: 'html', label: 'Code', html: '<p>x</p>' })];
    render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} />);
    const frame = screen.getByTitle('Code');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
  });

  it.each([
    [null, ['Everyone', 'North only']],
    [[], ['Everyone']],
    [['north'], ['Everyone', 'North only']],
    [['south'], ['Everyone']],
  ])('shows the right widgets to login groups %j', (groupIds, shown) => {
    const widgets = [
      w({ id: 'a', type: 'text', content: 'Everyone' }),
      w({ id: 'b', type: 'text', content: 'North only', visible_to_groups: ['north'] }),
    ];
    render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={groupIds} />);
    for (const text of ['Everyone', 'North only']) {
      expect(Boolean(screen.queryByText(text))).toBe(shown.includes(text));
    }
  });

  it('draws a saved output, or says it could not load without breaking the page', () => {
    const widgets = [
      w({ id: 'o1', type: 'output', run_id: 'r1' }),
      w({ id: 'o2', type: 'output', run_id: 'gone' }),
      w({ id: 't', type: 'text', content: 'Still here' }),
    ];
    render(<ClientAppView app={appOf(widgets)} runs={{ r1: { id: 'r1' } }} groupIds={null} />);
    expect(screen.getByText('run r1')).toBeTruthy();
    expect(screen.getByText(/could not load/)).toBeTruthy();
    expect(screen.getByText('Still here')).toBeTruthy();
  });

  it('says "Pick a saved output" in the builder, not that the part could not load', () => {
    const widgets = [
      w({ id: 'o', type: 'output', run_id: '' }),
      w({ id: 't', type: 'text', content: 'Hi' }),
    ];
    render(
      <ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} onSelect={() => undefined} />
    );
    expect(screen.getByText('Pick a saved output')).toBeTruthy();
    expect(screen.queryByText(/could not load/)).toBeNull();
    expect(screen.getByText('Hi')).toBeTruthy();
  });

  it('shows nothing for an output with nothing picked on a published page', () => {
    const widgets = [
      w({ id: 'o', type: 'output', run_id: '' }),
      w({ id: 't', type: 'text', content: 'Hi' }),
    ];
    render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} />);
    expect(screen.queryByText('Pick a saved output')).toBeNull();
    expect(screen.queryByText(/could not load/)).toBeNull();
  });

  it.each([
    [['r1'], 'Loading the output…', false],
    [[], 'could not load', true],
    [['other'], 'could not load', true],
  ])('an output not yet fetched (loading %j) says %j', (loading, text, failed) => {
    const widgets = [w({ id: 'o', type: 'output', run_id: 'r1' })];
    render(
      <ClientAppView
        app={appOf(widgets)}
        runs={{}}
        groupIds={null}
        loadingRuns={loading}
        onSelect={() => undefined}
      />
    );
    expect(screen.getByText(new RegExp(text))).toBeTruthy();
    expect(Boolean(screen.queryByText(/could not load/))).toBe(failed);
  });

  it.each([
    ['Region', { '1': 'North', '2': 'South' }, ['All', '1', '2'], 'South', '2'],
    [
      'Age band',
      { a: 'Under 35', b: '35 and over', c: 'Unknown' },
      ['All', 'a', 'b', 'c'],
      '35 and over',
      'b',
    ],
  ])(
    'a control built from a question shows answers by label (%s) and text reads the label',
    (name, labels, options, pickLabel) => {
      const widgets = [
        w({
          id: 'c',
          type: 'control',
          control: 'buttons',
          variable: name,
          options,
          option_labels: labels,
          default: 'All',
          column: 'hidden_col',
        }),
        w({ id: 't', type: 'heading', content: `Showing {{${name}}}` }),
      ];
      render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} />);
      expect(screen.getByText(`Showing All`)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: pickLabel }));
      expect(screen.getByText(`Showing ${pickLabel}`)).toBeTruthy();
      // The code is never what a reader sees.
      for (const code of Object.keys(labels)) {
        expect(screen.queryByText(`Showing ${code}`)).toBeNull();
      }
    }
  );

  it('scopes the app style to the app', () => {
    const widgets = [w({ id: 't', type: 'text', content: 'x' })];
    const { container } = render(
      <ClientAppView app={appOf(widgets, { css: 'p { color: red }' })} runs={{}} groupIds={null} />
    );
    expect(container.querySelector('style')?.textContent).toBe('.capp-root p{ color: red }');
  });

  it('reports a slow-step timing for widgets it draws', () => {
    const widgets = [w({ id: 't', type: 'text', content: 'x' })];
    const onTimings = jest.fn();
    render(<ClientAppView app={appOf(widgets)} runs={{}} groupIds={null} onTimings={onTimings} />);
    expect(onTimings).toHaveBeenCalled();
    expect(Object.keys(onTimings.mock.calls[0][0])).toEqual(['t']);
  });
});
