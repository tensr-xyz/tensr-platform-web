import {
  formatRevisionWhen,
  revisionMeta,
  revisionPagesLabel,
  revisionTitle,
  visibleRevisions,
} from '@/lib/report-history';

describe('report version history copy', () => {
  const now = new Date(2026, 11, 2, 15, 0, 0);

  it.each([
    [new Date(2026, 11, 2, 14, 32).toISOString(), 'Today, 14:32'],
    [new Date(2026, 11, 1, 9, 5).toISOString(), 'Yesterday, 09:05'],
    [new Date(2026, 10, 28, 17, 48).toISOString(), '28 Nov, 17:48'],
    [new Date(2025, 2, 3, 8, 0).toISOString(), '3 Mar 2025, 08:00'],
  ])('formats %s as %s', (iso, expected) => {
    expect(formatRevisionWhen(iso, now)).toBe(expected);
  });

  it('falls back when the time is missing or bad', () => {
    expect(formatRevisionWhen(undefined, now)).toBe('Earlier');
    expect(formatRevisionWhen('not a date', now)).toBe('Earlier');
  });

  it('counts pages and writes the row meta line', () => {
    expect(revisionPagesLabel(1)).toBe('1 page');
    expect(revisionPagesLabel(0)).toBe('0 pages');
    expect(revisionPagesLabel(undefined)).toBe('0 pages');
    expect(
      revisionMeta(
        { id: 'r', n_pages: 12, created_at: new Date(2026, 11, 2, 14, 32).toISOString() },
        now
      )
    ).toBe('12 pages · Today, 14:32');
  });

  it.each([
    ['Sam Rivera', '3 pages · Today, 14:32 · Sam Rivera'],
    ['  Priya  ', '3 pages · Today, 14:32 · Priya'],
    ['', '3 pages · Today, 14:32'],
    [null, '3 pages · Today, 14:32'],
    [undefined, '3 pages · Today, 14:32'],
  ])('adds who made the change only when a name is known (%p)', (name, expected) => {
    expect(
      revisionMeta(
        {
          id: 'r',
          n_pages: 3,
          created_at: new Date(2026, 11, 2, 14, 32).toISOString(),
          created_by_name: name,
        },
        now
      )
    ).toBe(expected);
  });

  it('shows the stored summary, never an id', () => {
    expect(revisionTitle({ id: 'abc-123', summary: 'Pinned an output to the report' })).toBe(
      'Pinned an output to the report'
    );
    expect(revisionTitle({ id: 'abc-123', summary: '  ' })).toBe('Edited report');
  });

  it('drops rows with no id', () => {
    expect(visibleRevisions([{ id: 'a' }, { id: '' }, { id: ' ' }, { id: 'b' }])).toEqual([
      { id: 'a' },
      { id: 'b' },
    ]);
    expect(visibleRevisions(undefined)).toEqual([]);
  });

  it.each([
    {
      name: 'same minute, same summary and pages',
      rows: [
        { id: 'new', summary: 'Edited report', n_pages: 19, created_at: '2026-12-04T15:21:40Z' },
        { id: 'twin', summary: 'Edited report', n_pages: 19, created_at: '2026-12-04T15:21:05Z' },
        {
          id: 'earlier',
          summary: 'Edited report',
          n_pages: 19,
          created_at: '2026-12-04T14:10:00Z',
        },
      ],
      ids: ['new', 'earlier'],
    },
    {
      name: 'different summaries in the same minute',
      rows: [
        {
          id: 'pin',
          summary: 'Pinned an output to the report',
          n_pages: 4,
          created_at: '2026-11-01T10:00:30Z',
        },
        { id: 'edit', summary: 'Edited report', n_pages: 4, created_at: '2026-11-01T10:00:10Z' },
      ],
      ids: ['pin', 'edit'],
    },
    {
      name: 'same summary, same minute, different page counts',
      rows: [
        { id: 'big', summary: 'Edited report', n_pages: 12, created_at: '2026-11-01T10:00:50Z' },
        { id: 'small', summary: 'Edited report', n_pages: 3, created_at: '2026-11-01T10:00:01Z' },
      ],
      ids: ['big', 'small'],
    },
    {
      name: 'deck-build twins collapse; prior minute stays',
      rows: [
        {
          id: 'a',
          summary: 'Updated report from a deck build',
          n_pages: 7,
          created_at: '2026-11-01T09:15:59Z',
        },
        {
          id: 'b',
          summary: 'Updated report from a deck build',
          n_pages: 7,
          created_at: '2026-11-01T09:15:20Z',
        },
        {
          id: 'c',
          summary: 'Updated report from a deck build',
          n_pages: 7,
          created_at: '2026-11-01T09:15:01Z',
        },
        {
          id: 'd',
          summary: 'Updated report from a deck build',
          n_pages: 7,
          created_at: '2026-11-01T09:14:59Z',
        },
      ],
      ids: ['a', 'd'],
    },
  ])('collapses same-minute display twins ($name)', ({ rows, ids }) => {
    expect(visibleRevisions(rows).map(row => row.id)).toEqual(ids);
  });
});
