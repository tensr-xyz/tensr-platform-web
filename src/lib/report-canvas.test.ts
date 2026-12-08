import {
  LAYOUT_ACTIONS,
  actionEnabled,
  clampZoom,
  dragFrame,
  dragFrames,
  filterSavedTables,
  fitPageWidth,
  frameAtDrop,
  floatingToolbarPlacement,
  pinnedOutputOptions,
  movePage,
  normalizeImageAddress,
  nudgeDistance,
  objectsInRect,
  pageSignificanceScores,
  pageTreeRows,
  rectFromPoints,
  resizeFrame,
  searchActions,
  sectionNames,
  shortcutFor,
  significanceScoreFromBook,
  toggleSectionCollapsed,
  stepZoom,
  toggleSelection,
} from '@/lib/report-canvas';
import { addPage, normalizeReportDocument, type ReportDocument } from '@/lib/report-document';

function docWithPages(titles: string[], sections: (string | null)[] = []): ReportDocument {
  let doc = normalizeReportDocument({});
  titles.forEach((title, index) => {
    doc = addPage(doc, { title, layoutId: 'blank', section: sections[index] ?? null });
  });
  return doc;
}

describe('dragFrames', () => {
  const small = { x: 0.2, y: 0.2, w: 0.2, h: 0.1 };
  const wide = { x: 0.05, y: 0.5, w: 0.9, h: 0.3 };

  it.each([
    ['a small box', small, 0.1, 0.05, { x: 0.3, y: 0.25 }],
    ['a wide box', wide, 0.02, -0.1, { x: 0.07, y: 0.4 }],
    ['a box moved left', small, -0.1, 0, { x: 0.1, y: 0.2 }],
  ])('moves %s by the drag distance when snap is off', (_name, start, dx, dy, want) => {
    const { frame } = dragFrame(start, dx, dy);
    expect(frame.x).toBeCloseTo(want.x, 5);
    expect(frame.y).toBeCloseTo(want.y, 5);
    expect(frame.w).toBe(start.w);
    expect(frame.h).toBe(start.h);
  });

  it.each([
    [small, -5, -5, { x: 0, y: 0 }],
    [small, 5, 5, { x: 0.8, y: 0.9 }],
    [wide, 5, 0, { x: 0.1, y: 0.5 }],
  ])('keeps the box on the page', (start, dx, dy, want) => {
    const { frame } = dragFrame(start, dx, dy);
    expect(frame.x).toBeCloseTo(want.x, 5);
    expect(frame.y).toBeCloseTo(want.y, 5);
  });

  it('snaps the top-left to the grid for any step when snap is on', () => {
    for (const step of [0.02, 0.05, 0.1]) {
      const { frame } = dragFrame({ x: 0.31, y: 0.27, w: 0.2, h: 0.1 }, 0.013, 0.021, {
        snap: true,
        gridStep: step,
      });
      expect(Math.abs(frame.x / step - Math.round(frame.x / step))).toBeLessThan(1e-6);
      expect(Math.abs(frame.y / step - Math.round(frame.y / step))).toBeLessThan(1e-6);
    }
  });

  it('pulls to another object edge and reports a guide, but only when snap is on', () => {
    const other = { x: 0.5, y: 0.1, w: 0.3, h: 0.2 };
    const start = { x: 0.1, y: 0.6, w: 0.2, h: 0.1 };
    const off = dragFrame(start, 0.397, 0, { others: [other] });
    expect(off.frame.x).toBeCloseTo(0.497, 5);
    expect(off.guides.length).toBe(0);
    const on = dragFrame(start, 0.397, 0, { others: [other], snap: true });
    expect(on.frame.x).toBeCloseTo(0.5, 5);
    expect(on.guides).toContainEqual({ axis: 'x', position: 0.5 });
  });

  it('moves a group together and keeps the offsets between members', () => {
    const starts = {
      a: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 },
      b: { x: 0.5, y: 0.4, w: 0.3, h: 0.2 },
    };
    const { frames } = dragFrames(starts, 0.5, 0.5);
    // Group right edge is 0.8 and bottom 0.6, so it can move 0.2 / 0.4 at most.
    expect(frames.a!.x).toBeCloseTo(0.3, 5);
    expect(frames.b!.x).toBeCloseTo(0.7, 5);
    expect(frames.b!.x - frames.a!.x).toBeCloseTo(0.4, 5);
    expect(frames.b!.y - frames.a!.y).toBeCloseTo(0.3, 5);
  });

  it('returns nothing for an empty selection', () => {
    expect(dragFrames({}, 0.1, 0.1)).toEqual({ frames: {}, guides: [] });
  });
});

describe('resizeFrame', () => {
  const start = { x: 0.2, y: 0.3, w: 0.4, h: 0.2 };

  it('moves only the dragged edges and keeps the opposite corner fixed', () => {
    const se = resizeFrame(start, 'se', 0.1, 0.05);
    expect(se).toEqual({ x: 0.2, y: 0.3, w: 0.5, h: 0.25 });
    const nw = resizeFrame(start, 'nw', -0.1, -0.1);
    expect(nw.x + nw.w).toBeCloseTo(0.6, 5);
    expect(nw.y + nw.h).toBeCloseTo(0.5, 5);
    expect(nw.w).toBeCloseTo(0.5, 5);
    const e = resizeFrame(start, 'e', 0.1, 0.9);
    expect(e.h).toBe(0.2);
    expect(e.w).toBeCloseTo(0.5, 5);
  });

  it('never goes below the minimum size or past the page', () => {
    const tiny = resizeFrame(start, 'e', -5, 0);
    expect(tiny.w).toBeGreaterThanOrEqual(0.03);
    const flipped = resizeFrame(start, 'n', 5, 5);
    expect(flipped.h).toBeGreaterThanOrEqual(0.03);
    expect(flipped.y + flipped.h).toBeCloseTo(0.5, 5);
    const big = resizeFrame(start, 'se', 5, 5);
    expect(big.x + big.w).toBeLessThanOrEqual(1);
    expect(big.y + big.h).toBeLessThanOrEqual(1);
    const left = resizeFrame(start, 'w', -5, 0);
    expect(left.x).toBe(0);
  });

  it('snaps the moving edges to the grid', () => {
    const next = resizeFrame(start, 'se', 0.033, 0.017, { snap: true, gridStep: 0.05 });
    expect((next.x + next.w) / 0.05).toBeCloseTo(Math.round((next.x + next.w) / 0.05), 5);
    expect((next.y + next.h) / 0.05).toBeCloseTo(Math.round((next.y + next.h) / 0.05), 5);
    expect(next.x).toBe(0.2);
  });

  it('holds the starting proportions with keepAspect on corners and sides', () => {
    for (const handle of ['se', 'sw', 'ne', 'e', 's'] as const) {
      const next = resizeFrame(start, handle, 0.1, 0.1, { keepAspect: true });
      const before = (start.w * 16) / 9 / start.h;
      const after = (next.w * 16) / 9 / next.h;
      expect(after).toBeCloseTo(before, 1);
    }
  });
});

describe('selection', () => {
  it('replaces the selection on a plain click and toggles on shift', () => {
    expect(toggleSelection(['a', 'b'], 'c', false)).toEqual(['c']);
    expect(toggleSelection(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleSelection(['a', 'b'], 'a', true)).toEqual(['b']);
    expect(toggleSelection([], 'a', true)).toEqual(['a']);
  });

  it('selects every visible object a marquee touches, whatever corner it is dragged from', () => {
    const page = {
      objects: [
        { id: 'a', hidden: false, frame: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 } },
        { id: 'b', hidden: false, frame: { x: 0.6, y: 0.6, w: 0.2, h: 0.2 } },
        { id: 'c', hidden: true, frame: { x: 0.15, y: 0.15, w: 0.1, h: 0.1 } },
      ],
    } as never;
    const forward = objectsInRect(page, rectFromPoints({ x: 0, y: 0 }, { x: 0.4, y: 0.4 }));
    const backward = objectsInRect(page, rectFromPoints({ x: 0.4, y: 0.4 }, { x: 0, y: 0 }));
    expect(forward).toEqual(['a']);
    expect(backward).toEqual(['a']);
    expect(objectsInRect(page, { x: 0, y: 0, w: 1, h: 1 })).toEqual(['a', 'b']);
    expect(objectsInRect(page, { x: 0.9, y: 0.9, w: 0.05, h: 0.05 })).toEqual([]);
  });
});

describe('zoom', () => {
  it('steps through the stops from any starting value and stops at the ends', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.9, 1)).toBe(1);
    expect(stepZoom(0.9, -1)).toBe(0.75);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(0.25, -1)).toBe(0.25);
  });

  it('clamps odd zoom values', () => {
    expect(clampZoom(10)).toBe(2);
    expect(clampZoom(0)).toBe(0.25);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('fits a 16:9 page into wide, tall and tiny stages', () => {
    expect(fitPageWidth({ width: 1200, height: 800 })).toBe(1144);
    expect(fitPageWidth({ width: 1800, height: 500 })).toBe(Math.floor(444 * (16 / 9)));
    expect(fitPageWidth({ width: 600, height: 1400 })).toBe(544);
    expect(fitPageWidth({ width: 10, height: 10 })).toBe(120);
  });

  it.each([
    // A stage whose box grows with the page must not read its own growth as room.
    {
      stage: { width: 3000, height: 5000 },
      viewport: { width: 1400, height: 800 },
      expected: 1384,
    },
    {
      stage: { width: 2400, height: 2400 },
      viewport: { width: 2400, height: 700 },
      expected: Math.floor(684 * (16 / 9)),
    },
    { stage: { width: 900, height: 600 }, viewport: { width: 1920, height: 1080 }, expected: 884 },
  ])('caps the fit to the window: $stage', ({ stage, viewport, expected }) => {
    expect(fitPageWidth(stage, { padding: 16, viewport })).toBe(expected);
  });

  it.each([
    { stage: { width: 6000, height: 6000 }, viewport: null },
    { stage: { width: 4000, height: 9000 }, viewport: { width: 5000, height: 9000 } },
    { stage: { width: 3300, height: 3300 }, viewport: undefined },
  ])('never fits larger than the biggest zoom stop: $stage', ({ stage, viewport }) => {
    expect(fitPageWidth(stage, { padding: 16, viewport })).toBe(1640);
  });
});

describe('image addresses', () => {
  it('accepts web addresses and refuses scripts, files and blanks', () => {
    expect(normalizeImageAddress(' https://example.com/logo.png ')).toBe(
      'https://example.com/logo.png'
    );
    expect(normalizeImageAddress('http://cdn.test/a.jpg?x=1')).toBe('http://cdn.test/a.jpg?x=1');
    expect(normalizeImageAddress('javascript:alert(1)')).toBeNull();
    expect(normalizeImageAddress('file:///etc/passwd')).toBeNull();
    expect(normalizeImageAddress('not a url')).toBeNull();
    expect(normalizeImageAddress('')).toBeNull();
  });
});

describe('action search', () => {
  it('finds actions by label words in any order and by keyword', () => {
    expect(searchActions('align').every(action => action.label.startsWith('Align'))).toBe(true);
    expect(searchActions('front').map(action => action.id)).toContain('bring_to_front');
    expect(searchActions('horizontally distribute').map(action => action.id)).toEqual([
      'distribute_horizontal',
    ]);
    expect(searchActions('circle').map(action => action.id)).toEqual(['insert_ellipse']);
    expect(searchActions('PUBLISH').map(action => action.id)).toEqual(['hide_page_publish']);
  });

  it('ranks label starts first and returns everything for a blank query', () => {
    const ids = searchActions('hide').map(action => action.id);
    expect(ids[0]).toBe('hide');
    expect(ids).toContain('hide_page_export');
    expect(searchActions('   ').length).toBe(LAYOUT_ACTIONS.length);
    expect(searchActions('zzzz')).toEqual([]);
  });

  it('greys out actions that need a selection, a clipboard or several objects', () => {
    const get = (id: string) => LAYOUT_ACTIONS.find(action => action.id === id)!;
    const none = { selectionCount: 0, clipboardCount: 0 };
    expect(actionEnabled(get('delete'), none)).toBe(false);
    expect(actionEnabled(get('paste'), none)).toBe(false);
    expect(actionEnabled(get('paste'), { ...none, clipboardCount: 2 })).toBe(true);
    expect(actionEnabled(get('align_left'), { ...none, selectionCount: 1 })).toBe(false);
    expect(actionEnabled(get('align_left'), { ...none, selectionCount: 2 })).toBe(true);
    expect(actionEnabled(get('distribute_vertical'), { ...none, selectionCount: 2 })).toBe(false);
    expect(actionEnabled(get('distribute_vertical'), { ...none, selectionCount: 3 })).toBe(true);
    expect(actionEnabled(get('zoom_in'), none)).toBe(true);
  });
});

describe('shortcuts', () => {
  it('maps edit and arrange keys for Mac and PC modifiers', () => {
    expect(shortcutFor({ key: 'c', metaKey: true })).toEqual({ kind: 'action', id: 'copy' });
    expect(shortcutFor({ key: 'V', ctrlKey: true })).toEqual({ kind: 'action', id: 'paste' });
    expect(shortcutFor({ key: 'd', metaKey: true })).toEqual({ kind: 'action', id: 'duplicate' });
    expect(shortcutFor({ key: 'a', ctrlKey: true })).toEqual({ kind: 'action', id: 'select_all' });
    expect(shortcutFor({ key: ']', metaKey: true })).toEqual({
      kind: 'action',
      id: 'bring_forward',
    });
    expect(shortcutFor({ key: ']', metaKey: true, shiftKey: true })).toEqual({
      kind: 'action',
      id: 'bring_to_front',
    });
    expect(shortcutFor({ key: '[', ctrlKey: true, shiftKey: true })).toEqual({
      kind: 'action',
      id: 'send_to_back',
    });
    expect(shortcutFor({ key: 'h', metaKey: true, shiftKey: true })).toEqual({
      kind: 'action',
      id: 'hide',
    });
  });

  it('maps delete, escape, arrows and zoom, and leaves other keys alone', () => {
    expect(shortcutFor({ key: 'Backspace' })).toEqual({ kind: 'action', id: 'delete' });
    expect(shortcutFor({ key: 'Delete' })).toEqual({ kind: 'action', id: 'delete' });
    expect(shortcutFor({ key: 'Escape' })).toEqual({ kind: 'clear' });
    expect(shortcutFor({ key: 'ArrowLeft' })).toEqual({ kind: 'nudge', dx: -1, dy: 0, big: false });
    expect(shortcutFor({ key: 'ArrowDown', shiftKey: true })).toEqual({
      kind: 'nudge',
      dx: 0,
      dy: 1,
      big: true,
    });
    expect(shortcutFor({ key: '=', metaKey: true })).toEqual({ kind: 'action', id: 'zoom_in' });
    expect(shortcutFor({ key: '-', ctrlKey: true })).toEqual({ kind: 'action', id: 'zoom_out' });
    expect(shortcutFor({ key: '0', metaKey: true })).toEqual({ kind: 'action', id: 'zoom_fit' });
    expect(shortcutFor({ key: 'x' })).toBeNull();
    expect(shortcutFor({ key: 'c', metaKey: true, altKey: true })).toBeNull();
    expect(nudgeDistance(true)).toBeGreaterThan(nudgeDistance(false));
  });
});

describe('page order and sections', () => {
  const ids = (doc: ReportDocument) => doc.pages.map(page => page.title);

  it('moves a page before another, to the end, and ignores unknown ids', () => {
    const doc = docWithPages(['A', 'B', 'C', 'D']);
    const [a, b, c, d] = doc.pages.map(page => page.id) as [string, string, string, string];
    expect(ids(movePage(doc, d, b))).toEqual(['A', 'D', 'B', 'C']);
    expect(ids(movePage(doc, a, null))).toEqual(['B', 'C', 'D', 'A']);
    expect(ids(movePage(doc, b, d))).toEqual(['A', 'C', 'B', 'D']);
    expect(ids(movePage(doc, c, c))).toEqual(['A', 'B', 'C', 'D']);
    expect(ids(movePage(doc, 'missing', b))).toEqual(['A', 'B', 'C', 'D']);
    expect(ids(movePage(doc, c, 'missing'))).toEqual(['A', 'B', 'D', 'C']);
  });

  it('keeps section membership when a page is dragged above another section', () => {
    // QA: dragging Appendix page above page 1 must not drop the section.
    const doc = docWithPages(
      ['Cover', 'Methods', 'Appendix A', 'Appendix B'],
      [null, 'Methods', 'Appendix', 'Appendix']
    );
    const [cover, , appendixA, appendixB] = doc.pages.map(page => page.id) as [
      string,
      string,
      string,
      string,
    ];
    const moved = movePage(doc, appendixA, cover);
    expect(moved.pages.map(page => `${page.title}:${page.section || ''}`)).toEqual([
      'Appendix A:Appendix',
      'Cover:',
      'Methods:Methods',
      'Appendix B:Appendix',
    ]);
    expect(
      pageTreeRows(moved.pages).some(row => row.type === 'section' && row.section === 'Appendix')
    ).toBe(true);
    const toEnd = movePage(doc, appendixB, null);
    expect(toEnd.pages.map(page => `${page.title}:${page.section || ''}`)).toEqual([
      'Cover:',
      'Methods:Methods',
      'Appendix A:Appendix',
      'Appendix B:Appendix',
    ]);
    const within = movePage(doc, appendixB, appendixA);
    expect(within.pages.map(page => `${page.title}:${page.section || ''}`)).toEqual([
      'Cover:',
      'Methods:Methods',
      'Appendix B:Appendix',
      'Appendix A:Appendix',
    ]);
  });

  it('lists a heading row each time the section changes', () => {
    const doc = docWithPages(['A', 'B', 'C', 'D'], [null, 'One', 'One', 'Two']);
    const rows = pageTreeRows(doc.pages);
    expect(
      rows.map(row =>
        row.type === 'section' ? `# ${row.section} (${row.pageCount})` : row.page.title
      )
    ).toEqual(['A', '# One (2)', 'B', 'C', '# Two (1)', 'D']);
    expect(sectionNames(doc.pages)).toEqual(['One', 'Two']);
    expect(pageTreeRows([])).toEqual([]);
  });

  it.each([
    {
      sections: ['One', 'One', 'Two', null],
      collapsed: ['One'],
      expected: ['# One (2) closed', '# Two (1) open', 'C', 'D'],
    },
    {
      sections: ['One', 'Two', 'Two', 'Two'],
      collapsed: ['Two', 'Missing'],
      expected: ['# One (1) open', 'A', '# Two (3) closed'],
    },
    { sections: [null, null, null, null], collapsed: ['One'], expected: ['A', 'B', 'C', 'D'] },
  ])(
    'leaves out the pages of a collapsed section: $collapsed',
    ({ sections, collapsed, expected }) => {
      const doc = docWithPages(['A', 'B', 'C', 'D'], sections);
      const rows = pageTreeRows(doc.pages, undefined, collapsed);
      expect(
        rows.map(row =>
          row.type === 'section'
            ? `# ${row.section} (${row.pageCount}) ${row.collapsed ? 'closed' : 'open'}`
            : row.page.title
        )
      ).toEqual(expected);
    }
  );

  it('toggles a section open and closed without touching the others', () => {
    expect(toggleSectionCollapsed([], 'One')).toEqual(['One']);
    expect(toggleSectionCollapsed(['One', 'Two'], 'One')).toEqual(['Two']);
    expect(toggleSectionCollapsed(['Two'], 'Three')).toEqual(['Two', 'Three']);
  });

  it('keeps the original page number on filtered rows', () => {
    const doc = docWithPages(['A', 'B', 'C']);
    const rows = pageTreeRows([doc.pages[2]!], [2]);
    expect(rows[0]).toMatchObject({ type: 'page', index: 2 });
  });
});

describe('significance scores for sorting pages', () => {
  it('counts cells with a significance letter and ignores blanks', () => {
    expect(
      significanceScoreFromBook({
        letters: [{ letters: 'c' }, { letters: ' ' }, { letters: 'ab' }],
      })
    ).toBe(2);
    expect(significanceScoreFromBook({ letters: [] })).toBe(0);
    expect(significanceScoreFromBook({})).toBe(0);
    expect(significanceScoreFromBook(null)).toBe(0);
    expect(significanceScoreFromBook({ letters: 'x' })).toBe(0);
  });

  it('sums table scores per page and leaves pages without a book unscored', () => {
    const table = (id: string, hidden = false) => ({ id, kind: 'table', hidden });
    const pages = [
      { id: 'p1', objects: [table('t1'), table('t2')] },
      { id: 'p2', objects: [table('t3')] },
      { id: 'p3', objects: [{ id: 'x', kind: 'text', hidden: false }] },
      { id: 'p4', objects: [table('t4', true)] },
      { id: 'p5', objects: [table('t5')] },
    ] as never;
    const books: Record<string, unknown> = {
      t1: { letters: [{ letters: 'a' }] },
      t2: { letters: [{ letters: 'b' }, { letters: 'c' }] },
      t3: { letters: [] },
      t4: { letters: [{ letters: 'z' }] },
    };
    const scores = pageSignificanceScores(pages, obj => books[obj.id]);
    expect(scores).toEqual({ p1: 3, p2: 0 });
  });
});

describe('floating toolbar placement', () => {
  const bar = { w: 300, h: 36 };

  it.each([
    [
      { x: 0.2, y: 0.5, w: 0.4, h: 0.2 },
      { w: 800, h: 450 },
    ],
    [
      { x: 0.1, y: 0.8, w: 0.3, h: 0.1 },
      { w: 1200, h: 675 },
    ],
    [
      { x: 0.6, y: 0.3, w: 0.35, h: 0.3 },
      { w: 400, h: 225 },
    ],
  ])('sits above a selection that has room, in line with its right edge', (frame, page) => {
    const at = floatingToolbarPlacement(frame, page, bar);
    expect(at.side).toBe('above');
    expect(at.top).toBeCloseTo(frame.y * page.h - 8 - bar.h, 3);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.left + bar.w).toBeLessThanOrEqual(page.w + 1e-6);
    if ((frame.x + frame.w) * page.w >= bar.w && (frame.x + frame.w) * page.w <= page.w) {
      expect(at.left).toBeCloseTo((frame.x + frame.w) * page.w - bar.w, 3);
    }
  });

  it.each([
    [{ x: 0.1, y: 0, w: 0.5, h: 0.3 }, 800, 450],
    [{ x: 0.3, y: 0.02, w: 0.2, h: 0.1 }, 1000, 562],
    [{ x: 0, y: 0.04, w: 1, h: 0.4 }, 600, 337],
  ])('flips below when the selection is at the top of the page', (frame, w, h) => {
    const at = floatingToolbarPlacement(frame, { w, h }, bar);
    expect(at.side).toBe('below');
    expect(at.top).toBeCloseTo((frame.y + frame.h) * h + 8, 3);
    expect(at.top + bar.h).toBeLessThanOrEqual(h);
  });

  it.each([
    [{ x: 0, y: 0, w: 1, h: 1 }, 800, 450],
    [{ x: 0.05, y: 0.02, w: 0.9, h: 0.96 }, 500, 281],
  ])('sits inside a selection that fills the page, and never leaves the page', (frame, w, h) => {
    const at = floatingToolbarPlacement(frame, { w, h }, bar);
    expect(at.side).toBe('inside');
    expect(at.top).toBeGreaterThanOrEqual(0);
    expect(at.top + bar.h).toBeLessThanOrEqual(h);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.left + bar.w).toBeLessThanOrEqual(w);
  });

  it('keeps a bar wider than a small selection on the page at the left edge', () => {
    const at = floatingToolbarPlacement({ x: 0, y: 0.5, w: 0.05, h: 0.1 }, { w: 800, h: 450 }, bar);
    expect(at.left).toBe(0);
  });
});

describe('saved tables dropped on a slide', () => {
  it.each([
    [
      { x: 0.5, y: 0.5 },
      { w: 0.84, h: 0.52 },
      { x: 0.08, y: 0.24 },
    ],
    [
      { x: 0.02, y: 0.02 },
      { w: 0.4, h: 0.3 },
      { x: 0, y: 0 },
    ],
    [
      { x: 0.99, y: 0.99 },
      { w: 0.4, h: 0.3 },
      { x: 0.6, y: 0.7 },
    ],
    [
      { x: 0.3, y: 0.6 },
      { w: 0.2, h: 0.2 },
      { x: 0.2, y: 0.5 },
    ],
  ])('centres on %j with size %j and stays on the page', (point, size, expected) => {
    const frame = frameAtDrop(point, size);
    expect(frame.x).toBeCloseTo(expected.x, 3);
    expect(frame.y).toBeCloseTo(expected.y, 3);
    expect(frame.x + frame.w).toBeLessThanOrEqual(1.0001);
    expect(frame.y + frame.h).toBeLessThanOrEqual(1.0001);
  });

  const tables = [
    { label: 'T3 · Awareness by age' },
    { label: 'T4 · Consideration by region' },
    { label: 'Brand ratings' },
  ];
  it.each([
    ['', 3],
    ['  ', 3],
    ['age', 1],
    ['REGION consideration', 1],
    ['t', 3],
    ['nothing', 0],
  ])('filters saved tables by "%s"', (query, count) => {
    expect(filterSavedTables(tables, query)).toHaveLength(count);
  });
});

describe('pinned outputs in the slides tray', () => {
  it.each([
    [
      'headline from a banner run',
      [{ id: 'pin-a', runId: 'run-banner', headline: 'Under-35s lead on awareness' }],
      [{ id: 'pin-a', runId: 'run-banner', label: 'Under-35s lead on awareness' }],
    ],
    [
      'title when there is no headline',
      [{ id: 'pin-b', run_id: 'run-nps', title: 'Promoters by region' }],
      [{ id: 'pin-b', runId: 'run-nps', label: 'Promoters by region' }],
    ],
    [
      'fallback label when neither headline nor title is set',
      [{ id: 'pin-c', runId: 'run-empty' }],
      [{ id: 'pin-c', runId: 'run-empty', label: 'Pinned output' }],
    ],
  ])('lists %s', (_name, pins, expected) => {
    expect(pinnedOutputOptions(pins)).toEqual(expected);
  });

  it('skips saved-table stubs, blanks and duplicate runs', () => {
    expect(
      pinnedOutputOptions([
        { id: 'from-table', runId: 'table:spec-1', headline: 'Saved as a table' },
        { id: 'no-run', headline: 'Orphan pin' },
        { id: 'pin-1', runId: 'run-shared', headline: 'First name' },
        { id: 'pin-2', runId: 'run-shared', headline: 'Duplicate run' },
        { id: 'pin-3', runId: 'run-turf', headline: 'Reach of three claims' },
      ])
    ).toEqual([
      { id: 'pin-1', runId: 'run-shared', label: 'First name' },
      { id: 'pin-3', runId: 'run-turf', label: 'Reach of three claims' },
    ]);
  });

  it.each([
    ['lead', 1],
    ['REGION brand', 1],
    ['drivers consideration', 1],
    ['zzz', 0],
  ])('filters pinned outputs by "%s"', (query, count) => {
    const pins = pinnedOutputOptions([
      { id: 'p1', runId: 'r1', headline: 'Under-35s lead on awareness' },
      { id: 'p2', runId: 'r2', headline: 'Brand use by region' },
      { id: 'p3', runId: 'r3', headline: 'Consideration drivers' },
    ]);
    expect(filterSavedTables(pins, query)).toHaveLength(count);
  });
});
