import { slideOutputIsOutdated, specIdsWithMissingQuestions } from './report-slide-outdated';

describe('slideOutputIsOutdated (TEN-150 C7)', () => {
  it.each([
    {
      shape: 'spec listed as stale',
      args: { specId: 't1', staleSpecIds: ['t1'] },
      expect: true,
    },
    {
      shape: 'spec not listed',
      args: { specId: 't1', staleSpecIds: ['t2'] },
      expect: false,
    },
    {
      shape: 'book marked stale',
      args: { specId: 't1', book: { stale: true } },
      expect: true,
    },
    {
      shape: 'book with missing questions',
      args: { specId: 't1', book: { missing_questions: ['q_trust'] } },
      expect: true,
    },
    {
      shape: 'fingerprint 409',
      args: {
        specId: 't1',
        error: Object.assign(new Error('fingerprint changed'), { status: 409 }),
      },
      expect: true,
    },
    {
      shape: 'empty spec',
      args: { specId: '', staleSpecIds: ['t1'] },
      expect: false,
    },
  ])('$shape → $expect', ({ args, expect: wanted }) => {
    expect(slideOutputIsOutdated(args)).toBe(wanted);
  });

  it('lists the satisfaction-by-Region table when Region was left unpicked', () => {
    expect(
      specIdsWithMissingQuestions([
        {
          spec_id: 'spec-sat-region',
          missing_questions: ['Region'],
        },
        { spec_id: 'spec-other', missing_questions: [] },
      ])
    ).toEqual(['spec-sat-region']);
  });
});
