import {
  applyReportRefilter,
  formatShareUpdated,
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
