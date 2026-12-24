/**
 * @jest-environment node
 */
import {
  asPendingTablePayload,
  fetchExternalTableBook,
  isExternalTablePayload,
  isPendingTablePayload,
  isUsableTableBook,
  resolveTablePayload,
  resolveTablePayloadRetry,
} from '@/lib/tables-async';

jest.mock('@/lib/analysis-runs', () => ({
  waitForAnalysisRun: jest.fn(),
}));

import { waitForAnalysisRun } from '@/lib/analysis-runs';

const wait = waitForAnalysisRun as jest.Mock;

describe('tables-async (TEN-274 / TEN-154 C5)', () => {
  beforeEach(() => {
    wait.mockReset();
    jest.restoreAllMocks();
  });

  it.each([
    [{ status: 'pending', run_id: 'r1' }, true],
    [{ status: 'Pending', run_id: 'abc' }, true],
    [{ status: 'queued', run_id: 'q1' }, true],
    [{ status: 'running', id: 'run-from-id' }, true],
    [{ ok: true, rows: [] }, false],
    [{ status: 'pending' }, false],
    [{ status: 'complete', run_id: 'r1' }, false],
    [null, false],
  ])('isPendingTablePayload(%j) → %s', (body, expected) => {
    expect(isPendingTablePayload(body as never)).toBe(expected);
  });

  it.each([
    {
      name: '202 with only run_id',
      body: { run_id: 'run-thin' },
      httpStatus: 202,
      want: 'run-thin',
    },
    {
      name: 'pending status',
      body: { status: 'pending', run_id: 'run-p' },
      httpStatus: 200,
      want: 'run-p',
    },
    {
      name: 'queued alias',
      body: { status: 'Queued', run_id: 'run-q' },
      want: 'run-q',
    },
  ])('asPendingTablePayload: $name', ({ body, httpStatus, want }) => {
    const pending = asPendingTablePayload(body, httpStatus);
    expect(pending?.run_id).toBe(want);
    expect(pending?.status).toBe('pending');
  });

  it.each([
    {
      name: 'stub + banners',
      body: {
        spec: { stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
        banner_columns: [{ id: 'age' }],
        rows: [{ id: 'r1', cells: [] }],
      },
      ok: true,
    },
    {
      name: 'pending envelope',
      body: { status: 'pending', run_id: 'r1' },
      ok: false,
    },
    {
      name: 'offload stub',
      body: { result_offloaded: true, run_id: 'r1' },
      ok: false,
    },
    {
      name: 'empty shell',
      body: { ok: true, rows: [], banner_columns: [] },
      ok: false,
    },
  ])('isUsableTableBook: $name → $ok', ({ body, ok }) => {
    expect(isUsableTableBook(body)).toBe(ok);
  });

  it.each([
    [{ status: 'external', book_url: 'https://s3.example/a.json' }, true],
    [{ status: 'External', book_url: 'https://s3.example/b.json' }, true],
    [{ status: 'external', result_url: 'https://s3.example/run.json' }, true],
    [{ status: 'external' }, false],
    [{ status: 'pending', run_id: 'r1', book_url: 'https://s3.example/a.json' }, false],
    [{ ok: true, rows: [] }, false],
    [null, false],
  ])('isExternalTablePayload(%j) → %s', (body, expected) => {
    expect(isExternalTablePayload(body as never)).toBe(expected);
  });

  it('passes through a finished book without polling', async () => {
    const book = { ok: true, rows: [{ id: 'a' }] };
    await expect(resolveTablePayload(book)).resolves.toEqual(book);
    expect(wait).not.toHaveBeenCalled();
  });

  it('polls a pending run and returns the worker book', async () => {
    wait.mockResolvedValue({
      id: 'run-9',
      status: 'complete',
      result: { ok: true, rows: [{ id: 'row-1', cells: [{ column_percent: 12 }] }] },
    });
    const out = await resolveTablePayload({ status: 'pending', run_id: 'run-9' });
    expect(wait).toHaveBeenCalledWith(
      'run-9',
      expect.objectContaining({ intervalMs: 400, maxIntervalMs: 1000 })
    );
    expect(out.rows).toHaveLength(1);
  });

  it('throws 202 when the worker marks the run failed so the client can re-GET the cache', async () => {
    wait.mockResolvedValue({ id: 'run-9', status: 'failed', result: {} });
    await expect(resolveTablePayload({ status: 'pending', run_id: 'run-9' })).rejects.toMatchObject(
      {
        message: expect.stringMatching(/could not build/i),
        status: 202,
      }
    );
  });

  it.each([
    'Columns not in dataset: sat_reason_codes',
    'Columns not in dataset: coded_oe_brand, wave_tag',
  ])('maps missing-column worker failures to 400 so the open stops (%s)', async detail => {
    wait.mockResolvedValue({ id: 'run-miss', status: 'failed', error: detail });
    await expect(
      resolveTablePayload({ status: 'pending', run_id: 'run-miss' })
    ).rejects.toMatchObject({ status: 400, message: detail });
  });

  it.each([
    {
      name: 'fingerprint in error',
      error:
        'This table was built against dataset ds-a (fingerprint aaa). The current data no longer matches (fingerprint bbb).',
    },
    {
      name: 'built against in result.detail',
      error: '',
      result: {
        detail: 'The stored spec was not mutated. Rebuild against the current dataset version.',
      },
    },
    {
      name: 'fingerprint phrase only',
      error: 'fingerprint mismatch on open',
    },
  ])('maps fingerprint worker failures to 409 for rebuild ($name)', async ({ error, result }) => {
    wait.mockResolvedValue({
      id: 'run-fp',
      status: 'failed',
      error,
      result: result || {},
    });
    await expect(
      resolveTablePayload({ status: 'pending', run_id: 'run-fp' })
    ).rejects.toMatchObject({ status: 409 });
  });

  it('throws when the poll ends still pending', async () => {
    wait.mockResolvedValue({ id: 'run-9', status: 'pending', result: {} });
    await expect(resolveTablePayload({ status: 'pending', run_id: 'run-9' })).rejects.toThrow(
      /still building/i
    );
  });

  it.each([
    {
      name: 'offload stub with no rows',
      result: { result_offloaded: true, run_id: 'run-thin' },
    },
    {
      name: 'empty ok shell',
      result: { ok: true, rows: [], banner_columns: [] },
    },
    {
      name: 'missing result object',
      result: null,
    },
  ])('rejects a completed run that is not a usable table ($name)', async ({ result }) => {
    wait.mockResolvedValue({
      id: 'run-9',
      status: 'complete',
      result: result as never,
    });
    await expect(
      resolveTablePayload({ status: 'pending', run_id: 'run-9' }, { httpStatus: 202 })
    ).rejects.toThrow(/could not open/i);
  });

  it('polls when HTTP 202 only carries run_id (no status field)', async () => {
    wait.mockResolvedValue({
      id: 'run-202',
      status: 'complete',
      result: {
        ok: true,
        spec: { id: 'spec-t1', stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
        banner_columns: [{ id: 'age', label: 'Age' }],
        rows: [{ id: 'r1', label: 'Row', cells: [{ banner_id: 'age', percent: 10 }] }],
      },
    });
    const out = await resolveTablePayload({ run_id: 'run-202' }, { httpStatus: 202 });
    expect(wait).toHaveBeenCalledWith('run-202', expect.any(Object));
    expect(isUsableTableBook(out)).toBe(true);
  });

  it.each([
    {
      name: 'weighted banner',
      envelope: {
        status: 'external',
        book_url: 'https://s3.example/weighted.json',
        spec_id: 'spec-w',
        title: 'Brand reach by market',
      },
      book: {
        ok: true,
        title: 'Brand reach by market',
        rows: [{ id: 'r1', label: 'FT', cells: [{ column_percent: 22.5 }] }],
        weight: { weight_aware: true },
      },
    },
    {
      name: 'unweighted frequencies',
      envelope: {
        status: 'external',
        book_url: 'https://s3.example/unweighted.json',
        spec_id: 'spec-u',
      },
      book: {
        ok: true,
        rows: [
          { id: 'r1', label: 'Yes', cells: [{ column_percent: 40 }] },
          { id: 'r2', label: 'No', cells: [{ column_percent: 60 }] },
        ],
      },
    },
    {
      name: 'multi-stub grid without spec_id on the stored book',
      envelope: {
        status: 'external',
        book_url: 'https://s3.example/grid.json',
        spec_id: 'spec-grid',
        title: 'Attitudes grid',
      },
      book: {
        ok: true,
        title: 'Attitudes grid',
        rows: Array.from({ length: 5 }, (_, i) => ({
          id: `r${i}`,
          label: `Item ${i}`,
          cells: [{ column_percent: 10 + i }],
        })),
      },
      expectSpecId: 'spec-grid',
    },
  ])('fetches an external book for $name', async ({ envelope, book, expectSpecId }) => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(book), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const out = await resolveTablePayload(envelope);
    expect(global.fetch).toHaveBeenCalledWith(
      envelope.book_url,
      expect.objectContaining({ method: 'GET', cache: 'no-store' })
    );
    expect(out.rows).toEqual(book.rows);
    if (expectSpecId) {
      expect(out.spec_id).toBe(expectSpecId);
      expect(out.table_spec_id).toBe(expectSpecId);
    }
  });

  it('follows an external book nested on a completed analysis run', async () => {
    wait.mockResolvedValue({
      id: 'run-ext',
      status: 'complete',
      result: {
        status: 'external',
        book_url: 'https://s3.example/from-run.json',
        spec_id: 'spec-run',
      },
    });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          spec_id: 'spec-run',
          rows: [{ id: 'a', cells: [{ column_percent: 5 }] }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const out = await resolveTablePayload({ status: 'pending', run_id: 'run-ext' });
    expect(out.spec_id).toBe('spec-run');
    expect(out.rows).toHaveLength(1);
  });

  it.each([403, 404, 500])('surfaces a clear error when book_url returns %s', async status => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('nope', { status }));
    await expect(
      fetchExternalTableBook({
        status: 'external',
        book_url: 'https://s3.example/gone.json',
      })
    ).rejects.toThrow(/table|expired|open/i);
  });

  it('retries a thin completed poll until the table book is usable (TEN-163 C7)', async () => {
    const usable = {
      ok: true,
      spec: { id: 'spec-t9', stubs: [{ column: 'satisfaction' }], banners: [{ column: 'region' }] },
      banner_columns: [{ id: 'region', label: 'Region' }],
      rows: [{ id: 'r1', label: 'Row', cells: [{ banner_id: 'region', percent: 20 }] }],
      base_population: 'asked',
    };
    wait
      .mockResolvedValueOnce({
        id: 'run-asked',
        status: 'complete',
        result: { result_offloaded: true, run_id: 'run-asked' },
      })
      .mockResolvedValueOnce({
        id: 'run-asked',
        status: 'complete',
        result: usable,
      });
    const out = await resolveTablePayloadRetry(
      { status: 'pending', run_id: 'run-asked' },
      { httpStatus: 202, delayMs: 0 }
    );
    expect(out.base_population).toBe('asked');
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('surfaces a hard analysis-run fetch failure instead of spinning (TEN-273 C7)', async () => {
    wait.mockRejectedValue(
      Object.assign(new Error('That result is too large to send in one piece.'), { status: 413 })
    );
    await expect(resolveTablePayload({ status: 'pending', run_id: 'run-413' })).rejects.toThrow(
      /too large/i
    );
  });
});
