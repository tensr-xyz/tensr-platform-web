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
});
