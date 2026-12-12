import { tablesOptionsRebuildPlan } from '@/components/flow/tables-options-rebuild';

describe('tablesOptionsRebuildPlan (TEN-163 C7 Base menu re-run)', () => {
  const answered = 'answered|wt|…';
  const asked = 'asked|wt|…';
  const everyone = 'all|wt|…';

  it('rebuilds when Base changes on an open table', () => {
    expect(
      tablesOptionsRebuildPlan({
        optionsKey: asked,
        lastOptionsKey: answered,
        loadingSaved: false,
        hasStub: true,
        hasBook: true,
      })
    ).toEqual({ rebuild: true, advanceLastOptions: true });
  });

  it.each([
    ['asked while first preview still empty', asked, answered],
    ['all respondents before book lands', everyone, answered],
    ['back to answered after clearing book', answered, asked],
  ])(
    '%s: do not advance lastOptions (race that left caption on answered)',
    (_label, next, last) => {
      expect(
        tablesOptionsRebuildPlan({
          optionsKey: next,
          lastOptionsKey: last,
          loadingSaved: false,
          hasStub: true,
          hasBook: false,
        })
      ).toEqual({ rebuild: false, advanceLastOptions: false });
    }
  );

  it('when the book arrives after a Base pick, the pending key still rebuilds', () => {
    // Prior Base click left lastOptions on answered because the book was null.
    const pending = tablesOptionsRebuildPlan({
      optionsKey: asked,
      lastOptionsKey: answered,
      loadingSaved: false,
      hasStub: true,
      hasBook: true,
    });
    expect(pending).toEqual({ rebuild: true, advanceLastOptions: true });
  });

  it('opening a saved table syncs the key without a draft rebuild', () => {
    expect(
      tablesOptionsRebuildPlan({
        optionsKey: asked,
        lastOptionsKey: answered,
        loadingSaved: true,
        hasStub: true,
        hasBook: true,
      })
    ).toEqual({ rebuild: false, advanceLastOptions: true });
  });

  it('no-ops when the options key is unchanged', () => {
    expect(
      tablesOptionsRebuildPlan({
        optionsKey: answered,
        lastOptionsKey: answered,
        loadingSaved: false,
        hasStub: true,
        hasBook: true,
      })
    ).toEqual({ rebuild: false, advanceLastOptions: false });
  });
});
