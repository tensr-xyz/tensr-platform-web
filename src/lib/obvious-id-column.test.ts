import { pickObviousIdColumn } from './obvious-id-column';

describe('pickObviousIdColumn', () => {
  it('picks a column the API record marks as an id', () => {
    expect(
      pickObviousIdColumn([
        { name: 'score', column_kind: 'raw_question' },
        { name: 'case_key', column_kind: 'id' },
        { name: 'id', column_kind: 'raw_question' },
      ])
    ).toBe('case_key');
  });

  it('does not treat a name that looks like an id as an id', () => {
    expect(
      pickObviousIdColumn([
        { name: 'respondent_id' },
        { name: 'id' },
        { name: 'gender', column_kind: 'raw_question' },
      ])
    ).toBeNull();
  });

  it('returns null when nothing is marked as an id', () => {
    expect(
      pickObviousIdColumn([
        { name: 'gender', column_kind: 'raw_question' },
        { name: 'age', column_kind: 'raw_question' },
      ])
    ).toBeNull();
  });
});
