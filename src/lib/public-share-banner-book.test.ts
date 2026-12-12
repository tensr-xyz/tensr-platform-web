import {
  bannerBookFromPublicRun,
  publicRunNeedsViewBootstrap,
  publicRunsNeedViewBootstrap,
} from './public-share-banner-book';

const book = {
  banner_columns: [
    { id: 'total', label: 'Total' },
    { id: 'region=scotland', label: 'Scotland' },
  ],
  rows: [
    {
      id: 'aware',
      label: 'Aware',
      kind: 'value',
      cells: [
        {
          banner_id: 'total',
          percent: 40,
          unweighted_n: 960,
          column_unweighted_n: 2406,
        },
        {
          banner_id: 'region=scotland',
          percent: 42,
          unweighted_n: 1012,
          column_unweighted_n: 2406,
        },
      ],
    },
  ],
  weight: { weight_aware: true, label: 'Design weight', column: 'wt' },
};

describe('bannerBookFromPublicRun', () => {
  it('reads a book stored on the run itself', () => {
    expect(bannerBookFromPublicRun({ id: 'r1', ...book })?.rows).toHaveLength(1);
  });

  it('reads a book nested under result (chat / analyze path)', () => {
    expect(bannerBookFromPublicRun({ id: 'r2', result: book })?.banner_columns).toHaveLength(2);
  });

  it('reads a book under result.result (double-wrapped payloads)', () => {
    expect(
      bannerBookFromPublicRun({ id: 'r3', result: { ok: true, result: book } })?.rows[0]
    ).toMatchObject({ id: 'aware' });
  });

  it('ignores superseded retries and empty shells', () => {
    expect(
      bannerBookFromPublicRun({
        result: { ...book, superseded: true },
      })
    ).toBeNull();
    expect(bannerBookFromPublicRun({ result: { banner_columns: [], rows: [] } })).toBeNull();
    expect(bannerBookFromPublicRun(null)).toBeNull();
    expect(bannerBookFromPublicRun({ result: { summary: 'text only' } })).toBeNull();
  });

  it('prefers the outer book when both outer and nested exist', () => {
    const outer = {
      ...book,
      rows: [{ id: 'outer', label: 'Outer', cells: [{ banner_id: 'total', percent: 1 }] }],
    };
    const found = bannerBookFromPublicRun({
      ...outer,
      result: book,
    });
    expect(found?.rows[0]).toMatchObject({ id: 'outer' });
  });
});

describe('publicRunsNeedViewBootstrap (TEN-171 C1 All view)', () => {
  it('asks for /view when a banner shell has columns but no rows', () => {
    expect(
      publicRunsNeedViewBootstrap({
        thin: {
          id: 'thin',
          op: 'banner_table',
          result: { banner_columns: [{ id: 'us', label: 'United States' }], rows: [] },
        },
      })
    ).toBe(true);
  });

  it('skips bootstrap when every run already has a drillable book', () => {
    expect(
      publicRunsNeedViewBootstrap({
        full: { id: 'full', op: 'banner_table', result: book },
      })
    ).toBe(false);
  });

  it('flags a Stub-dump report without a book (means stay false)', () => {
    expect(
      publicRunNeedsViewBootstrap({
        id: 'dump',
        op: 'banner_table',
        report: {
          tables: [{ title: 'Stub', columns: ['Stub', 'US'], rows: [['Selected', '37.1%']] }],
        },
      })
    ).toBe(true);
    expect(
      publicRunNeedsViewBootstrap({
        id: 'means',
        op: 'means',
        report: {
          meta: { analysis_key: 'means' },
          tables: [{ title: 'By region', columns: ['Region', 'Mean'], rows: [['North', '12']] }],
        },
      })
    ).toBe(false);
  });
});
