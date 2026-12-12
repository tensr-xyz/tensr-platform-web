import { fireEvent, render, screen, within } from '@testing-library/react';
import { PublicShareViewer, RunBlock } from './public-share-viewer';
import type { PublicSharePayload } from '@/lib/public-share';
import type { PublicViewerControl } from '@/lib/share-viewer-controls';
import type { AnalysisReport } from '@/lib/analysis-report-types';

const receivedReports: AnalysisReport[] = [];

jest.mock('@/components/organisms/analysis-report-view', () => ({
  AnalysisReportView: ({ report }: { report: AnalysisReport }) => {
    receivedReports.push(report);
    return <div>report</div>;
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
    expect(within(dialog).getByText('71%')).toBeInTheDocument();
    expect(within(dialog).getByText('Aware · 18–34')).toBeInTheDocument();
    expect(within(dialog).getByText(/88 of 124/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show the .* respondents/i })).toBeNull();
  });

  it('drills a shared single-output link the same way', () => {
    render(<RunBlock run={bannerRun} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aware · Total' }));
    expect(within(screen.getByLabelText('Number trace')).getByText('62%')).toBeInTheDocument();
  });

  it('still falls back to the report view when there is no banner book', () => {
    render(
      <RunBlock
        run={{
          id: 'x',
          report: {
            meta: { title: 'Regression', generated_at: '2026-01-01', rows_dataset: 10 },
            tables: [],
            summary: 'ok',
          },
        }}
      />
    );
    expect(screen.getByText('report')).toBeInTheDocument();
    expect(screen.queryByTestId('public-share-drill')).toBeNull();
  });

  it('never passes analysis_log or session_trace into the report view on a public link', () => {
    receivedReports.length = 0;
    render(
      <RunBlock
        run={{
          id: 'loggy',
          report: {
            meta: { title: 'Country table', generated_at: '2026-01-01', rows_dataset: 50 },
            tables: [{ title: 't', columns: ['A'], rows: [['1']] }],
            summary: 'ok',
            analysis_log: 'MODEL finish {{r1.n_used}} {{table:r1}}',
            session_trace: 'I have not yet read the per-country percentages',
          },
        }}
      />
    );
    expect(screen.getByText('report')).toBeInTheDocument();
    expect(receivedReports).toHaveLength(1);
    expect(receivedReports[0].analysis_log).toBeUndefined();
    expect(receivedReports[0].session_trace).toBeUndefined();
    expect(receivedReports[0].meta.title).toBe('Country table');
  });
});
