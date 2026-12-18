/**
 * @jest-environment jsdom
 *
 * TEN-130 C2 / QA 17 Dec 23:57: Analyse this survey built 8 tables, then the
 * job died with "The analysis stopped before it finished. Run it again."
 * Report → Overview afterwards stayed on "Checking tables…" with banner book
 * 0 tables, so those 8 tables never reached the Report.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useProjectOverview } from '@/hooks/api/use-project-data';
import { projectQueryKeys } from '@/lib/project-query-cache';
import {
  isSurveyPassLive,
  setSurveyPassLive,
  surveyPassOverviewEpoch,
} from '@/lib/survey-pass-live';
import { bannerBookMembershipIds } from '@/components/flow/export-dialog';
import { reportTableCountLabel } from '@/components/flow/project-tables';
import { SurveyAnalysisChat } from './survey-analysis';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
jest.mock('@/stores/tabs-store', () => ({ useTabsStore: () => ({ tabs: [], activeTabId: '' }) }));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const PROJECT = 'coffee-r20';
const FILE = 'ds-coffee';
const STOPPED = 'The analysis stopped before it finished. Run it again.';

function eightTables() {
  return Array.from({ length: 8 }, (_, index) => ({
    spec_id: `t${index + 1}`,
    label: `Question ${index + 1}`,
    dataset_id: FILE,
    table_number: index + 1,
    stale: false,
  }));
}

function proposal() {
  return {
    n_rows: 800,
    answers: { about: '' },
    selected: { questions: ['Satisfaction'], groups: ['Region'] },
    options: {
      questions: [{ column: 'sat', label: 'Satisfaction' }],
      groups: [{ column: 'region', label: 'Region' }],
      open_ends: [{ column: 'sat_reason', label: 'sat_reason' }],
    },
    include: { data_quality: true, open_end_coding: true, key_findings: true, deck: false },
    steps: [
      { procedure: 'run_data_quality_scan' },
      { procedure: 'banner_table' },
      { procedure: 'code_open_text' },
    ],
  };
}

describe('TEN-130 Report after a survey pass that built tables then stopped', () => {
  afterEach(() => {
    while (isSurveyPassLive()) setSurveyPassLive(false);
  });

  it('reads the 8 tables the pass already saved, instead of the pre-run empty overview', async () => {
    let overviewTables: ReturnType<typeof eightTables> = [];
    const jobs = [
      {
        status: 'running',
        current: 'banner_table',
        message: 'Building the table for question 8 of 8',
        partial: [{ procedure: 'run_data_quality_scan', ok: true }],
      },
      {
        status: 'running',
        current: 'code_open_text',
        message: 'Coding 400 of 800 answers',
        partial: [
          { procedure: 'run_data_quality_scan', ok: true },
          { procedure: 'banner_table', ok: true },
        ],
      },
      { status: 'failed', error: STOPPED, message: STOPPED },
    ];

    mockedFlowJson.mockImplementation(async (path: string) => {
      const url = String(path);
      if (url.includes(`/api/projects/${PROJECT}/overview`)) {
        return { ok: true, tables: overviewTables, findings: [], runs: [] } as never;
      }
      if (url.endsWith('/survey-pass')) return proposal() as never;
      if (url.endsWith('/metadata')) return { columns: [] } as never;
      if (url.endsWith('/survey-pass/run')) return { status: 'pending', job_id: 'job-c2' } as never;
      if (url.includes('/survey-pass/jobs/')) {
        const next = jobs.shift();
        // Tables land while coding is still running, then the worker dies.
        if (next && next.status === 'running' && next.current === 'code_open_text') {
          overviewTables = eightTables();
        }
        return next as never;
      }
      throw new Error(`unexpected ${url}`);
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    // Report was opened before the run, so the empty overview is cached.
    const before = renderHook(() => useProjectOverview(PROJECT, FILE), { wrapper });
    await waitFor(() => {
      expect(before.result.current.data?.tables).toEqual([]);
    });
    before.unmount();

    render(
      <SurveyAnalysisChat
        datasetId={FILE}
        fileName="coffee.csv"
        projectHref={`/flow/p/${PROJECT}`}
        onAsk={jest.fn()}
      />,
      { wrapper }
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByText(STOPPED, {}, { timeout: 8000 })).toBeTruthy();

    // Opening Report afterwards must not keep the pre-run cache.
    const after = renderHook(() => useProjectOverview(PROJECT, FILE), { wrapper });
    await waitFor(() => {
      expect(after.result.current.data?.tables).toHaveLength(8);
    });

    const tables = after.result.current.data?.tables || [];
    const bannerCount = bannerBookMembershipIds({
      listRows: tables.map(row => ({
        spec_id: String(row.spec_id || ''),
        label: String(row.label || ''),
        table_number: Number(row.table_number) || 0,
      })),
      reportDocument: null,
    }).length;
    expect(bannerCount).toBe(8);
    expect(
      reportTableCountLabel({
        opened: 0,
        expected: tables.filter(row => row.spec_id && !row.stale).length,
        total: tables.length,
        settled: false,
      })
    ).not.toBe('Checking tables…');

    // The cached overview Report reads is the post-pass list, not the empty one.
    const cached = client.getQueryData<{ tables?: unknown[] }>(
      projectQueryKeys.overview(PROJECT, FILE, surveyPassOverviewEpoch())
    );
    expect(cached?.tables).toHaveLength(8);
  });
});
