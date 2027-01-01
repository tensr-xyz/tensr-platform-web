/**
 * TEN-299: base lines stay under their tables; collapsed pages tidy without
 * clamping every object into the footer strip. Synthetic pages only.
 */

import {
  ensureAutoBaseLines,
  fitDocumentTextFrames,
  insertTable,
  normalizeReportDocument,
  normalizeTextFrame,
  setPageFooter,
} from '@/lib/report-document';
import {
  dropDuplicateBaseLines,
  dropDuplicateTables,
  frameOverlapRatio,
  dropDuplicateTitledPages,
  pageHasDetachedBaseLines,
  pageHasDuplicateBaseLines,
  pageHasGluedLiveText,
  pageHasSevereOverlap,
  pageNeedsLayoutRepair,
  pageHasSqueezedPrimaryTable,
  pageHasSqueezedTextFrame,
  pageHasUndersizedPrimaryTable,
  repairDocumentForOpen,
  placeBaseLineUnderTable,
  repairCollapsedDocument,
  repairGluedLiveText,
  repairSqueezedTextFrames,
  snapBaseLinesUnderTables,
  tidyDocumentPage,
  tidyPageLayout,
} from '@/lib/report-page-layout';

function collapsedReachOverviewPage() {
  return normalizeReportDocument({
    pages: [
      {
        id: 'reach',
        title: 'Reach overview',
        objects: [
          {
            id: 'title',
            kind: 'text',
            text: 'Reach overview',
            text_style: { font_size_pt: 22, bold: true },
            frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
            z_index: 1,
          },
          {
            id: 'table-a',
            kind: 'table',
            table_spec_id: 'spec-ft-country',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 2,
          },
          {
            id: 'table-b',
            kind: 'table',
            table_spec_id: 'spec-ft-country',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 3,
          },
          {
            id: 'live',
            kind: 'text',
            text: 'Reach is 42% in the largest market.',
            text_style: { font_size_pt: 14 },
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            binding: {
              kind: 'cell_value',
              row_key: 'r1',
              col_key: 'total',
              source_object_id: 'table-a',
            },
            z_index: 4,
          },
          {
            id: 'note',
            kind: 'shape',
            shape_type: 'callout',
            text: 'Add a note',
            frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
            z_index: 5,
          },
          {
            id: 'base-a',
            kind: 'text',
            text: 'Sample size',
            text_style: { font_size_pt: 10, color: '#6A6B66' },
            frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
            binding: { kind: 'sample_size', auto: true, source_object_id: 'table-a' },
            z_index: 6,
          },
          {
            id: 'base-b',
            kind: 'text',
            text: 'Sample size',
            text_style: { font_size_pt: 10, color: '#6A6B66' },
            frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
            binding: { kind: 'sample_size', auto: true, source_object_id: 'table-b' },
            z_index: 7,
          },
        ],
      },
    ],
  });
}

describe('TEN-299 glued live text', () => {
  it('does not treat ordinary spaced copy as glued', () => {
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Finding',
          objects: [
            {
              id: 'note',
              kind: 'text',
              text: 'Second box',
              frame: { x: 0.1, y: 0.4, w: 0.6, h: 0.2 },
            },
          ],
        },
      ],
    }).pages[0]!;
    expect(pageHasGluedLiveText(page)).toBe(false);
    expect(pageNeedsLayoutRepair(page)).toBe(false);
  });

  it('still names live text that lost its spaces', () => {
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Finding',
          objects: [
            {
              id: 'live',
              kind: 'text',
              text: 'twoboxisamongreadersx',
              frame: { x: 0.1, y: 0.4, w: 0.6, h: 0.2 },
            },
          ],
        },
      ],
    }).pages[0]!;
    expect(pageHasGluedLiveText(page)).toBe(true);
  });
});

describe('TEN-299 placeBaseLineUnderTable', () => {
  it.each([
    {
      name: 'short table leaves room below',
      table: { x: 0.06, y: 0.2, w: 0.88, h: 0.4 },
      expectShrink: false,
    },
    {
      name: 'full-height table shrinks instead of clamping the base to 0.9',
      table: { x: 0.06, y: 0.12, w: 0.88, h: 0.82 },
      expectShrink: true,
    },
    {
      name: 'two stacked full-height frames still get a base under the shrunk table',
      table: { x: 0.04, y: 0.08, w: 0.44, h: 0.9 },
      expectShrink: true,
    },
  ])('$name', ({ table, expectShrink }) => {
    const placed = placeBaseLineUnderTable(table);
    expect(placed.baseFrame.y).toBeGreaterThanOrEqual(
      placed.tableFrame.y + placed.tableFrame.h + 0.005
    );
    expect(placed.baseFrame.y + placed.baseFrame.h).toBeLessThanOrEqual(0.99);
    expect(placed.baseFrame.y).toBeLessThan(0.95);
    if (expectShrink) {
      expect(placed.tableFrame.h).toBeLessThan(table.h);
      expect(placed.tableFrame.h).toBeGreaterThanOrEqual(0.2);
    } else {
      expect(placed.tableFrame.h).toBeCloseTo(table.h, 5);
      expect(placed.overflow).toBe(false);
    }
  });
});

describe('TEN-299 ensureAutoBaseLines with two full-height tables', () => {
  it.each([
    { wording: 'brand share by market', left: 0.04, right: 0.52 },
    { wording: 'weighted reach grid', left: 0.06, right: 0.5 },
    { wording: 'unweighted crosstab', left: 0.02, right: 0.5 },
  ])('does not clamp objects into one footer strip ($wording)', ({ left, right }) => {
    let doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Two tables',
          objects: [
            {
              id: 't-left',
              kind: 'table',
              table_spec_id: 'spec-left',
              frame: { x: left, y: 0.1, w: 0.44, h: 0.82 },
            },
            {
              id: 't-right',
              kind: 'table',
              table_spec_id: 'spec-right',
              frame: { x: right, y: 0.1, w: 0.44, h: 0.82 },
            },
          ],
        },
      ],
      page_footer: { base_line: true, page_numbers: false },
    });
    doc = ensureAutoBaseLines(doc);
    const page = doc.pages[0]!;
    const tables = page.objects.filter(obj => obj.kind === 'table');
    const bases = page.objects.filter(obj => obj.binding?.kind === 'sample_size');
    expect(bases).toHaveLength(2);

    for (const table of tables) {
      expect(table.frame.y).toBeLessThan(0.5);
      expect(table.frame.h).toBeGreaterThanOrEqual(0.2);
      expect(table.frame.y).not.toBeCloseTo(0.88, 2);
    }

    const ys = new Set(bases.map(obj => Number(obj.frame.y.toFixed(3))));
    // Bases sit under their own tables — not every object at the same footer y.
    expect(ys.size).toBeGreaterThanOrEqual(1);
    for (const base of bases) {
      const sourceId = base.binding?.sourceObjectId;
      const table = tables.find(obj => obj.id === sourceId)!;
      expect(base.frame.y).toBeGreaterThanOrEqual(table.frame.y + table.frame.h - 0.001);
      expect(base.frame.y).toBeLessThan(0.95);
    }

    // A second pass must not add another line under either table.
    const again = ensureAutoBaseLines(doc);
    expect(again.pages[0]!.objects.filter(obj => obj.binding?.kind === 'sample_size')).toHaveLength(
      2
    );

    // Fitting text must not crush the tables into the 0.88 / 0.12 strip.
    const fitted = fitDocumentTextFrames(doc);
    for (const table of fitted.pages[0]!.objects.filter(obj => obj.kind === 'table')) {
      expect(table.frame.y + table.frame.h).toBeGreaterThan(0.35);
      expect(table.frame.h).toBeGreaterThan(0.15);
    }
  });
});

describe('auto base lines stay on the table they were placed under', () => {
  it('does not grow a second line when two tables share one saved table', () => {
    let doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Shared table',
          objects: [
            {
              id: 't-a',
              kind: 'table',
              table_spec_id: 'spec-shared',
              frame: { x: 0.04, y: 0.08, w: 0.44, h: 0.36 },
            },
            {
              id: 't-b',
              kind: 'table',
              table_spec_id: 'spec-shared',
              frame: { x: 0.52, y: 0.08, w: 0.44, h: 0.36 },
            },
          ],
        },
      ],
      page_footer: { base_line: true, page_numbers: false },
    });
    doc = ensureAutoBaseLines(doc);
    const bases = doc.pages[0]!.objects.filter(obj => obj.binding?.kind === 'sample_size');
    expect(bases).toHaveLength(2);
    expect(new Set(bases.map(obj => obj.binding?.sourceObjectId))).toEqual(new Set(['t-a', 't-b']));
    const again = ensureAutoBaseLines(doc);
    expect(again.pages[0]!.objects.filter(obj => obj.binding?.kind === 'sample_size')).toHaveLength(
      2
    );
  });
});

describe('TEN-299 overlap detection and tidy layout', () => {
  it('flags pages where objects overlap by more than half', () => {
    const page = collapsedReachOverviewPage().pages[0]!;
    expect(frameOverlapRatio(page.objects[1]!.frame, page.objects[2]!.frame)).toBeGreaterThan(0.5);
    expect(pageHasSevereOverlap(page)).toBe(true);
    expect(
      pageHasSevereOverlap({
        ...page,
        objects: [
          { ...page.objects[0]!, frame: { x: 0.06, y: 0.06, w: 0.4, h: 0.1 } },
          { ...page.objects[1]!, frame: { x: 0.06, y: 0.3, w: 0.8, h: 0.4 } },
        ],
      })
    ).toBe(false);
  });

  it('drops a duplicate table copy when both share a source and sit on the same spot', () => {
    const page = collapsedReachOverviewPage().pages[0]!;
    const tables = dropDuplicateTables(page.objects).filter(obj => obj.kind === 'table');
    expect(tables).toHaveLength(1);
    expect(tables[0]!.tableSpecId).toBe('spec-ft-country');
  });

  it.each([
    { label: 'reach overview collapse', build: () => collapsedReachOverviewPage() },
    {
      label: 'three-way stack of notes and a table',
      build: () =>
        normalizeReportDocument({
          pages: [
            {
              id: 'stack',
              title: 'Stacked',
              objects: [
                {
                  id: 'hd',
                  kind: 'text',
                  text: 'Market snapshot',
                  text_style: { font_size_pt: 20, bold: true },
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'grid',
                  kind: 'table',
                  table_spec_id: 'spec-grid',
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'note',
                  kind: 'text',
                  text: 'Younger readers lead.',
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'base',
                  kind: 'text',
                  text: 'Sample size',
                  binding: { kind: 'sample_size', auto: true, source_object_id: 'grid' },
                  frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
                },
              ],
            },
          ],
        }),
    },
    {
      label: 'weighted page with a callout and live value',
      build: () =>
        normalizeReportDocument({
          pages: [
            {
              id: 'w',
              title: 'Weighted',
              objects: [
                {
                  id: 't',
                  kind: 'text',
                  text: 'Weighted reach',
                  text_style: { bold: true, font_size_pt: 22 },
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'tbl',
                  kind: 'table',
                  table_spec_id: 'spec-w',
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'lv',
                  kind: 'text',
                  text: '18%',
                  binding: { kind: 'cell_value', row_key: 'a', col_key: 'b' },
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
                {
                  id: 'call',
                  kind: 'shape',
                  shape_type: 'callout',
                  text: 'Add a note',
                  frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
                },
              ],
            },
          ],
        }),
    },
  ])('tidy reflows $label into a readable page', ({ build }) => {
    const before = build();
    expect(pageHasSevereOverlap(before.pages[0]!)).toBe(true);
    const tidied = tidyDocumentPage(before, before.pages[0]!.id);
    const page = tidied.pages[0]!;
    const tables = page.objects.filter(obj => obj.kind === 'table');
    expect(tables.length).toBeGreaterThanOrEqual(1);
    const primary = tables[0]!;
    expect(primary.frame.y).toBeLessThan(0.4);
    expect(primary.frame.h).toBeGreaterThan(0.25);
    expect(pageHasSevereOverlap(page)).toBe(false);

    const base = page.objects.find(obj => obj.binding?.kind === 'sample_size');
    if (base) {
      expect(base.frame.y).toBeGreaterThanOrEqual(primary.frame.y + primary.frame.h - 0.001);
    }
    const title = page.objects.find(
      obj => obj.kind === 'text' && (obj.textStyle.bold || (obj.textStyle.fontSizePt || 0) >= 18)
    );
    if (title) {
      expect(title.frame.y).toBeLessThan(primary.frame.y);
    }
  });

  it('tidyPageLayout is idempotent on an already tidy page', () => {
    let doc = normalizeReportDocument({ pages: [{ id: 'p1', objects: [] }] });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-1' });
    doc = setPageFooter(doc, { baseLine: true });
    const once = tidyPageLayout(doc.pages[0]!);
    const twice = tidyPageLayout(once);
    expect(twice.objects.map(obj => obj.frame)).toEqual(once.objects.map(obj => obj.frame));
  });

  /**
   * QA 11 Dec: two differently keyed tables crushed into the footer strip were both
   * kept, notes clamped onto the base, and pageHasSevereOverlap stayed true so the
   * banner never cleared (L24). Three varied shapes of that class.
   */
  it.each([
    {
      label: 'two banner specs stacked with live value and callout',
      specs: ['spec-left-banner', 'spec-right-banner'] as const,
      extraNotes: true,
    },
    {
      label: 'weighted grid vs unweighted twin in the same strip',
      specs: ['spec-weighted-a', 'spec-unweighted-b'] as const,
      extraNotes: true,
    },
    {
      label: 'three-way collapse of distinct tables without a callout',
      specs: ['spec-market', 'spec-role', 'spec-age'] as const,
      extraNotes: false,
    },
  ])('tidy clears overlap for $label (QA residual-overlap class)', ({ specs, extraNotes }) => {
    const objects: Record<string, unknown>[] = [
      {
        id: 'title',
        kind: 'text',
        text: 'Overview',
        text_style: { font_size_pt: 22, bold: true },
        frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
      },
    ];
    specs.forEach((specId, index) => {
      objects.push({
        id: `table-${index}`,
        kind: 'table',
        table_spec_id: specId,
        frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
      });
      objects.push({
        id: `base-${index}`,
        kind: 'text',
        text: 'Sample size',
        binding: { kind: 'sample_size', auto: true, source_object_id: `table-${index}` },
        frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
      });
    });
    objects.push({
      id: 'live',
      kind: 'text',
      text: 'Lead market is ahead of the pack.',
      binding: { kind: 'cell_value', row_key: 'r1', col_key: 'total', source_object_id: 'table-0' },
      frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
    });
    if (extraNotes) {
      objects.push({
        id: 'note',
        kind: 'shape',
        shape_type: 'callout',
        text: 'Add a note',
        frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
      });
    }
    const page = normalizeReportDocument({ pages: [{ id: 'p', objects }] }).pages[0]!;
    expect(pageHasSevereOverlap(page)).toBe(true);

    const tidied = tidyPageLayout(page);
    const tables = tidied.objects.filter(obj => obj.kind === 'table');
    expect(tables).toHaveLength(1);
    expect(tables[0]!.frame.h).toBeGreaterThan(0.35);
    expect(tables[0]!.frame.y).toBeLessThan(0.4);
    // L24: detector after the fix must not fire.
    expect(pageHasSevereOverlap(tidied)).toBe(false);

    const base = tidied.objects.find(obj => obj.binding?.kind === 'sample_size');
    const callout = tidied.objects.find(obj => obj.kind === 'shape');
    if (base && callout) {
      const overlapY =
        Math.min(base.frame.y + base.frame.h, callout.frame.y + callout.frame.h) -
        Math.max(base.frame.y, callout.frame.y);
      const overlapX =
        Math.min(base.frame.x + base.frame.w, callout.frame.x + callout.frame.w) -
        Math.max(base.frame.x, callout.frame.x);
      expect(overlapX <= 0 || overlapY <= 0).toBe(true);
    }
  });

  it('repairCollapsedDocument tidies footer-collapsed pages and leaves readable frames', () => {
    const before = collapsedReachOverviewPage();
    expect(pageHasSevereOverlap(before.pages[0]!)).toBe(true);
    const { document: repaired, repairedPageIds } = repairCollapsedDocument(before);
    expect(repairedPageIds).toEqual(['reach']);
    const page = repaired.pages[0]!;
    expect(pageHasSevereOverlap(page)).toBe(false);
    const table = page.objects.find(obj => obj.kind === 'table')!;
    expect(table.frame.h).toBeGreaterThan(0.35);
    // Second pass is a no-op once the collapse is gone.
    expect(repairCollapsedDocument(repaired).repairedPageIds).toEqual([]);
  });

  /**
   * QA 11 Dec 21:55: tidy must leave a full-width primary (like a fresh Add), not a
   * ~60% side-column squeeze. Live text must be tall enough to show its second line.
   * Three wordings / page shapes of that class.
   */
  it.each([
    {
      label: 'bound live value + callout under a bold title',
      liveText: 'Top share is ahead in the lead market today.',
      liveStyle: { font_size_pt: 14 },
      liveBinding: { kind: 'cell_value', row_key: 'r1', col_key: 'total' },
      withCallout: true,
    },
    {
      label: 'plain 18pt commentary (not a title) + callout',
      liveText: 'Readers in the largest region lead on this metric.',
      liveStyle: { font_size_pt: 18 },
      liveBinding: undefined,
      withCallout: true,
    },
    {
      label: 'two-line live value without a callout',
      liveText: 'First line of the live summary.\nSecond line must stay visible in the box.',
      liveStyle: { font_size_pt: 14 },
      liveBinding: { kind: 'cell_value', row_key: 'a', col_key: 'b' },
      withCallout: false,
    },
  ])(
    'tidy keeps full-width table and tall live text ($label)',
    ({ liveText, liveStyle, liveBinding, withCallout }) => {
      const objects: Record<string, unknown>[] = [
        {
          id: 'title',
          kind: 'text',
          text: 'Reach overview',
          text_style: { font_size_pt: 22, bold: true },
          frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
        },
        {
          id: 'table-a',
          kind: 'table',
          table_spec_id: 'spec-primary',
          frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
        },
        {
          id: 'live',
          kind: 'text',
          text: liveText,
          text_style: liveStyle,
          binding: liveBinding,
          frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.05 },
        },
        {
          id: 'base',
          kind: 'text',
          text: 'Sample size',
          binding: { kind: 'sample_size', auto: true, source_object_id: 'table-a' },
          frame: { x: 0.08, y: 0.9, w: 0.84, h: 0.055 },
        },
      ];
      if (withCallout) {
        objects.push({
          id: 'note',
          kind: 'shape',
          shape_type: 'callout',
          text: 'Add a note',
          frame: { x: 0.08, y: 0.88, w: 0.84, h: 0.12 },
        });
      }
      const page = normalizeReportDocument({ pages: [{ id: 'p', objects }] }).pages[0]!;
      const tidied = tidyPageLayout(page);
      const table = tidied.objects.find(obj => obj.kind === 'table')!;
      expect(table.frame.w).toBeGreaterThanOrEqual(0.8);
      expect(table.frame.h).toBeGreaterThan(0.35);
      const live = tidied.objects.find(obj => obj.id === 'live')!;
      expect(live.frame.h).toBeGreaterThanOrEqual(0.08);
      expect(live.frame.y).toBeLessThan(table.frame.y);
      expect(pageHasSevereOverlap(tidied)).toBe(false);
    }
  );

  it('repair reflows a squeezed primary left by the prior side-column tidy', () => {
    const squeezed = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Reach overview',
              text_style: { font_size_pt: 22, bold: true },
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-ft',
              frame: { x: 0.06, y: 0.28, w: 0.58, h: 0.55 },
            },
            {
              id: 'live',
              kind: 'text',
              text: 'Lead market is ahead of the pack.',
              text_style: { font_size_pt: 14 },
              frame: { x: 0.68, y: 0.28, w: 0.26, h: 0.12 },
            },
            {
              id: 'note',
              kind: 'shape',
              shape_type: 'callout',
              text: 'Add a note',
              frame: { x: 0.68, y: 0.42, w: 0.26, h: 0.12 },
            },
            {
              id: 'base',
              kind: 'text',
              binding: { kind: 'sample_size', source_object_id: 'table-a' },
              frame: { x: 0.06, y: 0.85, w: 0.58, h: 0.055 },
            },
          ],
        },
      ],
    });
    expect(pageHasSqueezedPrimaryTable(squeezed.pages[0]!)).toBe(true);
    // Not a footer collapse — GET still must re-tidy this class.
    expect(pageHasSevereOverlap(squeezed.pages[0]!)).toBe(false);
    const { document: repaired, repairedPageIds } = repairCollapsedDocument(squeezed);
    expect(repairedPageIds).toEqual(['reach']);
    const table = repaired.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    expect(table.frame.w).toBeGreaterThanOrEqual(0.8);
    expect(pageHasSqueezedPrimaryTable(repaired.pages[0]!)).toBe(false);
  });

  it.each([
    ['Top14.2%twoboxisamongreaders', /14\.2%\s/],
    ['Share42%leadsmarketA', /42%\s/],
    ['n=1204weightedbase', /1204\s|weighted/],
  ])('repairGluedLiveText spaces glued numbers (%s)', (raw, expectRe) => {
    const fixed = repairGluedLiveText(raw);
    expect(fixed).toMatch(expectRe);
    expect(fixed).toMatch(/\s/);
    // Already-spaced copy is left alone.
    expect(repairGluedLiveText('Top 14.2% two-box is among readers')).toBe(
      'Top 14.2% two-box is among readers'
    );
  });

  it.each([
    {
      label: 'mid-slide thin strip with glued live value',
      table: { x: 0.06, y: 0.6, w: 0.88, h: 0.12 },
      live: 'Top14.2%twoboxisamongreaders',
    },
    {
      label: 'short full-width grid with glued share line',
      table: { x: 0.06, y: 0.55, w: 0.88, h: 0.1 },
      live: 'Share42%leadsmarketA',
    },
    {
      label: 'footer-adjacent strip with glued base phrase',
      table: { x: 0.06, y: 0.62, w: 0.88, h: 0.08 },
      live: 'n=1204weightedbase',
    },
  ])('tidy keeps full-width table and tall live text: $label', ({ table, live }) => {
    // Fails if: GET/snap-only leaves a tiny mid-slide table or glued copy.
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          title: 'Reach overview',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Reach overview',
              text_style: { font_size_pt: 22, bold: true },
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-primary',
              frame: { ...table },
            },
            {
              id: 'live',
              kind: 'text',
              text: live,
              text_style: { font_size_pt: 14 },
              paragraphs: [{ text: live }],
              runs: [{ text: live }],
              frame: { x: 0.06, y: 0.16, w: 0.88, h: 0.05 },
            },
            {
              id: 'note',
              kind: 'shape',
              shape_type: 'callout',
              text: 'Add a note',
              frame: { x: 0.68, y: 0.42, w: 0.26, h: 0.12 },
            },
            {
              id: 'base',
              kind: 'text',
              binding: { kind: 'sample_size', source_object_id: 'table-a' },
              frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    }).pages[0]!;

    expect(pageHasUndersizedPrimaryTable(page)).toBe(true);
    expect(pageHasGluedLiveText(page)).toBe(true);
    expect(pageHasSqueezedPrimaryTable(page)).toBe(false);

    const { document: repaired, repairedPageIds } = repairCollapsedDocument(
      normalizeReportDocument({ pages: [page] })
    );
    expect(repairedPageIds).toEqual(['reach']);
    const out = repaired.pages[0]!;
    const primary = out.objects.find(obj => obj.kind === 'table')!;
    const liveObj = out.objects.find(obj => obj.id === 'live')!;
    expect(primary.frame.w).toBeGreaterThanOrEqual(0.8);
    expect(primary.frame.h).toBeGreaterThan(0.35);
    expect(primary.frame.y).toBeLessThan(0.45);
    expect(pageHasUndersizedPrimaryTable(out)).toBe(false);
    expect(String(liveObj.text || '')).toMatch(/\s/);
    expect(liveObj.frame.h).toBeGreaterThanOrEqual(0.08);
    expect(pageHasGluedLiveText(out)).toBe(false);
  });

  it('repair hides duplicate titled pages so only one stays visible', () => {
    // Fails if: more than one visible page shares the same title after repair.
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'reach-a',
          title: 'Reach overview',
          objects: [
            {
              id: 't1',
              kind: 'table',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.5 },
            },
          ],
        },
        {
          id: 'reach-b',
          title: 'Reach overview',
          objects: [
            {
              id: 't2',
              kind: 'table',
              frame: { x: 0.06, y: 0.6, w: 0.88, h: 0.12 },
            },
          ],
        },
        {
          id: 'reach-hidden',
          title: 'Reach overview',
          hide_from_export: true,
          hide_from_publish: true,
          objects: [],
        },
        {
          id: 'other',
          title: 'Audience profile',
          objects: [
            {
              id: 't3',
              kind: 'table',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.4 },
            },
          ],
        },
      ],
    });
    const { document: repaired } = repairCollapsedDocument(doc);
    const visibleReach = repaired.pages.filter(
      p =>
        String(p.title || '').toLowerCase() === 'reach overview' &&
        !(p.hideFromExport && p.hideFromPublish)
    );
    expect(visibleReach).toHaveLength(1);
    expect(['reach-a', 'reach-b']).toContain(visibleReach[0]!.id);
    expect(
      repaired.pages.some(p => p.id === 'other' && !(p.hideFromExport && p.hideFromPublish))
    ).toBe(true);
    const { hiddenPageIds } = dropDuplicateTitledPages(doc);
    expect(hiddenPageIds.some(id => id === 'reach-a' || id === 'reach-b')).toBe(true);
  });

  it('keeps same-titled profile slides visible when their sections name different audiences', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'profile-harbour',
          title: 'Audience profile',
          section: 'Audience overview · Harbour clinicians',
          objects: [
            {
              id: 'harbour-body',
              kind: 'text',
              slot_id: 'content',
              text: 'Ward rounds 42%',
              frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
            },
          ],
        },
        {
          id: 'profile-night',
          title: 'Audience profile',
          section: 'Audience overview · Night dispatchers',
          objects: [
            {
              id: 'night-body',
              kind: 'text',
              slot_id: 'content',
              text: 'Route cover 31%',
              frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
            },
          ],
        },
        {
          id: 'profile-depot',
          title: 'Audience profile',
          section: 'Audience overview · Depot planners',
          objects: [
            {
              id: 'depot-body',
              kind: 'text',
              slot_id: 'content',
              text: 'Stock cover 28%',
              frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
            },
          ],
        },
      ],
    });
    const { document: repaired, hiddenPageIds } = dropDuplicateTitledPages(doc);
    expect(hiddenPageIds).toEqual([]);
    const visible = repaired.pages.filter(page => !(page.hideFromExport && page.hideFromPublish));
    expect(visible.map(page => page.section)).toEqual([
      'Audience overview · Harbour clinicians',
      'Audience overview · Night dispatchers',
      'Audience overview · Depot planners',
    ]);
  });
});

/**
 * C1 / QA 12 Dec: sample-size line left at ~92% while the table ends ~63%.
 * Three shapes of that class — ensure, repair, and text-fit all re-attach.
 */
describe('TEN-299 C1 detached base lines snap under their tables', () => {
  it.each([
    {
      label: 'readable primary with base stranded in the footer',
      table: { x: 0.06, y: 0.22, w: 0.88, h: 0.41 },
      baseY: 0.92,
    },
    {
      label: 'side-by-side market table with base far below',
      table: { x: 0.04, y: 0.18, w: 0.44, h: 0.45 },
      baseY: 0.91,
    },
    {
      label: 'weighted grid ending mid-slide with base at page bottom',
      table: { x: 0.06, y: 0.3, w: 0.88, h: 0.33 },
      baseY: 0.925,
    },
  ])('ensureAutoBaseLines snaps: $label', ({ table, baseY }) => {
    // Fails if: table bottom ~63% and sample size still at ~92%.
    const tableBottom = table.y + table.h;
    expect(tableBottom).toBeLessThan(0.7);
    expect(baseY - tableBottom).toBeGreaterThan(0.15);

    let doc = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Reach overview',
              text_style: { font_size_pt: 22, bold: true },
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-primary',
              frame: table,
            },
            {
              id: 'base',
              kind: 'text',
              text: 'Sample size',
              binding: { kind: 'sample_size', auto: true, source_object_id: 'table-a' },
              frame: { x: table.x, y: baseY, w: table.w, h: 0.055 },
            },
          ],
        },
      ],
      page_footer: { base_line: true, page_numbers: false },
    });
    expect(pageHasDetachedBaseLines(doc.pages[0]!)).toBe(true);

    doc = ensureAutoBaseLines(doc);
    const page = doc.pages[0]!;
    const liveTable = page.objects.find(obj => obj.id === 'table-a')!;
    const base = page.objects.find(obj => obj.binding?.kind === 'sample_size')!;
    expect(base.frame.y).toBeGreaterThanOrEqual(liveTable.frame.y + liveTable.frame.h - 0.001);
    expect(base.frame.y).toBeLessThanOrEqual(liveTable.frame.y + liveTable.frame.h + 0.04);
    expect(pageHasDetachedBaseLines(page)).toBe(false);
  });

  it('repair snaps detached bases without a full tidy when the page is otherwise fine', () => {
    const detached = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Reach overview',
              text_style: { font_size_pt: 22, bold: true },
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-ft',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.43 },
            },
            {
              id: 'live',
              kind: 'text',
              text: 'Lead market is ahead.',
              frame: { x: 0.06, y: 0.14, w: 0.88, h: 0.05 },
            },
            {
              id: 'base',
              kind: 'text',
              binding: { kind: 'sample_size', source_object_id: 'table-a' },
              frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    });
    expect(pageHasDetachedBaseLines(detached.pages[0]!)).toBe(true);
    expect(pageHasSqueezedPrimaryTable(detached.pages[0]!)).toBe(false);
    const { document: repaired, repairedPageIds } = repairCollapsedDocument(detached);
    expect(repairedPageIds).toEqual(['reach']);
    const page = repaired.pages[0]!;
    const table = page.objects.find(obj => obj.kind === 'table')!;
    const base = page.objects.find(obj => obj.binding?.kind === 'sample_size')!;
    // Snap only — primary stays full-width where it was (no side-column tidy).
    expect(table.frame.w).toBeGreaterThanOrEqual(0.8);
    expect(base.frame.y).toBeGreaterThanOrEqual(table.frame.y + table.frame.h - 0.001);
    expect(pageHasDetachedBaseLines(page)).toBe(false);
  });

  it('fitDocumentTextFrames keeps the base under a table it pushes down', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Overview of reach by market',
              text_style: { font_size_pt: 28, bold: true },
              frame: { x: 0.06, y: 0.04, w: 0.88, h: 0.06 },
            },
            {
              id: 'live',
              kind: 'text',
              text: 'A long live summary that needs more than one line once the frame grows for fit.',
              text_style: { font_size_pt: 16 },
              frame: { x: 0.06, y: 0.12, w: 0.88, h: 0.04 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-a',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.4 },
            },
            {
              id: 'base',
              kind: 'text',
              text: 'Sample size',
              binding: { kind: 'sample_size', source_object_id: 'table-a' },
              frame: { x: 0.06, y: 0.61, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    const page = fitted.pages[0]!;
    const table = page.objects.find(obj => obj.id === 'table-a')!;
    const base = page.objects.find(obj => obj.binding?.kind === 'sample_size')!;
    expect(base.frame.y).toBeGreaterThanOrEqual(table.frame.y + table.frame.h - 0.001);
    expect(base.frame.y - (table.frame.y + table.frame.h)).toBeLessThanOrEqual(0.04);
  });

  it('snapBaseLinesUnderTables is idempotent once attached', () => {
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'p',
          objects: [
            {
              id: 't',
              kind: 'table',
              table_spec_id: 's',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.5 },
            },
            {
              id: 'b',
              kind: 'text',
              binding: { kind: 'sample_size', source_object_id: 't' },
              frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    }).pages[0]!;
    const once = snapBaseLinesUnderTables(page);
    const twice = snapBaseLinesUnderTables(once);
    expect(twice.objects.map(obj => obj.frame)).toEqual(once.objects.map(obj => obj.frame));
    expect(pageHasDetachedBaseLines(twice)).toBe(false);
  });

  it.each([
    { text: 'Sample size', label: 'plain sample size' },
    { text: 'Sample size · weighted n=1,204', label: 'sample size with n' },
    { text: 'Base: all respondents', label: 'base colon' },
  ])('unbound $label snaps under its table', ({ text }) => {
    // Fails if: Sample size without binding.kind is invisible to snap (QA 12 Dec).
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          objects: [
            {
              id: 'table-a',
              kind: 'table',
              frame: { x: 0.06, y: 0.63, w: 0.88, h: 0.22 },
            },
            {
              id: 'base',
              kind: 'text',
              text,
              frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    }).pages[0]!;
    expect(pageHasDetachedBaseLines(page)).toBe(true);
    const out = snapBaseLinesUnderTables(page);
    const table = out.objects.find(obj => obj.kind === 'table')!;
    const base = out.objects.find(obj => obj.id === 'base')!;
    expect(base.frame.y).toBeGreaterThanOrEqual(table.frame.y + table.frame.h - 0.001);
    expect(pageHasDetachedBaseLines(out)).toBe(false);
  });
});

describe('TEN-299 C2 mid-slide short primary + bold glued live text', () => {
  it.each([
    {
      label: 'qa page-2 mid-slide',
      table: { x: 0.06, y: 0.63, w: 0.88, h: 0.22 },
      live: 'Top14.2%twoboxisamongreaders',
    },
    {
      label: 'just above old min height',
      table: { x: 0.06, y: 0.6, w: 0.88, h: 0.25 },
      live: 'Share38%leadsmarketB',
    },
    {
      label: 'short banner primary',
      table: { x: 0.06, y: 0.55, w: 0.88, h: 0.3 },
      live: 'n=991weightedbaseamongreaders',
    },
  ])('repair reflows $label on full tidy', ({ table, live }) => {
    // Fails if: h≥0.2 mid-slide + bold glued headline skip tidy (QA 12 Dec 23:10).
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'reach',
          title: 'Reach overview',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Reach overview',
              text_style: { font_size_pt: 22, bold: true },
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
            },
            {
              id: 'live',
              kind: 'text',
              text: live,
              text_style: { font_size_pt: 18, bold: true },
              paragraphs: [{ text: live }],
              runs: [{ text: live }],
              frame: { x: 0.06, y: 0.16, w: 0.88, h: 0.05 },
            },
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-primary',
              frame: { ...table },
            },
            {
              id: 'note',
              kind: 'shape',
              shape_type: 'callout',
              text: 'Add a note',
              frame: { x: 0.68, y: 0.4, w: 0.26, h: 0.12 },
            },
            {
              id: 'base',
              kind: 'text',
              text: 'Sample size',
              frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
            },
          ],
        },
      ],
    }).pages[0]!;

    expect(pageHasUndersizedPrimaryTable(page)).toBe(true);
    expect(pageHasGluedLiveText(page)).toBe(true);
    expect(pageHasDetachedBaseLines(page)).toBe(true);

    const { document: repaired, repairedPageIds } = repairCollapsedDocument(
      normalizeReportDocument({ pages: [page] })
    );
    expect(repairedPageIds).toContain('reach');
    const out = repaired.pages[0]!;
    const primary = out.objects.find(obj => obj.kind === 'table')!;
    const liveObj = out.objects.find(obj => obj.id === 'live')!;
    const base = out.objects.find(obj => obj.id === 'base')!;
    expect(primary.frame.w).toBeGreaterThanOrEqual(0.8);
    expect(primary.frame.h).toBeGreaterThan(0.35);
    expect(primary.frame.y).toBeLessThan(0.45);
    expect(String(liveObj.text || '')).toMatch(/\s/);
    expect(liveObj.frame.h).toBeGreaterThanOrEqual(0.08);
    expect(base.frame.y).toBeGreaterThanOrEqual(primary.frame.y + primary.frame.h - 0.001);
    expect(pageHasUndersizedPrimaryTable(out)).toBe(false);
    expect(pageHasGluedLiveText(out)).toBe(false);
    expect(pageHasDetachedBaseLines(out)).toBe(false);
  });

  it('opens a narrow short table at a readable size', () => {
    const page = {
      id: 'reach',
      objects: [
        {
          id: 'table-a',
          kind: 'table' as const,
          frame: { x: 0.06, y: 0.2, w: 0.55, h: 0.18 },
        },
        {
          id: 'base',
          kind: 'text' as const,
          text: 'Sample size',
          frame: { x: 0.06, y: 0.92, w: 0.88, h: 0.055 },
        },
      ],
    };
    const opened = repairDocumentForOpen(normalizeReportDocument({ pages: [page] }));
    const out = opened.pages[0]!;
    const primary = out.objects.find(obj => obj.kind === 'table')!;
    expect(primary.frame.w).toBeGreaterThanOrEqual(0.8);
    expect(primary.frame.h).toBeGreaterThan(0.35);
  });

  it('treats a short table near the top as undersized', () => {
    const page = {
      id: 'reach',
      objects: [
        {
          id: 'table-a',
          kind: 'table' as const,
          frame: { x: 0.06, y: 0.16, w: 0.88, h: 0.22 },
        },
      ],
    };
    expect(pageHasUndersizedPrimaryTable(page)).toBe(true);
  });
});

describe('TEN-294/299 Muse: duplicate bases and squeezed subtitle', () => {
  it('dedupes 256 identical Base objects on GET repair', () => {
    const bases = Array.from({ length: 256 }, (_, i) => ({
      id: `base-${i}`,
      kind: 'text' as const,
      text: 'Base',
      frame: { x: 0.06, y: 0.9, w: 0.88, h: 0.05 },
      z_index: i + 2,
    }));
    const page = {
      id: 'slide-7',
      title: 'Slide 7',
      objects: [
        {
          id: 'grid',
          kind: 'table' as const,
          tableSpecId: 't1',
          frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.5 },
          z_index: 1,
        },
        ...bases,
      ],
    };
    expect(pageHasDuplicateBaseLines(page as any)).toBe(true);
    const deduped = dropDuplicateBaseLines(page.objects as any);
    expect(
      deduped.filter(
        obj =>
          String(obj.text || '')
            .trim()
            .toLowerCase() === 'base'
      )
    ).toHaveLength(1);
    const { document, repairedPageIds } = repairCollapsedDocument(
      normalizeReportDocument({ pages: [page], page_footer: { base_line: true } })
    );
    const outBases = document.pages[0]!.objects.filter(
      obj =>
        String(obj.text || '')
          .trim()
          .toLowerCase()
          .startsWith('base') ||
        String(obj.text || '')
          .trim()
          .toLowerCase()
          .startsWith('sample size') ||
        obj.binding?.kind === 'sample_size'
    );
    expect(outBases).toHaveLength(1);
    expect(repairedPageIds).toContain('slide-7');
  });

  it('expands a Left 96% Width 4% subtitle on normalize and repair', () => {
    const thin = normalizeTextFrame({ x: 0.96, y: 0.2, w: 0.04, h: 0.1 });
    expect(thin.w).toBeGreaterThanOrEqual(0.2);
    expect(thin.x + thin.w).toBeLessThanOrEqual(1 + 1e-9);

    const page = {
      id: 'slide-1',
      title: 'Board briefing',
      objects: [
        {
          id: 'title',
          kind: 'text' as const,
          text: 'Board briefing',
          text_style: { bold: true, font_size_pt: 28 },
          frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
          z_index: 1,
        },
        {
          id: 'sub',
          kind: 'text' as const,
          text: 'Five slides for the board',
          frame: { x: 0.96, y: 0.18, w: 0.04, h: 0.12 },
          z_index: 2,
        },
      ],
    };
    expect(pageHasSqueezedTextFrame(page as any)).toBe(true);
    const loaded = normalizeReportDocument({ pages: [page] });
    const loadedSub = loaded.pages[0]!.objects.find(obj => obj.id === 'sub')!;
    expect(loadedSub.frame.w).toBeGreaterThanOrEqual(0.2);

    // Repair path still expands thin frames that appear after load (drag/import).
    const crushed = {
      ...loaded.pages[0]!,
      objects: loaded.pages[0]!.objects.map(obj =>
        obj.id === 'sub' ? { ...obj, frame: { x: 0.96, y: 0.18, w: 0.04, h: 0.12 } } : obj
      ),
    };
    expect(pageHasSqueezedTextFrame(crushed)).toBe(true);
    const fixed = repairSqueezedTextFrames(crushed);
    const fixedSub = fixed.objects.find(obj => obj.id === 'sub')!;
    expect(fixedSub.frame.w).toBeGreaterThanOrEqual(0.2);
  });

  it('ensureAutoBaseLines does not grow legacy Base copies', () => {
    const bases = Array.from({ length: 40 }, (_, i) => ({
      id: `base-${i}`,
      kind: 'text' as const,
      text: 'Base',
      frame: { x: 0.06, y: 0.88, w: 0.88, h: 0.05 },
      z_index: i + 2,
    }));
    let doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          objects: [
            {
              id: 't1',
              kind: 'table',
              table_spec_id: 'spec',
              frame: { x: 0.06, y: 0.15, w: 0.88, h: 0.55 },
              z_index: 1,
            },
            ...bases,
          ],
        },
      ],
      page_footer: { base_line: true },
    });
    doc = setPageFooter(doc, { baseLine: true });
    const once = ensureAutoBaseLines(doc);
    const twice = ensureAutoBaseLines(once);
    for (const out of [once, twice]) {
      const labels = out.pages[0]!.objects.filter(
        obj =>
          String(obj.text || '')
            .trim()
            .toLowerCase()
            .startsWith('base') ||
          String(obj.text || '')
            .trim()
            .toLowerCase()
            .startsWith('sample size') ||
          obj.binding?.kind === 'sample_size'
      );
      expect(labels).toHaveLength(1);
    }
  });

  it('keeps the arrow and Add a note above the table after repair', () => {
    const page = {
      id: 'reach',
      title: 'Reach overview',
      objects: [
        {
          id: 'title',
          kind: 'text' as const,
          text: 'Reach overview',
          text_style: { font_size_pt: 22, bold: true },
          frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
          z_index: 1,
        },
        {
          id: 'live',
          kind: 'text' as const,
          text: 'Top 14.2% two box is among readers',
          text_style: { font_size_pt: 18, bold: true },
          frame: { x: 0.06, y: 0.16, w: 0.88, h: 0.05 },
          z_index: 2,
        },
        {
          id: 'table-a',
          kind: 'table' as const,
          table_spec_id: 'spec-ft',
          frame: { x: 0.06, y: 0.58, w: 0.6, h: 0.12 },
          z_index: 3,
        },
        {
          id: 'arrow',
          kind: 'shape' as const,
          shape_type: 'arrow',
          frame: { x: 0.62, y: 0.55, w: 0.12, h: 0.1 },
          z_index: 4,
        },
        {
          id: 'note',
          kind: 'shape' as const,
          shape_type: 'callout',
          text: 'Add a note',
          frame: { x: 0.66, y: 0.52, w: 0.28, h: 0.16 },
          z_index: 5,
        },
        {
          id: 'base',
          kind: 'text' as const,
          text: 'Base',
          binding: { kind: 'sample_size' as const, source_object_id: 'table-a' },
          frame: { x: 0.06, y: 0.9, w: 0.88, h: 0.05 },
          z_index: 6,
        },
      ],
    };
    expect(pageHasSevereOverlap(page as any)).toBe(true);
    expect(pageNeedsLayoutRepair(page as any)).toBe(true);
    const { document, repairedPageIds } = repairCollapsedDocument(
      normalizeReportDocument({ pages: [page] })
    );
    expect(repairedPageIds).toContain('reach');
    const out = document.pages[0]!;
    const table = out.objects.find(obj => obj.kind === 'table')!;
    const live = out.objects.find(obj => obj.id === 'live')!;
    const shapes = out.objects.filter(obj => obj.kind === 'shape');
    expect(table.frame.h).toBeGreaterThan(0.35);
    expect(live.frame.h).toBeGreaterThanOrEqual(0.08);
    expect(pageHasSevereOverlap(out)).toBe(false);
    for (const shape of shapes) {
      expect(frameOverlapRatio(shape.frame, table.frame)).toBeLessThanOrEqual(0.05);
      expect(shape.frame.y + shape.frame.h).toBeLessThanOrEqual(table.frame.y + 0.005);
    }
    if (shapes.length === 2) {
      expect(frameOverlapRatio(shapes[0]!.frame, shapes[1]!.frame)).toBeLessThanOrEqual(0.05);
    }
  });

  it('keeps three text boxes and the preference table when a crowded page is repaired', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'p6',
          title: 'Choice + PI QA r2',
          objects: [
            {
              id: 'chart',
              kind: 'chart',
              table_spec_id: 'spec-choice',
              frame: { x: 0.08, y: 0.16, w: 0.84, h: 0.32 },
            },
            {
              id: 'table',
              kind: 'table',
              table_spec_id: 'spec-pref',
              frame: { x: 0.08, y: 0.5, w: 0.84, h: 0.28 },
            },
            {
              id: 'note-1',
              kind: 'text',
              text: 'First note',
              frame: { x: 0.12, y: 0.22, w: 0.55, h: 0.16 },
            },
            {
              id: 'note-2',
              kind: 'text',
              text: 'Second note',
              frame: { x: 0.12, y: 0.24, w: 0.55, h: 0.16 },
            },
            {
              id: 'note-3',
              kind: 'text',
              text: 'Third note',
              frame: { x: 0.12, y: 0.26, w: 0.55, h: 0.16 },
            },
          ],
        },
      ],
    });
    const repaired = repairCollapsedDocument(doc).document;
    const objects = repaired.pages[0]!.objects;
    expect(objects.filter(obj => obj.kind === 'text').map(obj => obj.text)).toEqual(
      expect.arrayContaining(['First note', 'Second note', 'Third note'])
    );
    expect(objects.some(obj => obj.kind === 'table' && obj.tableSpecId === 'spec-pref')).toBe(true);
    expect(objects.some(obj => obj.kind === 'chart')).toBe(true);
    const again = repairCollapsedDocument(repaired).document;
    expect(again.pages[0]!.objects.map(obj => obj.id).sort()).toEqual(
      objects.map(obj => obj.id).sort()
    );
  });

  it('keeps a crowded deck stable when the page is repaired again', () => {
    const objects = Array.from({ length: 24 }, (_, index) => ({
      id: `obj-${index}`,
      kind: index % 3 === 0 ? 'table' : index % 3 === 1 ? 'chart' : 'text',
      frame: { x: 0.04, y: 0.04 + (index % 8) * 0.1, w: 0.4, h: 0.08 },
      text: index % 3 === 2 ? `Finding ${index}` : undefined,
      table_spec_id: index % 3 === 0 ? 'spec-live' : undefined,
      chart_spec_id: index % 3 === 1 ? 'chart-live' : undefined,
      text_style: { font_size_pt: 14, bold: false },
      z_index: index + 1,
    }));
    const doc = normalizeReportDocument({
      pages: [{ id: 'page-a', title: 'One', layout_id: 'blank', objects }],
    });
    const once = repairCollapsedDocument(doc).document;
    const twice = repairCollapsedDocument(once).document;
    expect(once.pages[0]!.objects).toHaveLength(24);
    expect(twice.pages[0]!.objects.map(obj => obj.id).sort()).toEqual(
      once.pages[0]!.objects.map(obj => obj.id).sort()
    );
    expect(pageHasSevereOverlap(once.pages[0]!)).toBe(false);
    for (const obj of once.pages[0]!.objects) {
      expect(obj.frame.x).toBeGreaterThanOrEqual(0);
      expect(obj.frame.x + obj.frame.w).toBeLessThanOrEqual(1.001);
    }
  });
});
