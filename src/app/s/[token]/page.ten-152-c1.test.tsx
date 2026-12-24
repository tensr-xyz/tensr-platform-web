/**
 * TEN-152 C1: published Reach overview must re-run when the left rail picks a country.
 * Same data shape as the FT public link QA 17 Dec: thin GET banner shell, All /view
 * bootstrap, then pick United Kingdom on Country of residence.
 *
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PublicSharePage from './page';

jest.mock('next/navigation', () => ({
  useParams: () => ({ token: 'jRabqwxcoWNnICWFANC1yudE' }),
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}));

jest.mock('@/components/organisms/analysis-report-view', () => ({
  AnalysisReportView: () => {
    throw new Error('AnalysisReportView must not render on a public share');
  },
}));

const TOKEN = 'jRabqwxcoWNnICWFANC1yudE';
const CONTROL_ID = 'ctrl-24c8e09424';
const RUN_ID = 'a3041d4f-d259-46cf-a7da-99e7df685d39';

const COUNTRIES = [
  ['1', 'United Kingdom'],
  ['2', 'United States'],
  ['3', 'Germany'],
  ['4', 'France'],
  ['5', 'Italy'],
  ['6', 'Spain'],
  ['7', 'Netherlands'],
  ['8', 'Switzerland'],
  ['9', 'United Arab Emirates'],
  ['10', 'Singapore'],
  ['11', 'Hong Kong'],
  ['12', 'Japan'],
] as const;

function bannerBook(columns: string[], baseN: number) {
  return {
    banner_columns: columns.map(label => ({ id: label, label })),
    rows: [
      {
        id: 'ft',
        label: 'Financial Times',
        kind: 'value',
        cells: columns.map(label => ({
          banner_id: label,
          percent: label === 'United Kingdom' ? 69.2 : 43.2,
          unweighted_n: baseN,
          column_unweighted_n: baseN,
        })),
      },
    ],
    audience_label: 'C-suite',
  };
}

function thinGetRun() {
  return {
    id: RUN_ID,
    title: 'Financial Times × Country of residence',
    op: 'banner_table',
    status: 'complete',
    result: { columns: null, n_used: null, describe: null },
    report: { meta: { analysis_key: 'banner_table' }, tables: [] },
  };
}

function viewedRun(columns: string[], baseN: number, applied: boolean) {
  return {
    id: RUN_ID,
    title: 'Financial Times × Country of residence',
    op: 'banner_table',
    status: 'complete',
    viewer_filter: { applied, base_n: baseN },
    result: bannerBook(columns, baseN),
    report: { meta: { analysis_key: 'banner_table' }, tables: [] },
  };
}

function sharePayload() {
  return {
    password_required: false,
    viewer_mode: 'anonymous',
    share: {
      id: 'share-ft',
      token: TOKEN,
      kind: 'project_link',
      access: 'anonymous',
      role: 'viewer',
    },
    project: {
      id: '9920d269-766f-44ea-9397-4953b8748d17',
      name: 'FT IGI demo v3',
      updated_at: '2026-12-01T07:10:35+00:00',
    },
    workspace: { name: 'Skopos' },
    viewer: {
      explore_mode: false,
      controls: [
        {
          id: CONTROL_ID,
          type: 'dropdown',
          column: 'market',
          label: 'Country of residence',
          all_label: '(All)',
          multi: false,
          options: COUNTRIES.map(([value, label]) => ({ value, label })),
        },
      ],
      saved_views: [{ id: 'view-dd11bff1a3', name: 'US only', values: { [CONTROL_ID]: '2' } }],
    },
    report: {
      pages: [
        {
          id: 'page-1',
          title: 'Board briefing',
          objects: [{ id: 't1', kind: 'text', text: 'Board briefing' }],
        },
        {
          id: 'page-29e64c6704',
          title: 'Reach overview',
          objects: [
            { id: 'h', kind: 'text', text: 'Reach overview' },
            { id: 'tbl', kind: 'table', run_id: RUN_ID },
          ],
        },
        { id: 'page-3', title: 'Page 3', objects: [] },
        { id: 'page-4', title: 'Implications', objects: [] },
        {
          id: 'page-d900014f9f',
          title: 'Audience profile · American C-suite executives (United States, C-suite [NET])',
          objects: [],
        },
      ],
      runs: { [RUN_ID]: thinGetRun() },
      shared_count: 5,
      total_count: 5,
    },
  };
}

const ALL_COLUMNS = ['Total', ...COUNTRIES.map(([, label]) => label)];
const UK_COLUMNS = ['Total', 'United Kingdom'];

type ViewCall = { values: Record<string, unknown> };

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe('TEN-152 C1 published Reach overview country pick', () => {
  const viewCalls: ViewCall[] = [];
  let resolveAll: ((value: unknown) => void) | null = null;

  beforeEach(() => {
    viewCalls.length = 0;
    resolveAll = null;
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/page-time')) return jsonResponse({ ok: true });
      if (url.includes(`/public/shares/${TOKEN}/view`)) {
        const body = JSON.parse(String(init?.body || '{}')) as { values?: Record<string, unknown> };
        const values = body.values || {};
        viewCalls.push({ values });
        const pick = values[CONTROL_ID];
        if (pick === '1') {
          return jsonResponse({
            runs: { [RUN_ID]: viewedRun(UK_COLUMNS, 946, true) },
            hidden: {},
            unfiltered: {},
          });
        }
        // Hold the All bootstrap until the test releases it, matching a slow live /view.
        if (!pick) {
          return new Promise(resolve => {
            resolveAll = () =>
              resolve(
                jsonResponse({
                  runs: { [RUN_ID]: viewedRun(ALL_COLUMNS, 4875, false) },
                  hidden: {},
                  unfiltered: {},
                })
              );
          }) as unknown as Response;
        }
        return jsonResponse({
          runs: { [RUN_ID]: viewedRun(ALL_COLUMNS, 4875, false) },
          hidden: {},
          unfiltered: {},
        });
      }
      if (url.includes(`/public/shares/${TOKEN}`)) {
        return jsonResponse(sharePayload());
      }
      return jsonResponse({});
    }) as unknown as typeof fetch;
  });

  it('re-runs Reach overview when United Kingdom is picked while All is still loading', async () => {
    render(<PublicSharePage />);
    fireEvent.click(await screen.findByRole('button', { name: /2 · Reach overview/ }));
    await waitFor(() => expect(resolveAll).toBeTruthy());

    // QA 17 Dec: pick United Kingdom on the Country of residence rail. The All
    // bootstrap /view is still in flight, which is the live GET thin-shell path.
    const uk = screen.getByRole('button', { name: 'United Kingdom' });
    fireEvent.click(uk);

    await waitFor(() => {
      expect(viewCalls.some(call => call.values[CONTROL_ID] === '1')).toBe(true);
    });
    expect(uk).toHaveAttribute('data-active', 'true');
    expect(await screen.findByText('Base: 946 respondents')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'United States' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'United Kingdom' })).toBeInTheDocument();
    expect(screen.queryByText('Base: 4,875 respondents')).not.toBeInTheDocument();

    resolveAll?.(undefined);
    await waitFor(() => {
      expect(screen.getByText('Base: 946 respondents')).toBeInTheDocument();
    });
    expect(screen.queryByRole('columnheader', { name: 'United States' })).not.toBeInTheDocument();
    expect(uk).toHaveAttribute('data-active', 'true');
  });

  it('keeps a long audience page title inside the rail and drops the [NET] tag', async () => {
    render(<PublicSharePage />);
    const title = await screen.findByRole('button', {
      name: /5 · Audience profile · American C-suite executives/,
    });
    expect(title.textContent).not.toMatch(/\[NET\]/i);
    expect(title.className).toMatch(/pv-page-item/);
  });
});
