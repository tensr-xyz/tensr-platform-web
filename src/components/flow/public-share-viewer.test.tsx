import { render, screen } from '@testing-library/react';
import { PublicShareViewer } from './public-share-viewer';
import type { PublicSharePayload } from '@/lib/public-share';
import type { PublicViewerControl } from '@/lib/share-viewer-controls';

jest.mock('@/components/organisms/analysis-report-view', () => ({
  AnalysisReportView: () => <div>report</div>,
}));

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
  it('shows the filter bar above a published report page', () => {
    view();
    expect(screen.getByLabelText('Viewer filters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Group filter' })).toBeInTheDocument();
  });

  it('shows each re-run output with its own base', () => {
    view();
    expect(screen.getByText('Base: 250 respondents')).toBeInTheDocument();
  });

  it('says why an output is hidden instead of showing unfiltered numbers', () => {
    view({
      hiddenRuns: {
        b: { title: 'Switching intent', reason: 'Fewer than 30 respondents match those filters.' },
      },
    });
    expect(screen.getByText('Switching intent')).toBeInTheDocument();
    expect(screen.getByText(/Fewer than 30 respondents match/)).toBeInTheDocument();
  });

  it('shows no filter bar when the owner offered none', () => {
    view({ controls: [] });
    expect(screen.queryByLabelText('Viewer filters')).not.toBeInTheDocument();
  });

  it('keeps a page of only hidden outputs from reading as empty', () => {
    view({ hiddenRuns: { z: { title: 'Only chart', reason: 'Too few.' } } }, ['z']);
    expect(screen.queryByText('This page has nothing to show yet.')).not.toBeInTheDocument();
    expect(screen.getByText('Only chart')).toBeInTheDocument();
  });
});
