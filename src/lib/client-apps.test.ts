import {
  affectedWidgetIds,
  browserIssues,
  changedNames,
  codeSyntaxProblem,
  controlDefaults,
  fillPlaceholders,
  isAllChoice,
  issueSummary,
  linkOutputFilter,
  narrowingValues,
  newWidget,
  onlyOutputs,
  outputsToNarrow,
  scopeCss,
  visibleToGroup,
  widgetFrameDocument,
  type AppGraph,
  type AppWidget,
} from './client-apps';

function widget(patch: Partial<AppWidget> & Pick<AppWidget, 'id' | 'type'>): AppWidget {
  return { label: '', visible_to_groups: [], ...patch };
}

const graph: AppGraph = {
  nodes: [
    { id: 'c1', type: 'control', reads: [], writes: ['Wave'] },
    { id: 'c2', type: 'control', reads: [], writes: ['Segment'] },
    { id: 'h', type: 'html', reads: ['Wave'], writes: ['Score'] },
    { id: 't1', type: 'text', reads: ['Score'], writes: [] },
    { id: 't2', type: 'text', reads: ['Segment'], writes: [] },
    { id: 's', type: 'text', reads: [], writes: [] },
  ],
  edges: [],
  order: ['c1', 'c2', 'h', 't1', 't2', 's'],
  cycles: [],
};

describe('affectedWidgetIds', () => {
  it.each([
    [['Wave'], ['h', 't1']],
    [['Segment'], ['t2']],
    [
      ['Wave', 'Segment'],
      ['h', 't1', 't2'],
    ],
    [['Score'], ['t1']],
    [['Nothing'], []],
    [[], []],
  ])('re-runs only what depends on %j', (changed, expected) => {
    expect(affectedWidgetIds(graph, changed)).toEqual(expected);
  });

  it('does nothing without a graph', () => {
    expect(affectedWidgetIds(undefined, ['Wave'])).toEqual([]);
  });

  it('still lists widgets in a cycle once, after the ordered ones', () => {
    const cyclic: AppGraph = {
      nodes: [
        { id: 'a', type: 'html', reads: ['Y'], writes: ['X'] },
        { id: 'b', type: 'html', reads: ['X'], writes: ['Y'] },
      ],
      edges: [],
      order: [],
      cycles: ['a', 'b'],
    };
    expect(affectedWidgetIds(cyclic, ['X'])).toEqual(['a', 'b']);
  });
});

describe('values', () => {
  it('starts every control from its default, or its first choice', () => {
    const values = controlDefaults([
      widget({
        id: 'a',
        type: 'control',
        variable: 'Region',
        control: 'select',
        options: ['N', 'S'],
      }),
      widget({
        id: 'b',
        type: 'control',
        variable: 'Year',
        control: 'buttons',
        options: ['1', '2'],
        default: '2',
      }),
      widget({ id: 'c', type: 'control', variable: 'Base', control: 'checkbox', default: true }),
      widget({ id: 'd', type: 'control', variable: 'Note', control: 'text' }),
      widget({ id: 'e', type: 'control', variable: '', control: 'select', options: ['x'] }),
      widget({ id: 'f', type: 'text', content: 'hi' }),
    ]);
    expect(values).toEqual({ Region: 'N', Year: '2', Base: true, Note: '' });
  });

  it.each([
    ['Sales in {{Region}}', { Region: 'North' }, 'Sales in North'],
    ['{{ Region }} / {{Year}}', { Region: 'S', Year: '2024' }, 'S / 2024'],
    ['Base shown: {{Base}}', { Base: false }, 'Base shown: No'],
    ['Base shown: {{Base}}', { Base: true }, 'Base shown: Yes'],
    ['Missing {{Gap}} stays visible', {}, 'Missing {{Gap}} stays visible'],
    ['No placeholders', { Region: 'x' }, 'No placeholders'],
  ])('fills placeholders in %j', (text, values, expected) => {
    expect(fillPlaceholders(text, values)).toBe(expected);
  });

  it('names only the values that changed', () => {
    expect(changedNames({ a: '1', b: '2' }, { a: '1', b: '3', c: 'x' }).sort()).toEqual(['b', 'c']);
    expect(changedNames({ a: '1' }, { a: '1' })).toEqual([]);
  });
});

describe('scopeCss', () => {
  it.each([
    ['h1 { color: red }', '.s h1{ color: red }'],
    ['h1, .a > p { margin: 0 }', '.s h1,.s .a > p{ margin: 0 }'],
    ['body { background: #fff }', '.s{ background: #fff }'],
    [':root { --x: 1 }', '.s{ --x: 1 }'],
    ['/* note */ .k { top: 0 }', '.s .k{ top: 0 }'],
  ])('scopes %j', (css, expected) => {
    expect(scopeCss(css, '.s')).toBe(expected);
  });

  it('scopes rules inside a media query and keeps font faces', () => {
    const out = scopeCss(
      '@media (max-width: 600px) { .a { color: red } } @font-face { font-family: X }',
      '.s'
    );
    expect(out).toContain('@media (max-width: 600px){.s .a{ color: red }}');
    expect(out).toContain('@font-face{ font-family: X }');
  });

  it('drops imports so the app cannot pull in outside styles', () => {
    expect(scopeCss('@import url("https://x.test/a.css"); p { color: red }', '.s')).toBe(
      '.s p{ color: red }'
    );
  });
});

describe('code problems', () => {
  it.each([
    ['', null],
    ['var a = 1;', null],
    ["Tensr.set('A', 1)", null],
  ])('accepts %j', (code, expected) => {
    expect(codeSyntaxProblem(code)).toBe(expected);
  });

  it.each(['var = ;', 'function (', 'if (x { }'])('reports %j in words', code => {
    expect(codeSyntaxProblem(code)).toMatch(/^JavaScript problem: .+\.$/);
  });

  it('puts parse errors, runtime errors and slow steps against the right widget', () => {
    const widgets = [
      widget({ id: 'a', type: 'html', label: 'Gauge', js: 'var = ;' }),
      widget({ id: 'b', type: 'html', js: 'ok()' }),
      widget({ id: 'c', type: 'output', run_id: 'r', label: 'Awareness' }),
    ];
    const issues = browserIssues(widgets, '', { c: 1400, b: 30 }, { b: 'x is not defined' });
    expect(issues.find(i => i.widget_id === 'a')?.message).toContain('Gauge: JavaScript problem');
    expect(issues.find(i => i.widget_id === 'b')?.message).toBe(
      'Custom code stopped with: x is not defined'
    );
    expect(issues.find(i => i.widget_id === 'c')).toMatchObject({
      severity: 'warning',
      message: 'Awareness is slow: 1.4 s.',
    });
    expect(issues).toHaveLength(3);
  });

  it('flags a broken app-wide script without blaming a widget', () => {
    const issues = browserIssues([], 'function (', {}, {});
    expect(issues).toHaveLength(1);
    expect(issues[0].widget_id).toBeNull();
  });

  it.each([
    [[], {}, 'No problems found'],
    [[{ widget_id: 'a', severity: 'error' as const, message: 'x' }], {}, '1 problem'],
    [
      [
        { widget_id: 'a', severity: 'error' as const, message: 'x' },
        { widget_id: 'b', severity: 'error' as const, message: 'y' },
        { widget_id: 'c', severity: 'warning' as const, message: 'z' },
      ],
      { c: 2500 },
      '2 problems · 1 warning · slowest step 2.5 s',
    ],
  ])('summarises issues %#', (issues, timings, expected) => {
    expect(issueSummary(issues, timings)).toBe(expected);
  });
});

describe('visibleToGroup', () => {
  const gated = widget({ id: 'g', type: 'text', visible_to_groups: ['north', 'south'] });
  const open = widget({ id: 'o', type: 'text' });
  it.each([
    [gated, null, true],
    [gated, [], false],
    [gated, ['east'], false],
    [gated, ['south'], true],
    [open, [], true],
    [open, ['x'], true],
  ])('widget %# for groups %j', (item, groups, expected) => {
    expect(visibleToGroup(item, groups)).toBe(expected);
  });
});

describe('widgetFrameDocument', () => {
  it('cannot be closed early by the author’s own text', () => {
    const doc = widgetFrameDocument({
      widgetId: 'w1',
      html: '<p>hi</p>',
      js: 'var s = "</script><b>x</b>";',
      appJs: '',
      css: 'p { color: red } </style><i>x</i>',
      values: { Note: '</script>' },
    });
    expect(doc.match(/<\/script>/g)?.length).toBe(2);
    expect(doc.match(/<\/style>/g)?.length).toBe(1);
    expect(doc).toContain('window.Tensr');
  });

  it('runs the app-wide script before the widget script', () => {
    const doc = widgetFrameDocument({
      widgetId: 'w2',
      html: '',
      js: 'WIDGET_MARK',
      appJs: 'APP_MARK',
      css: '',
      values: {},
    });
    expect(doc.indexOf('APP_MARK')).toBeLessThan(doc.indexOf('WIDGET_MARK'));
  });
});

describe('newWidget', () => {
  it.each(['heading', 'text', 'callout', 'kpi', 'image', 'control', 'output', 'html'] as const)(
    'makes a %s with its own id and no group limit',
    type => {
      const a = newWidget(type);
      const b = newWidget(type);
      expect(a.type).toBe(type);
      expect(a.id).not.toBe(b.id);
      expect(a.visible_to_groups).toEqual([]);
    }
  );
});

describe('narrowing an output by a control', () => {
  it.each([
    ['', true],
    ['All', true],
    ['(All)', true],
    ['  all ', true],
    [true, true],
    ['North', false],
    ['2024', false],
  ])('treats %j as "everyone" = %s', (value, expected) => {
    expect(isAllChoice(value)).toBe(expected);
  });

  it.each([
    ['Region', 'region'],
    ['Wave', 'wave_no'],
    ['Age band', 'age_band'],
  ])('links the %s control to a column and the output then reads it', (name, column) => {
    const out = widget({ id: 'o', type: 'output', run_id: 'r', uses: ['Other'] });
    const linked = linkOutputFilter(out, name, column);
    expect(linked.filter_by).toEqual([{ variable: name, column }]);
    expect(linked.uses).toEqual(['Other', name]);
    const cleared = linkOutputFilter({ ...out, ...linked }, name, null);
    expect(cleared.filter_by).toEqual([]);
    expect(cleared.uses).toEqual(['Other']);
  });

  it('relinking a control swaps its column without doubling the control', () => {
    const out = widget({ id: 'o', type: 'output', run_id: 'r' });
    const first = linkOutputFilter(out, 'Region', 'a');
    const second = linkOutputFilter({ ...out, ...first }, 'Region', 'b');
    expect(second.filter_by).toEqual([{ variable: 'Region', column: 'b' }]);
    expect(second.uses).toEqual(['Region']);
  });

  const control = (variable: string, extra: Partial<AppWidget> = {}) =>
    widget({ id: `c-${variable}`, type: 'control', control: 'select', variable, ...extra });

  it.each([
    [{ Region: 'North' }, ['o1']],
    [{ Region: 'All' }, []],
    [{ Region: '' }, []],
    [{ Region: 'North', Wave: '2' }, ['o1', 'o2']],
    [{ Wave: '2' }, ['o2']],
    [{ Flag: true }, []],
  ])('on open, %j narrows %j', (values, expected) => {
    const widgets = [
      control('Region'),
      control('Wave'),
      control('Flag', { control: 'checkbox' }),
      widget({ id: 'o1', type: 'output', run_id: 'r1', uses: ['Region'] }),
      widget({ id: 'o2', type: 'output', run_id: 'r2', uses: ['Wave'] }),
      widget({ id: 'o3', type: 'output', run_id: 'r3', uses: [] }),
    ];
    expect(outputsToNarrow(widgets, values)).toEqual(expected);
  });

  it('keeps only output ids, and only text answers go to the server', () => {
    const widgets = [
      widget({ id: 'a', type: 'text' }),
      widget({ id: 'b', type: 'output', run_id: 'r' }),
    ];
    expect(onlyOutputs(widgets, ['a', 'b', 'zzz'])).toEqual(['b']);
    expect(onlyOutputs(widgets, [])).toEqual([]);
    expect(narrowingValues({ Region: 'North', Flag: true, Empty: '' })).toEqual({
      Region: 'North',
      Empty: '',
    });
  });
});
