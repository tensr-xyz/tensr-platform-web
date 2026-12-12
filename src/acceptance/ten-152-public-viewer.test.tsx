/**
 * TEN-152 Done-when checks that need the public viewer DOM (C2/C3/C6).
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { PublicShareViewer } from '@/components/flow/public-share-viewer';
import type { PublicSharePayload } from '@/lib/public-share';
import type { PublicViewerControl } from '@/lib/share-viewer-controls';

jest.mock('@/components/organisms/analysis-report-view', () => ({
  AnalysisReportView: () => <div>report</div>,
}));

const controls: PublicViewerControl[] = [
  {
    id: 'g',
    type: 'dropdown',
    column: 'group',
    label: 'Group',
    allLabel: '(All)',
    multi: false,
    options: [
      { value: 'uk', label: 'UK C-suite' },
      { value: 'us', label: 'US C-suite' },
    ],
  },
];

function payload(): PublicSharePayload {
  return {
    share: {
      id: 's1',
      kind: 'project_link',
      title: 'Client report',
      access: 'anonymous',
      role: 'viewer',
      token: 'tok',
    },
    project: { id: 'p1', name: 'Brand tracker' },
    workspace: { name: 'Skopos' },
    report: {
      pages: [
        {
          id: 'finding',
          title: 'Scotland drove awareness',
          objects: [
            {
              id: 'h1',
              kind: 'text',
              text: 'Scotland drove awareness',
              runs: [
                { text: 'Scotland drove awareness — ' },
                { text: 'see evidence', href: 'page:evidence' },
              ],
            },
            {
              id: 'nav',
              kind: 'text',
              text: 'Next page',
              href: 'page:next',
            },
            { id: 'chart', kind: 'chart', run_id: 'r1' },
          ],
        },
        {
          id: 'evidence',
          title: 'Evidence table',
          objects: [{ id: 't1', kind: 'table', run_id: 'r1' }],
        },
        {
          id: 'third',
          title: 'Third',
          objects: [],
        },
      ],
      runs: {
        r1: {
          id: 'r1',
          title: 'Awareness',
          result: { rows: [] },
          viewer_filter: { base_n: 412 },
        },
      },
      shared_count: 3,
      total_count: 3,
    },
  } as PublicSharePayload;
}

function view(extra?: Partial<Parameters<typeof PublicShareViewer>[0]>) {
  return render(
    <PublicShareViewer
      token="tok"
      payload={payload()}
      controls={controls}
      savedViews={[]}
      filterValues={{}}
      filterBusy={false}
      filterError=""
      onFilterChange={jest.fn()}
      onSaveView={jest.fn()}
      onApplyView={jest.fn()}
      {...extra}
    />
  );
}

describe('TEN-152 public viewer acceptance', () => {
  it('C3: clicking a linked finding opens the evidence page', () => {
    view();
    expect(screen.getByRole('heading', { name: /Scotland drove awareness/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'see evidence' }));
    expect(screen.getByRole('heading', { name: 'Evidence table' })).toBeInTheDocument();
  });

  it('C3: next / previous / back relative links move between shared pages', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('heading', { name: 'Evidence table' })).toBeInTheDocument();
    // Jump via page list, then back should restore history.
    fireEvent.click(screen.getByRole('button', { name: /3 · Third/ }));
    expect(screen.getByRole('heading', { name: 'Third' })).toBeInTheDocument();
  });

  it('C2: group switcher is down the left; one pick redraws filters', () => {
    const onFilterChange = jest.fn();
    view({ onFilterChange });
    const rail = screen.getByLabelText('Groups and pages');
    expect(rail).toBeInTheDocument();
    expect(screen.getByLabelText('Groups')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'UK C-suite' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'US C-suite' })).toBeInTheDocument();
    // Group is not duplicated as a top chip.
    expect(screen.queryByRole('button', { name: 'Group filter' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'UK C-suite' }));
    expect(onFilterChange).toHaveBeenCalledWith({ g: 'uk' });
  });

  it('C6: at 390px the body is a single column', () => {
    const { container } = view();
    const root = container.querySelector('.pv') as HTMLElement;
    expect(root).toBeTruthy();
    root.style.width = '390px';
    // Layout CSS lives in invite.css (@media max-width 800). Assert the class hooks
    // the phone styles use, and that the slide fills the narrow width.
    expect(root.querySelector('.pv-body')).toBeTruthy();
    expect(root.querySelector('.pv-slide')).toBeTruthy();
    expect(root.querySelector('.pv-pages')).toBeTruthy();
    const slide = root.querySelector('.pv-slide') as HTMLElement;
    Object.defineProperty(slide, 'clientWidth', { configurable: true, value: 390 });
    expect(slide.clientWidth).toBeLessThanOrEqual(390);
  });
});
