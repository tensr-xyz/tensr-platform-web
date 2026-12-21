import { bannerBaseClause } from '@/components/flow/table-base';
import { bannerFootnote } from '@/lib/flow-survey';

describe('bannerBaseClause / bannerFootnote follow Base population (TEN-290)', () => {
  it.each([
    {
      name: 'asked on a routed stub',
      base_population: 'asked' as const,
      unweighted_n: 500,
      answered_n: 473,
      respondent_n: 800,
      expectClause: 'Base: asked 500 of 800',
      forbid: /Base: answered/i,
    },
    {
      name: 'all respondents on the full file',
      base_population: 'all' as const,
      unweighted_n: 800,
      answered_n: 500,
      respondent_n: 800,
      expectClause: 'Base: all respondents 800 of 800',
      forbid: /Base: answered/i,
    },
    {
      name: 'answered stays the default wording',
      base_population: 'answered' as const,
      unweighted_n: 500,
      answered_n: 500,
      respondent_n: 800,
      expectClause: 'Base: answered 500 of 800',
      forbid: /Base: asked/i,
    },
  ])(
    '$name',
    ({ base_population, unweighted_n, answered_n, respondent_n, expectClause, forbid }) => {
      const book = {
        base_population,
        base_label: `Base: ${base_population === 'all' ? 'all respondents' : base_population} · 1 weighted (unweighted ${unweighted_n})`,
        answered_n,
        respondent_n,
        weight: { weight_aware: true, weighted_n: 1, unweighted_n },
        base_footer: `${expectClause} · Weight: on`,
      };
      expect(bannerBaseClause(book)).toBe(expectClause);
      const line = bannerFootnote(book);
      expect(line).toContain(expectClause);
      expect(line).not.toMatch(forbid);
      expect(line).toMatch(/Weight:/);
    }
  );
});
