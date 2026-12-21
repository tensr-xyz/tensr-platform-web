import {
  filterHistoryRuns,
  formatHistoryWhen,
  historyRunTitle,
  historyStatusLabel,
  historyTypeLabel,
} from './analysis-history-filter';

const runs = [
  {
    id: '1',
    title: 'Spend by age band',
    op: 'anova_oneway',
    created_at: '2026-12-11T12:04:00Z',
    status: 'complete',
    who: 'You',
    source: 'chat',
  },
  {
    id: '2',
    title: 'Satisfaction by region',
    op: 'banner_table',
    created_at: '2026-12-11T11:52:00Z',
    status: 'verified',
    who: 'Reme',
    source: 'Tables',
  },
  {
    id: '3',
    title: 'What drives satisfaction?',
    op: 'drivers',
    created_at: '2026-12-10T21:11:00Z',
    status: 'outdated',
    who: 'You',
    source: 'chat',
  },
  {
    id: '4',
    title: 'Independent t-test of spend by gender',
    op: 'independent_ttest',
    created_at: '2026-12-10T19:27:00Z',
    status: 'failed',
    who: 'You',
    source: 'menu',
  },
];

describe('analysis history filters', () => {
  it('labels analysis types for the History table', () => {
    expect(historyTypeLabel('banner_table')).toBe('Crosstab');
    expect(historyTypeLabel('anova_oneway')).toBe('ANOVA');
    expect(historyTypeLabel('drivers')).toBe('Drivers');
    expect(historyTypeLabel('independent_ttest')).toBe('t-test');
  });

  it('filters by search, who, type and status across varied runs', () => {
    expect(
      filterHistoryRuns(runs, {
        query: 'satisfaction',
        who: 'anyone',
        type: 'any',
        status: 'any',
      }).map(r => r.id)
    ).toEqual(['2', '3']);
    expect(
      filterHistoryRuns(runs, { query: '', who: 'reme', type: 'any', status: 'any' }).map(r => r.id)
    ).toEqual(['2']);
    expect(
      filterHistoryRuns(runs, { query: '', who: 'anyone', type: 'anova', status: 'any' }).map(
        r => r.id
      )
    ).toEqual(['1']);
    expect(
      filterHistoryRuns(runs, { query: '', who: 'anyone', type: 'any', status: 'failed' }).map(
        r => r.id
      )
    ).toEqual(['4']);
  });

  it('formats when and status for the UI', () => {
    const now = new Date('2026-12-11T15:00:00Z');
    expect(formatHistoryWhen('2026-12-11T12:04:00Z', now)).toMatch(/^Today /);
    expect(formatHistoryWhen('2026-12-10T21:11:00Z', now)).toMatch(/^Yesterday /);
    expect(historyStatusLabel('complete')).toEqual({ label: 'Checked in R', tone: 'ok' });
    expect(historyStatusLabel('outdated')).toEqual({ label: 'Outdated · new wave', tone: 'warn' });
    expect(historyStatusLabel('failed')).toEqual({ label: 'Failed', tone: 'fail' });
  });

  it('names a Custom Tables row with the saved table number and question', () => {
    expect(
      historyRunTitle({ op: 'banner_table', title: 'Custom Tables' }, [
        { table_number: 1, label: 'How satisfied are you with the coffee? by Region' },
      ])
    ).toBe('T1 · How satisfied are you with the coffee? by Region');
  });

  it('names each Custom Tables row from its own saved table', () => {
    const tables = [
      {
        table_number: 1,
        label: 'How satisfied are you with the coffee? by Region',
        definition: { stub_key: '["sat"]', banners: ['{"column":"region"}'] },
      },
      {
        table_number: 2,
        label: 'Have you heard of this coffee? by Age',
        definition: { stub_key: '["aware"]', banners: ['{"column":"age"}'] },
      },
    ];
    expect(
      historyRunTitle(
        {
          op: 'banner_table',
          title: 'Custom Tables',
          body: { stubs: [{ column: 'sat' }], banner: [{ column: 'region' }] },
        },
        tables
      )
    ).toBe('T1 · How satisfied are you with the coffee? by Region');
    expect(
      historyRunTitle(
        {
          op: 'banner_table',
          title: 'Custom Tables',
          body: { stubs: [{ column: 'aware' }], banner: [{ column: 'age' }] },
        },
        tables
      )
    ).toBe('T2 · Have you heard of this coffee? by Age');
  });
});
