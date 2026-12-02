import {
  SHARE_QUICK_PICKS,
  canSavePagePick,
  pagesSharedLabel,
  pickablePages,
  pickedIdsFromPages,
  pickerGroups,
  quickPickIds,
  sharePickerPages,
  sharedPageIdsWithDividers,
} from '@/lib/report-page-sharing';

function doc(pages: Record<string, unknown>[]) {
  return { pages };
}

const table = (id: string) => ({ objects: [{ table_spec_id: id }] });

describe('share page picker', () => {
  it('reads every page with its current published state, in order', () => {
    const rows = sharePickerPages(
      doc([
        { id: 'a', title: 'Executive summary', section: 'Summary' },
        { id: 'b', title: 'Brand health', section: 'Insights', hide_from_publish: true },
        { id: 'c', title: 'Appendix', section: 'Appendix' },
        { id: 'd', title: 'Age by region', section: 'Appendix', ...table('t1') },
      ])
    );
    expect(rows.map(row => row.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(rows.map(row => row.shared)).toEqual([true, false, true, true]);
    // The "Appendix" divider is not something to tick.
    expect(rows.map(row => row.pickable)).toEqual([true, true, false, true]);
    expect(pickedIdsFromPages(rows)).toEqual(new Set(['a', 'd']));
  });

  it('copes with empty, missing and malformed documents', () => {
    expect(sharePickerPages(null)).toEqual([]);
    expect(sharePickerPages({})).toEqual([]);
    const rows = sharePickerPages(
      doc([null as never, { title: '' }, { id: 'x', hideFromPublish: true }])
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].title).toBe('Page 2');
    expect(rows[1].shared).toBe(false);
  });

  it.each([
    {
      name: 'board pages without the appendix',
      pages: [
        { id: 's1', title: 'Executive summary', section: 'Summary' },
        { id: 'i1', title: 'Awareness', section: 'Insights' },
        { id: 'i2', title: 'Switching', section: 'Insights' },
        { id: 'q1', title: 'Q1 age', section: 'Appendix', ...table('t1') },
        { id: 'q2', title: 'Q2 region', section: 'Appendix', ...table('t2') },
      ],
      noAppendix: ['s1', 'i1', 'i2'],
      summary: ['s1'],
    },
    {
      name: 'a deck with only insight pages',
      pages: [
        { id: 'i1', title: 'Awareness', section: 'Insights' },
        { id: 'i2', title: 'Switching', section: 'Insights' },
      ],
      noAppendix: ['i1', 'i2'],
      summary: [],
    },
    {
      name: 'a single page',
      pages: [{ id: 'only', title: 'One pager', section: '' }],
      noAppendix: ['only'],
      summary: [],
    },
  ])('quick picks for $name', ({ pages, noAppendix, summary }) => {
    const rows = sharePickerPages(doc(pages));
    expect(quickPickIds(rows, 'all')).toEqual(pickablePages(rows).map(row => row.id));
    expect(quickPickIds(rows, 'no_appendix')).toEqual(noAppendix);
    expect(quickPickIds(rows, 'summary')).toEqual(summary);
    expect(SHARE_QUICK_PICKS.map(item => item.key)).toEqual(['all', 'no_appendix', 'summary']);
  });

  it('groups ticked pages like the export picker', () => {
    const rows = sharePickerPages(
      doc([
        { id: 's1', title: 'Executive summary', section: 'Summary' },
        { id: 'i1', title: 'Awareness', section: 'Insights' },
        { id: 'q1', title: 'Q1 age', section: 'Appendix', ...table('t1') },
      ])
    );
    expect(pickerGroups(rows).map(group => group.key)).toEqual(['summary', 'insights', 'appendix']);
  });

  it('keeps a divider only when a page after it is shared', () => {
    const rows = sharePickerPages(
      doc([
        { id: 'i1', title: 'Awareness', section: 'Insights', ...table('t0') },
        { id: 'div-app', title: 'Appendix', section: 'Appendix' },
        { id: 'q1', title: 'Q1 age', section: 'Appendix', ...table('t1') },
        { id: 'q2', title: 'Q2 region', section: 'Appendix', ...table('t2') },
        { id: 'div-end', title: 'Methods', section: 'Methods' },
      ])
    );
    expect(sharedPageIdsWithDividers(rows, new Set(['i1']))).toEqual(['i1']);
    expect(sharedPageIdsWithDividers(rows, new Set(['i1', 'q2']))).toEqual(['i1', 'div-app', 'q2']);
    expect(sharedPageIdsWithDividers(rows, new Set())).toEqual([]);
  });

  it('labels counts and blocks an empty pick', () => {
    expect(pagesSharedLabel(5, 29)).toBe('5 of 29 pages shared');
    expect(pagesSharedLabel(1, 1)).toBe('1 of 1 page shared');
    expect(pagesSharedLabel(0, 0)).toBe('0 of 0 pages shared');
    expect(canSavePagePick(0)).toBe(false);
    expect(canSavePagePick(3)).toBe(true);
  });
});
