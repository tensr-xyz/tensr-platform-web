import {
  applyReportRefilter,
  formatShareUpdated,
  hiddenRunNotices,
  isEmbeddedOpen,
  viewerBaseLabel,
  relativeTimeLabel,
  recordPublicSharePageTime,
  shareUsageLabel,
  shareUsageOwnerNote,
  shareUsagePageTimeRows,
  publicShareEmbedSnippet,
  publicSharePath,
  publicShareUrl,
} from './public-share';

describe('publicSharePath', () => {
  it('builds the shared output URL path from the token', () => {
    expect(publicSharePath('abc123')).toBe('/s/abc123');
  });
});

describe('formatShareUpdated', () => {
  it('formats an ISO date as day and short month', () => {
    expect(formatShareUpdated('2026-11-21T10:00:00+00:00')).toMatch(/21\s+Nov/);
  });
});

describe('public share viewer helpers', () => {
  it('exports fetch helpers for view, unlock and saved views', async () => {
    const mod = await import('./public-share');
    expect(typeof mod.fetchPublicShareView).toBe('function');
    expect(typeof mod.savePublicShareView).toBe('function');
    expect(typeof mod.unlockPublicShare).toBe('function');
  });
});

describe('publicShareEmbedSnippet', () => {
  it('builds an iframe snippet with the share path and title label', () => {
    const snippet = publicShareEmbedSnippet('tok-9', 'Brand favourability');
    expect(snippet).toContain('/s/tok-9');
    expect(snippet).toContain('title="Brand favourability"');
    expect(snippet).toContain('<iframe');
    expect(snippet).toContain('loading="lazy"');
  });

  it.each(['tok-1', 'a_b-C9', 'zzzzzzzzzzzzzzzzzz'])('marks %s as an embedded open', token => {
    expect(publicShareEmbedSnippet(token)).toContain(`/s/${token}?embed=1"`);
  });

  it('escapes quotes in the title attribute', () => {
    expect(publicShareEmbedSnippet('t1', 'Say "hi"')).toContain('title="Say &quot;hi&quot;"');
  });
});

describe('publicShareUrl', () => {
  it('falls back to the path when window is unavailable in this test env shape', () => {
    expect(publicShareUrl('x')).toMatch(/\/s\/x$/);
  });
});

describe('applyReportRefilter', () => {
  const report = {
    pages: [],
    runs: { a: { base_n: 900 }, b: { base_n: 900 }, c: { base_n: 900 } },
  };

  it.each([
    {
      name: 'replaces refiltered outputs',
      runs: { a: { base_n: 40 } },
      hidden: {},
      keep: ['a', 'b', 'c'],
      aBase: 40,
    },
    {
      name: 'drops hidden outputs instead of showing unfiltered numbers',
      runs: {},
      hidden: { b: 'Too few' },
      keep: ['a', 'c'],
      aBase: 900,
    },
    {
      name: 'hidden wins over a stale refiltered copy',
      runs: { c: { base_n: 3 } },
      hidden: { c: 'Too few' },
      keep: ['a', 'b'],
      aBase: 900,
    },
    {
      name: 'handles an empty response',
      runs: undefined,
      hidden: undefined,
      keep: ['a', 'b', 'c'],
      aBase: 900,
    },
  ])('$name', ({ runs, hidden, keep, aBase }) => {
    const next = applyReportRefilter(report, { runs, hidden });
    expect(Object.keys(next.report.runs || {}).sort()).toEqual(keep);
    expect((next.report.runs?.a as { base_n: number } | undefined)?.base_n ?? aBase).toBe(aBase);
    expect(next.hidden).toEqual(hidden || {});
  });
});

describe('isEmbeddedOpen', () => {
  it.each([
    ['?embed=1', true],
    ['?embed=true', true],
    ['?a=b&embed=1', true],
    ['?embed=0', false],
    ['?embedded=1', false],
    ['', false],
  ])('reads %p', (search, expected) => {
    expect(isEmbeddedOpen(search)).toBe(expected);
  });
});

describe('relativeTimeLabel', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  it.each([
    ['2026-12-02T11:59:50Z', 'just now'],
    ['2026-12-02T11:59:00Z', '1 minute ago'],
    ['2026-12-02T11:15:00Z', '45 minutes ago'],
    ['2026-12-02T10:00:00Z', '2 hours ago'],
    ['2026-12-02T11:00:00Z', '1 hour ago'],
    ['2026-12-01T09:00:00Z', 'yesterday'],
    ['2026-11-27T12:00:00Z', '5 days ago'],
    ['not a date', ''],
    ['', ''],
  ])('labels %p', (iso, expected) => {
    expect(relativeTimeLabel(iso, now)).toBe(expected);
  });
});

describe('shareUsageLabel', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  it.each([
    [undefined, 'Not opened yet'],
    [{ opens: 0 }, 'Not opened yet'],
    [
      { opens: 1, last_opened_at: '2026-12-02T09:00:00Z' },
      'Opened once · 0 unique viewers · last 3 hours ago',
    ],
    [
      { opens: 46, unique_viewers: 0, last_opened_at: '2026-12-02T10:00:00Z' },
      'Opened 46 times · 0 unique viewers · last 2 hours ago',
    ],
    [
      { opens: 8, embedded_opens: 3, unique_viewers: 2, last_opened_at: '2026-12-01T10:00:00Z' },
      'Opened 8 times · 2 unique viewers · 3 embedded · last yesterday',
    ],
    [
      { opens: 4, embedded_opens: 90, unique_viewers: 1, page_seconds_total: 45 },
      'Opened 4 times · 1 unique viewer · 4 embedded · 45s on pages',
    ],
    [
      {
        opens: 6,
        unique_viewers: 3,
        page_seconds_total: 120,
        last_opened_at: '2026-12-02T11:00:00Z',
      },
      'Opened 6 times · 3 unique viewers · 120s / 2 min on pages · last 1 hour ago',
    ],
  ])('summarises %p', (usage, expected) => {
    expect(shareUsageLabel(usage, now)).toBe(expected);
  });
});

describe('shareUsageOwnerNote', () => {
  it('tells the owner their own opens are excluded', () => {
    expect(shareUsageOwnerNote()).toMatch(/private window/i);
    expect(shareUsageOwnerNote()).toMatch(/owner/i);
  });
});

describe('shareUsagePageTimeRows', () => {
  it.each([
    [
      { page_seconds: { 'page-1': 108, overview: 48, empty: 0 } },
      [
        { pageId: 'page-1', seconds: 108, label: 'Page 1' },
        { pageId: 'overview', seconds: 48, label: 'overview' },
      ],
    ],
    [{ page_seconds: {} }, []],
    [undefined, []],
  ])('orders page times for %j', (usage, expected) => {
    expect(shareUsagePageTimeRows(usage)).toEqual(expected);
  });
});

describe('hiddenRunNotices', () => {
  const report = {
    pages: [],
    runs: { a: { title: 'Awareness by brand' }, b: { title: '  ' }, c: {} },
  };

  it.each([
    {
      hidden: { a: 'Too few' },
      expected: { a: { title: 'Awareness by brand', reason: 'Too few' } },
    },
    {
      hidden: { b: 'Fewer than 30' },
      expected: { b: { title: 'This output', reason: 'Fewer than 30' } },
    },
    { hidden: { zzz: 'Gone' }, expected: { zzz: { title: 'This output', reason: 'Gone' } } },
    { hidden: undefined, expected: {} },
  ])('names each hidden output with its reason', ({ hidden, expected }) => {
    expect(hiddenRunNotices(report, hidden)).toEqual(expected);
  });
});

describe('viewerBaseLabel', () => {
  it.each([
    [{ viewer_filter: { base_n: 412 } }, 'Base: 412 respondents'],
    [{ viewer_filter: { base_n: 12034 } }, 'Base: 12,034 respondents'],
    [{ viewer_filter: { base_n: 31.4 } }, 'Base: 31 respondents'],
    [{ viewer_filter: { base_n: 0 } }, ''],
    [{ viewer_filter: {} }, ''],
    [{}, ''],
    [undefined, ''],
  ])('reads the base from %j', (run, expected) => {
    expect(viewerBaseLabel(run as Record<string, unknown> | undefined)).toBe(expected);
  });
});

describe('recordPublicSharePageTime (TEN-171 C7)', () => {
  const originalFetch = global.fetch;
  const originalBeacon = navigator.sendBeacon;

  afterEach(() => {
    global.fetch = originalFetch;
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: originalBeacon,
    });
  });

  it.each([
    ['page-1', 12, undefined as string | undefined],
    ['overview', 3, 'secret'],
    ['tables', 90, ''],
  ])('sendBeacon posts page %s for %s seconds', async (pageId, seconds, password) => {
    const bodies: string[] = [];
    const OriginalBlob = global.Blob;
    global.Blob = class extends OriginalBlob {
      constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        bodies.push(String(parts?.[0] ?? ''));
      }
    } as typeof Blob;
    const urls: string[] = [];
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: (url: string) => {
        urls.push(String(url));
        return true;
      },
    });
    global.fetch = jest.fn();

    try {
      await recordPublicSharePageTime('tok-a', pageId, seconds, password || undefined);
    } finally {
      global.Blob = OriginalBlob;
    }

    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/page-time/);
    expect(bodies).toHaveLength(1);
    const parsed = JSON.parse(bodies[0]) as {
      page_id: string;
      seconds: number;
      password?: string;
    };
    expect(parsed.page_id).toBe(pageId);
    expect(parsed.seconds).toBe(seconds);
    if (password) expect(parsed.password).toBe(password);
    else expect(parsed.password).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('falls back to fetch when sendBeacon is unavailable', async () => {
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: undefined,
    });
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock;

    await recordPublicSharePageTime('tok-b', 'intro', 7, 'pw');

    expect(fetchMock).toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      page_id: 'intro',
      seconds: 7,
      password: 'pw',
    });
  });
});
