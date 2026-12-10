import {
  generationIsCurrent,
  nextGeneration,
  previewMatchesOpenShape,
  resolveOpenSpecId,
  shouldClearBookOnShapeChange,
  stampOpenSpecOnBook,
  tableShapeKey,
} from '@/components/flow/tables-open-session';

describe('tables open session (TEN-253 C11)', () => {
  it.each([
    {
      name: 'book id wins over session',
      book: 'spec-open',
      session: 'spec-stale',
      want: 'spec-open',
    },
    {
      name: 'session kept when book was cleared for a banner rebuild',
      book: '',
      session: 'spec-saved',
      want: 'spec-saved',
    },
    {
      name: 'blank when neither side has an id (new draft)',
      book: null,
      session: '',
      want: '',
    },
  ])('resolveOpenSpecId: $name', ({ book, session, want }) => {
    expect(resolveOpenSpecId(book, session)).toBe(want);
  });

  it.each([
    {
      name: 'weighted multi-banner',
      body: {
        spec: {
          id: 'minted-new',
          stubs: [{ column: 'sat' }],
          banners: [{ column: 'age' }, { column: 'gender' }, { column: 'region' }],
        },
        banner_columns: [{ id: 'age' }, { id: 'gender' }, { id: 'region' }],
      },
      openId: 'spec-t6',
    },
    {
      name: 'audience banner',
      body: {
        spec: {
          id: 'other',
          stubs: [{ column: 'nps' }],
          banners: [{ audience: 'buyers', label: 'Buyers' }],
        },
      },
      openId: 'spec-audience',
    },
    {
      name: 'empty preview body still receives the open id',
      body: { rows: [] },
      openId: 'spec-empty',
    },
  ])('stampOpenSpecOnBook keeps Save on the open table: $name', ({ body, openId }) => {
    const stamped = stampOpenSpecOnBook(body, openId);
    expect((stamped.spec as { id?: string }).id).toBe(openId);
    expect(body).not.toBe(stamped);
  });

  it.each([
    {
      name: 'matching three banners',
      stub: 'spend',
      keys: ['column:age', 'column:gender', 'column:region'],
      body: {
        spec: {
          stubs: [{ column: 'spend' }],
          banners: [{ column: 'age' }, { column: 'gender' }, { column: 'region' }],
        },
      },
      ok: true,
    },
    {
      name: 'stale empty-banner preview after re-add',
      stub: 'spend',
      keys: ['column:age', 'column:gender', 'column:region'],
      body: {
        spec: { stubs: [{ column: 'spend' }], banners: [] },
        banner_columns: [],
        rows: [],
      },
      ok: false,
    },
    {
      name: 'wrong stub from an older preview',
      stub: 'sat_reason',
      keys: ['column:age'],
      body: {
        spec: { stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
      },
      ok: false,
    },
  ])('previewMatchesOpenShape: $name', ({ stub, keys, body, ok }) => {
    expect(previewMatchesOpenShape(body, stub, keys)).toBe(ok);
  });

  it('does not clear the book on banner edits; only when the stub is cleared', () => {
    expect(shouldClearBookOnShapeChange('spend')).toBe(false);
    expect(shouldClearBookOnShapeChange('sat_reason_codes')).toBe(false);
    expect(shouldClearBookOnShapeChange('')).toBe(true);
    expect(shouldClearBookOnShapeChange('   ')).toBe(true);
  });

  it('shape keys stay stable for the same stub and banner order', () => {
    expect(tableShapeKey('spend', ['column:age', 'column:gender'])).toBe(
      'spend|column:age,column:gender'
    );
    expect(tableShapeKey('spend', ['column:age', 'column:gender'])).toBe(
      tableShapeKey('spend', ['column:age', 'column:gender'])
    );
    expect(tableShapeKey('spend', ['column:gender', 'column:age'])).not.toBe(
      tableShapeKey('spend', ['column:age', 'column:gender'])
    );
  });

  it('generation tokens ignore stale open and preview responses', () => {
    let openGen = 0;
    let previewGen = 0;
    const firstOpen = nextGeneration(openGen);
    openGen = firstOpen;
    const secondOpen = nextGeneration(openGen);
    openGen = secondOpen;
    expect(generationIsCurrent(firstOpen, openGen)).toBe(false);
    expect(generationIsCurrent(secondOpen, openGen)).toBe(true);

    previewGen = nextGeneration(previewGen);
    const stalePreview = previewGen;
    previewGen = nextGeneration(previewGen);
    expect(generationIsCurrent(stalePreview, previewGen)).toBe(false);
    expect(generationIsCurrent(previewGen, previewGen)).toBe(true);
  });
});
