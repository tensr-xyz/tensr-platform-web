import {
  attachStoredRuns,
  normalizeStoredAnalysisRun,
  storedRunIsFinished,
  storedRunIsPending,
  storedRunProgress,
  waitForAnalysisRun,
} from '@/lib/analysis-runs';

jest.mock('@/lib/api-client', () => ({
  apiClient: { datasets: { analyze: { get: jest.fn() } } },
}));

import { apiClient } from '@/lib/api-client';

const get = apiClient.datasets.analyze.get as jest.Mock;

function row(status: string | undefined, extra: Record<string, unknown> = {}) {
  return {
    id: 'run-1',
    dataset_id: 'ds-1',
    op: 'batch_tables',
    created_at: '2026-01-01T00:00:00Z',
    ...(status === undefined ? {} : { status }),
    result: {},
    report: {},
    ...extra,
  };
}

function streamed(extra: Record<string, unknown> = {}) {
  return {
    name: 'run_operations',
    procedure: 'batch_tables',
    run_id: 'run-1',
    summary: { pending: true, line: '' },
    result: { run_id: 'run-1', pending: true },
    ...extra,
  };
}

describe('TEN-277: a queued run that is still building or has failed', () => {
  it.each([
    ['pending', true, false],
    ['running', true, false],
    ['PENDING', true, false],
    ['complete', false, true],
    [undefined, false, true],
    ['failed', false, false],
  ])('status %s: pending=%s finished=%s', (status, pending, finished) => {
    const run = normalizeStoredAnalysisRun(row(status as string | undefined));
    expect(storedRunIsPending(run)).toBe(pending);
    expect(storedRunIsFinished(run)).toBe(finished);
  });

  it.each([
    [{ progress_message: '12 of 28 tables' }, '12 of 28 tables'],
    [{ progress_message: 'Scanning 48 of 155 questions' }, 'Scanning 48 of 155 questions'],
    [
      { progress_message: 'Checking 12 of 36 strongest answers' },
      'Checking 12 of 36 strongest answers',
    ],
    [
      { progress_message: '  Scanning 3 of 40 questions  ', tables_done: 1, tables_total: 2 },
      'Scanning 3 of 40 questions',
    ],
    [{ tables_done: 3, tables_total: 9 }, '3 of 9 tables'],
    [{ tables_done: 50, tables_total: 4 }, '4 of 4 tables'],
    [{}, ''],
    [{ tables_done: 2, tables_total: 0 }, ''],
  ])('reads progress %j as "%s"', (result, expected) => {
    expect(storedRunProgress({ result })).toBe(expected);
  });

  it.each([
    { tables: '7 of 20 tables', total: 20 },
    { tables: '1 of 3 tables', total: 3 },
    { tables: '99 of 100 tables', total: 100 },
  ])(
    'a pending run stays a building card with "$tables", never an empty saved output',
    ({ tables }) => {
      const run = normalizeStoredAnalysisRun(
        row('pending', { result: { progress_message: tables, pending: true } })
      )!;
      const [out] = attachStoredRuns([streamed()], [run]) as Array<Record<string, any>>;
      expect(out.summary.pending).toBe(true);
      expect(out.summary.progress_message).toBe(tables);
      expect(out.result.status).toBeUndefined();
      expect(out.result.pending).toBe(true);
      expect(out.ok).not.toBe(false);
    }
  );

  it('a pending run with no progress yet keeps the card pending without a progress line', () => {
    const run = normalizeStoredAnalysisRun(row('running'))!;
    const [out] = attachStoredRuns([streamed()], [run]) as Array<Record<string, any>>;
    expect(out.summary.pending).toBe(true);
    expect(out.summary.progress_message).toBeUndefined();
  });

  it.each([
    ['That table took too long to build and was stopped. Try it again.', 'batch_tables'],
    ['Unknown column q_9', 'banner_table'],
    ['The analysis stopped before it finished. Try it again.', 'frequencies'],
  ])('a failed run shows the reason the run row carries: %s', (error, op) => {
    const run = normalizeStoredAnalysisRun(row('failed', { op, error }))!;
    expect(run.error).toBe(error);
    const [out] = attachStoredRuns([streamed({ procedure: op })], [run]) as Array<
      Record<string, any>
    >;
    expect(out.ok).toBe(false);
    expect(out.error).toBe(error);
    expect(out.summary.error).toBe(error);
    expect(out.summary.pending).toBe(false);
    expect(out.result.status).toBe('failed');
  });

  it('a failed run with no reason says so plainly', () => {
    const run = normalizeStoredAnalysisRun(row('failed'))!;
    const [out] = attachStoredRuns([streamed()], [run]) as Array<Record<string, any>>;
    expect(out.error).toBe('The analysis did not finish.');
  });

  it('a finished run still lands as a saved output with its result', () => {
    const run = normalizeStoredAnalysisRun(
      row('complete', { result: { n_tables: 3, tables: [{}, {}, {}] } })
    )!;
    const [out] = attachStoredRuns([streamed()], [run]) as Array<Record<string, any>>;
    expect(out.ok).toBe(true);
    expect(out.result.status).toBe('complete');
    expect(out.result.result.n_tables).toBe(3);
  });

  it('waitForAnalysisRun reports each poll that finds the run building, then returns the failure', async () => {
    get
      .mockResolvedValueOnce(row('pending', { result: { progress_message: '0 of 10 tables' } }))
      .mockResolvedValueOnce(row('pending', { result: { progress_message: '4 of 10 tables' } }))
      .mockResolvedValueOnce(row('failed', { error: 'Took too long.' }));
    const seen: string[] = [];
    const run = await waitForAnalysisRun('run-1', {
      intervalMs: 0,
      onPending: pending => seen.push(storedRunProgress(pending)),
    });
    expect(seen).toEqual(['0 of 10 tables', '4 of 10 tables']);
    expect(run?.status).toBe('failed');
    expect(run?.error).toBe('Took too long.');
  });

  it('waitForAnalysisRun treats a running run as still building', async () => {
    get.mockReset();
    get.mockResolvedValueOnce(row('running')).mockResolvedValueOnce(row('complete'));
    const run = await waitForAnalysisRun('run-1', { intervalMs: 0 });
    expect(run?.status).toBe('complete');
    expect(get).toHaveBeenCalledTimes(2);
  });
});
