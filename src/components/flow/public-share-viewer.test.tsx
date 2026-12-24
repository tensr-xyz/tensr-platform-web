import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PublicShareViewer, RunBlock } from './public-share-viewer';
import type { PublicSharePayload } from '@/lib/public-share';
import type { PublicViewerControl } from '@/lib/share-viewer-controls';

jest.mock('@/components/organisms/analysis-report-view', () => ({
  AnalysisReportView: () => {
    throw new Error('AnalysisReportView must not render on a public share (TEN-171 C9)');
  },
}));

const bannerRun = {
  id: 'a',
  title: 'Awareness',
  viewer_filter: { base_n: 250 },
  result: {
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'age=young', label: '18–34' },
    ],
    rows: [
      {
        id: 'aware',
        label: 'Aware',
        kind: 'value',
        cells: [
          {
            banner_id: 'total',
            percent: 62,
            unweighted_n: 155,
            column_unweighted_n: 250,
          },
          {
            banner_id: 'age=young',
            percent: 71,
            unweighted_n: 88,
            column_unweighted_n: 124,
          },
        ],
      },
    ],
    weight: { weight_aware: false },
    n_used: 250,
  },
};

const control: PublicViewerControl = {
  id: 'g',
  type: 'dropdown',
  column: 'g',
  label: 'Group',
  allLabel: '(All)',
  multi: false,
  options: [{ value: '1', label: 'North' }],
};

function payload(
  runIds: string[],
  runs: Record<string, Record<string, unknown>>
): PublicSharePayload {
  return {
    share: { id: 's', token: 't', kind: 'project_link', access: 'anonymous' },
    project: { id: 'p', name: 'Tracker' },
    report: {
      pages: [
        {
          id: 'pg1',
          title: 'Page one',
          objects: runIds.map(id => ({ id: `o-${id}`, kind: 'output', run_id: id })),
        },
      ],
      runs,
    },
  };
}

function view(
  extra: Partial<React.ComponentProps<typeof PublicShareViewer>> = {},
  ids = ['a', 'b']
) {
  return render(
    <PublicShareViewer
      token="t"
      payload={payload(ids, {
        a: { id: 'a', title: 'First', viewer_filter: { base_n: 250 }, report: undefined },
      })}
      controls={[control]}
      savedViews={[]}
      filterValues={{}}
      filterBusy={false}
      filterError=""
      onFilterChange={() => undefined}
      onSaveView={() => undefined}
      onApplyView={() => undefined}
      {...extra}
    />
  );
}

describe('PublicShareViewer group switcher', () => {
  it('lists groups down the left and applies a pick', () => {
    const onFilterChange = jest.fn();
    view({
      onFilterChange,
      controls: [
        {
          id: 'g',
          type: 'dropdown',
          column: 'g',
          label: 'Segment',
          allLabel: '(All)',
          multi: false,
          options: [
            { value: 'uk', label: 'UK C-suite' },
            { value: 'us', label: 'US C-suite' },
            { value: 'de', label: 'Germany C-suite' },
          ],
        },
      ],
    });
    expect(screen.getByLabelText('Groups')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'UK C-suite' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'UK C-suite' }));
    expect(onFilterChange).toHaveBeenCalledWith({ g: 'uk' });
    fireEvent.click(screen.getByRole('button', { name: '(All)' }));
    expect(onFilterChange).toHaveBeenCalledWith({});
  });

  it('keeps weighting in the filter bar when groups are on the left', () => {
    view({
      controls: [
        {
          id: 'g',
          type: 'dropdown',
          column: 'g',
          label: 'Segment',
          allLabel: '(All)',
          multi: false,
          options: [{ value: '1', label: 'North' }],
        },
        {
          id: 'wt',
          type: 'weight',
          column: '',
          label: 'Weighting',
          allLabel: '(Saved weighting)',
          multi: false,
          options: [
            { value: 'w1', label: 'Design weight' },
            { value: 'none', label: 'Unweighted' },
          ],
        },
      ],
    });
    expect(screen.getByLabelText('Groups')).toBeInTheDocument();
    expect(screen.getByLabelText('Viewer filters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Weighting filter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Segment filter' })).not.toBeInTheDocument();
  });

  it('shows each re-run output with its own base', () => {
    view();
    expect(screen.getByText('Base: 250 respondents')).toBeInTheDocument();
  });

  it('says why an output is hidden instead of showing unfiltered numbers', () => {
    view({
      hiddenRuns: {
        b: { title: 'Switching intent', reason: 'Not enough people in this group' },
      },
    });
    expect(screen.getByText('Not enough people in this group')).toBeInTheDocument();
    expect(screen.getByText(/Switching intent is hidden/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Widen the filter/i })).toBeInTheDocument();
  });

  it('shows no filter bar when the owner offered none', () => {
    view({ controls: [] });
    expect(screen.queryByLabelText('Viewer filters')).not.toBeInTheDocument();
  });

  it('keeps a page of only hidden outputs from reading as empty', () => {
    view({ hiddenRuns: { z: { title: 'Only chart', reason: 'Too few.' } } }, ['z']);
    expect(screen.queryByText('This page has nothing to show yet.')).not.toBeInTheDocument();
    expect(screen.getByText('Too few.')).toBeInTheDocument();
    expect(screen.getByText(/Only chart is hidden/)).toBeInTheDocument();
  });
});

describe('PublicShareViewer page time (TEN-171 C7)', () => {
  function multiPagePayload(): PublicSharePayload {
    return {
      share: { id: 's', token: 't', kind: 'project_link', access: 'anonymous' },
      project: { id: 'p', name: 'Tracker' },
      report: {
        pages: [
          {
            id: 'pg1',
            title: 'Intro',
            objects: [{ id: 'o-a', kind: 'output', run_id: 'a' }],
          },
          {
            id: 'pg2',
            title: 'Tables',
            objects: [{ id: 'o-b', kind: 'output', run_id: 'b' }],
          },
          {
            id: 'pg3',
            title: 'Summary',
            objects: [{ id: 'o-c', kind: 'output', run_id: 'c' }],
          },
        ],
        runs: {
          a: { id: 'a', title: 'First' },
          b: { id: 'b', title: 'Second' },
          c: { id: 'c', title: 'Third' },
        },
        shared_count: 3,
        total_count: 3,
      },
    };
  }

  it('heartbeats 1s on open and flushes on page change', () => {
    const onPageTime = jest.fn();
    render(
      <PublicShareViewer
        token="t"
        payload={multiPagePayload()}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
        onPageTime={onPageTime}
      />
    );
    expect(onPageTime).toHaveBeenCalledWith('pg1', 1);
    onPageTime.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /2 · Tables/ }));
    expect(onPageTime).toHaveBeenCalled();
    const flushed = onPageTime.mock.calls.some(
      (call: unknown[]) => call[0] === 'pg1' && Number(call[1]) >= 1
    );
    expect(flushed).toBe(true);
    expect(onPageTime).toHaveBeenCalledWith('pg2', 1);
  });

  it('flushes with unload on pagehide after browsing pages', () => {
    const onPageTime = jest.fn();
    render(
      <PublicShareViewer
        token="t"
        payload={multiPagePayload()}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
        onPageTime={onPageTime}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /2 · Tables/ }));
    fireEvent.click(screen.getByRole('button', { name: /3 · Summary/ }));
    onPageTime.mockClear();
    fireEvent(window, new Event('pagehide'));
    expect(onPageTime).toHaveBeenCalled();
    const unload = onPageTime.mock.calls.find(
      (call: unknown[]) =>
        call[0] === 'pg3' && Number(call[1]) >= 1 && (call[2] as { unload?: boolean })?.unload
    );
    expect(unload).toBeTruthy();
  });

  it('flushes with unload when the tab becomes hidden', () => {
    const onPageTime = jest.fn();
    render(
      <PublicShareViewer
        token="t"
        payload={multiPagePayload()}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
        onPageTime={onPageTime}
      />
    );
    onPageTime.mockClear();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    fireEvent(document, new Event('visibilitychange'));
    expect(onPageTime).toHaveBeenCalledWith(
      'pg1',
      expect.any(Number),
      expect.objectContaining({ unload: true })
    );
  });

  it('does not count a background tab after the page was hidden', () => {
    jest.useFakeTimers();
    const onPageTime = jest.fn();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    render(
      <PublicShareViewer
        token="t"
        payload={multiPagePayload()}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
        onPageTime={onPageTime}
      />
    );
    onPageTime.mockClear();
    jest.advanceTimersByTime(5000);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    fireEvent(document, new Event('visibilitychange'));
    jest.advanceTimersByTime(2 * 60 * 60 * 1000);
    fireEvent(window, new Event('pagehide'));
    const seconds = onPageTime.mock.calls
      .filter((call: unknown[]) => call[0] === 'pg1')
      .reduce((sum: number, call: unknown[]) => sum + Number(call[1] || 0), 0);
    expect(seconds).toBeGreaterThanOrEqual(5);
    expect(seconds).toBeLessThan(30);
    jest.useRealTimers();
  });

  it('stops counting after the viewer goes idle', () => {
    jest.useFakeTimers();
    const onPageTime = jest.fn();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    render(
      <PublicShareViewer
        token="t"
        payload={multiPagePayload()}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
        onPageTime={onPageTime}
      />
    );
    onPageTime.mockClear();
    jest.advanceTimersByTime(11 * 60_000);
    fireEvent(window, new Event('pagehide'));
    const seconds = onPageTime.mock.calls
      .filter((call: unknown[]) => call[0] === 'pg1')
      .reduce((sum: number, call: unknown[]) => sum + Number(call[1] || 0), 0);
    expect(seconds).toBeLessThanOrEqual(60);
    expect(seconds).toBeGreaterThanOrEqual(1);
    jest.useRealTimers();
  });
});

describe('PublicShareViewer number drill-down (TEN-171)', () => {
  it('lets a viewer open number detail from a published report table', () => {
    view(
      {
        payload: payload(['a'], { a: bannerRun }),
      },
      ['a']
    );
    expect(screen.getByTestId('public-share-drill')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Aware · 18–34' }));
    const dialog = screen.getByLabelText('Number trace');
    expect(dialog.querySelector('.number-trace-value')?.textContent).toBe('71%');
    expect(within(dialog).getByText('Aware · 18–34')).toBeInTheDocument();
    expect(within(dialog).getByText(/250 respondents/)).toBeInTheDocument();
    expect(within(dialog).getByText(/88 of 124/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show the .* respondents/i })).toBeNull();
  });

  it('drills a shared single-output link the same way', () => {
    render(<RunBlock run={bannerRun} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aware · Total' }));
    const dialog = screen.getByLabelText('Number trace');
    expect(dialog.querySelector('.number-trace-value')?.textContent).toBe('62%');
  });

  it('lets a viewer switch a published table to a chart', () => {
    const viz: PublicViewerControl = {
      id: 'viz',
      type: 'visualization',
      column: '',
      label: 'Show as',
      allLabel: '(All)',
      multi: false,
      options: [
        { value: 'table', label: 'Table' },
        { value: 'column', label: 'Column' },
      ],
    };
    render(
      <PublicShareViewer
        token="t"
        payload={payload(['a'], { a: bannerRun })}
        controls={[viz]}
        savedViews={[]}
        filterValues={{ viz: 'column' }}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
      />
    );
    expect(screen.getByRole('group', { name: 'Show as' })).toBeInTheDocument();
    expect(screen.getByTestId('public-share-chart')).toBeInTheDocument();
    expect(screen.queryByTestId('public-share-drill')).not.toBeInTheDocument();
  });

  it('shows only the embedded object when the snippet names one', () => {
    render(
      <PublicShareViewer
        token="t"
        embedded
        objectId="b"
        payload={{
          share: { id: 's', token: 't', kind: 'project_link', access: 'anonymous' },
          project: { id: 'p', name: 'Tracker' },
          report: {
            pages: [
              {
                id: 'pg1',
                title: 'Reach overview',
                objects: [
                  { id: 'o-a', kind: 'output', run_id: 'a' },
                  { id: 'o-b', kind: 'output', run_id: 'b' },
                ],
              },
            ],
            runs: {
              a: { id: 'a', title: 'Awareness by region' },
              b: { id: 'b', title: 'Financial Times by country' },
            },
          },
        }}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
      />
    );
    expect(document.querySelectorAll('.pv-run')).toHaveLength(1);
    expect(document.querySelector('.pv-run')).toHaveAttribute('data-run', 'b');
    expect(screen.queryByText('Awareness by region')).not.toBeInTheDocument();
  });

  it('falls back to plain tables — never the author analysis report card', () => {
    render(
      <RunBlock
        run={{
          id: 'x',
          report: {
            meta: {
              title: 'Regression',
              generated_at: '2026-01-01',
              rows_dataset: 10,
              analysis_key: 'linear_regression',
            },
            tables: [
              { title: 'Coefficients', columns: ['Term', 'B'], rows: [['(Intercept)', '1']] },
            ],
            summary: 'ok',
            answer: 'Running banner table with stub rows as requested',
            analysis_log: 'MODEL finish {{table:r1}}',
            trust: {
              notes: ['Traceability unknown. This run has no stored provenance.'],
              warnings: [],
            },
          },
        }}
      />
    );
    expect(screen.queryByTestId('public-share-drill')).toBeNull();
    expect(screen.getByText('Coefficients')).toBeInTheDocument();
    expect(screen.getByText('(Intercept)')).toBeInTheDocument();
    expect(screen.queryByText(/Traceability/i)).toBeNull();
    expect(screen.queryByText(/MODEL finish/i)).toBeNull();
    expect(screen.queryByText(/Approach/i)).toBeNull();
  });

  it('never shows analysis log, provenance or approach on a public link without a banner book', () => {
    render(
      <RunBlock
        run={{
          id: 'loggy',
          report: {
            meta: {
              title: 'Country table',
              generated_at: '2026-01-01',
              rows_dataset: 50,
              analysis_key: 'banner_table',
            },
            tables: [{ title: 'Reach', columns: ['', 'US'], rows: [['Selected', '37.1% idx 86']] }],
            summary: 'ok',
            analysis_log: 'MODEL finish {{r1.n_used}} {{table:r1}}',
            session_trace: 'I have not yet read the per-country percentages',
            answer: 'Running banner table with stub rows and market banner columns',
            trust: { notes: ['Traceability unknown.'], warnings: [] },
          },
        }}
      />
    );
    expect(screen.getByText('Reach')).toBeInTheDocument();
    expect(screen.getByText('37.1% idx 86')).toBeInTheDocument();
    expect(screen.queryByText(/Traceability unknown/i)).toBeNull();
    expect(screen.queryByText(/MODEL finish/i)).toBeNull();
    expect(screen.queryByText(/Not verified against R/i)).toBeNull();
    expect(screen.queryByText(/Analysis report/i)).toBeNull();
  });

  it('shows only the table for a means run without ticket wording', () => {
    render(
      <RunBlock
        run={{
          id: 'means-run',
          report: {
            meta: {
              title: 'Spend',
              generated_at: '2026-01-01',
              rows_dataset: 80,
              analysis_key: 'means',
            },
            tables: [
              { title: 'By region', columns: ['Region', 'Mean'], rows: [['North', '12.4']] },
            ],
            summary: 'Region means',
            approach: { plan: 'compare means' },
            interpretation: 'North is higher',
            plugin_verification: { status: 'unknown' },
          },
        }}
      />
    );
    expect(screen.getByText('By region')).toBeInTheDocument();
    expect(screen.getByText('12.4')).toBeInTheDocument();
    expect(screen.queryByText(/compare means/i)).toBeNull();
    expect(screen.queryByText(/North is higher/i)).toBeNull();
    expect(screen.queryByText(/Traceability/i)).toBeNull();
  });

  it.each([
    {
      name: 'banner crosstab sentence + Stub + syntax',
      summary: 'Banner crosstab of Brand by Market A and Market B with column percentages',
      tables: [
        {
          title: 'Stub',
          columns: ['Stub', 'United States'],
          rows: [
            ['Selected', '37.1%'],
            ['idx', '86'],
            ['DEFF', '1.2'],
          ],
        },
        {
          title: 'Equivalent R and SPSS syntax',
          columns: ['Language', 'Syntax'],
          rows: [['R', 'read.csv("prepared_upload.csv")']],
        },
      ],
      forbidden: [
        /Banner crosstab/i,
        /^Stub$/i,
        /Equivalent R and SPSS syntax/i,
        /prepared_upload\.csv/i,
        /DEFF/i,
      ],
    },
    {
      name: 'weighted preference sentence + Stubs',
      summary: 'Weighted banner of Preference by age bands',
      tables: [
        {
          title: 'Stubs',
          columns: ['Stub', '18–34'],
          rows: [
            ['Yes', '22%'],
            ['idx', '91'],
          ],
        },
        {
          title: 'R syntax',
          columns: ['Code'],
          rows: [["read.csv('internal_file.csv')"]],
        },
      ],
      forbidden: [/Weighted banner/i, /^Stubs$/i, /R syntax/i, /internal_file\.csv/i],
    },
    {
      name: 'means keeps result table only',
      summary: 'Mean spend by region across the sample',
      tables: [
        { title: 'By region', columns: ['Region', 'Mean'], rows: [['North', '12.4']] },
        {
          title: 'Equivalent R and SPSS syntax',
          columns: ['Language', 'Syntax'],
          rows: [['SPSS', "GET FILE='wave.sav'."]],
        },
      ],
      forbidden: [/Mean spend by region/i, /Equivalent R and SPSS syntax/i, /wave\.sav/i],
      keep: 'By region',
    },
  ])('All view never shows analysis dump ($name)', ({ summary, tables, forbidden, keep }) => {
    render(
      <RunBlock
        run={{
          id: 'all-view',
          op: 'banner_table',
          report: {
            meta: {
              title: 'Reach',
              generated_at: '2026-01-01',
              rows_dataset: 100,
              analysis_key: 'banner_table',
            },
            summary,
            tables,
          },
        }}
      />
    );
    for (const pattern of forbidden) {
      expect(screen.queryByText(pattern)).toBeNull();
    }
    if (keep) expect(screen.getByText(keep)).toBeInTheDocument();
  });
});

describe('PublicShareViewer page rail', () => {
  it('keeps a long published page title fully in the rail', () => {
    const title = 'Audience profile · American C-suite executives (United States, C-suite [NET])';
    render(
      <PublicShareViewer
        token="t"
        payload={{
          share: { id: 's', token: 't', kind: 'project_link', access: 'anonymous' },
          project: { id: 'p', name: 'FT IGI demo v3' },
          report: {
            pages: [
              { id: 'pg1', title: 'Board briefing', objects: [] },
              { id: 'pg5', title, objects: [] },
            ],
            runs: {},
          },
        }}
        controls={[]}
        savedViews={[]}
        filterValues={{}}
        filterBusy={false}
        filterError=""
        onFilterChange={() => undefined}
        onSaveView={() => undefined}
        onApplyView={() => undefined}
      />
    );
    // Readers see the title without the [NET] tag; the rail still wraps the whole line.
    expect(
      screen.getByRole('button', {
        name: '2 · Audience profile · American C-suite executives (United States, C-suite)',
      })
    ).toBeInTheDocument();
    const css = readFileSync(join(__dirname, '../../app/invite/invite.css'), 'utf8');
    const rule = css.match(/\.pv-pages \.pv-page-item \{[^}]+\}/);
    expect(rule?.[0]).toMatch(/white-space:\s*normal/);
    expect(rule?.[0]).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
