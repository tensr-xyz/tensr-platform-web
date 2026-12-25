import {
  hrefOfRange,
  replaceRunsText,
  runsForText,
  setRunsHref,
  textFromRuns,
  DEFAULT_TEXT_STYLE,
  bindCommentary,
  commentaryToRewrite,
  ensureAutoBaseLines,
  setPageFooter,
  staleLiveTextWarning,
  pageStatesBase,
  PAGE_ASPECT,
  PAGE_HEIGHT_IN,
  PAGE_WIDTH_IN,
  addPage,
  alignObjects,
  alignmentGuides,
  applyDefaultLabels,
  applyPageTemplate,
  bringObjectForward,
  bringToFront,
  copyObjects,
  copyStyles,
  paintTableLook,
  deleteObject,
  deletePage,
  distributeObjects,
  cssFontStack,
  documentFromPins,
  duplicateObject,
  duplicatePage,
  upsertPinPage,
  fitDocumentTextFrames,
  fitPageTextFrames,
  frameTallEnoughForParagraphs,
  looksLikeDeckRequestBrief,
  stripTrailingBaseFootnote,
  frameForSlot,
  groupPagesIntoSection,
  inchesFrame,
  kindForLayoutSlot,
  placeholderObjectsForLayout,
  hideTableRow,
  insertDynamicText,
  insertImage,
  insertLiveValueAtRange,
  insertPageNumber,
  insertSampleSizeDescription,
  insertShape,
  insertChart,
  insertTable,
  setTableSource,
  insertTextBox,
  setObjectLiveBinding,
  bookCellRecords,
  cellValueText,
  listReportTables,
  liveTextSignature,
  liveTextRunIds,
  liveTextSpecIds,
  ensureLiveRunWordGaps,
  liveValueFromLabel,
  liveValueFromSelectValue,
  liveValueReasonText,
  liveValueShowsLabel,
  liveValueSourceTooltip,
  canonicalLiveTableSpecId,
  healLiveBindingLinks,
  nextFreeTextFrame,
  normalizeTextBinding,
  reportTableOptionLabel,
  mergeTableRowsIntoNet,
  normalizePageFooter,
  sourceFingerprint,
  sourcesFromBooks,
  staleLiveText,
  refreshLiveText,
  setObjectBinding,
  moveObject,
  normalizeFrame,
  normalizeReportDocument,
  listPageLinks,
  objectAsStyleTemplate,
  pageAsTemplate,
  pageFromPin,
  pageHref,
  pagesForExport,
  POWERPOINT_UPDATE_NOT_YET,
  pasteObjects,
  placeObjectInSlot,
  presentTableObject,
  renameTableRow,
  reorderPages,
  reorderTableRows,
  reportDocumentForApi,
  reshapeReportDocument,
  resizeObject,
  resolveTextHref,
  searchPages,
  savePageAsTemplate,
  setDefaultLabels,
  setDocumentTheme,
  setObjectHidden,
  setObjectParagraphList,
  setObjectText,
  setObjectTextStyle,
  setPageHidden,
  setPageLayout,
  setChartPalette,
  setChartType,
  setTableCellFormat,
  setTableEdits,
  setTableNote,
  setTableRules,
  setTableStyle,
  snapFrameToGrid,
  sortPages,
  tablePreviewFootnote,
  tablePreviewTitle,
  type ReportObject,
  type TextBinding,
} from './report-document';
import { fitText, frameToPt } from './text-fit';

const pins = [
  {
    id: 'pin-alpha',
    runId: 'run-1',
    headline: 'Alpha finding',
    support: 'Alpha rose.',
    bars: [{ label: 'Alpha', percent: 42 }],
    deck: true,
    keepLive: true,
  },
  {
    id: 'pin-beta',
    runId: 'run-2',
    headline: 'Beta finding',
    support: 'Beta held steady.',
    bars: [],
    deck: false,
  },
  {
    id: 'pin-gamma',
    runId: 'run-3',
    headline: 'Gamma finding',
    support: 'Gamma dropped.',
    bars: [{ label: 'Gamma', percent: 11 }],
    deck: true,
  },
];

describe('report document page model', () => {
  it('uses widescreen 16:9 and layout slot frames', () => {
    expect(PAGE_ASPECT).toBe('16:9');
    expect(Math.abs(PAGE_WIDTH_IN / PAGE_HEIGHT_IN - 16 / 9)).toBeLessThan(0.01);
    const title = frameForSlot('title_and_content', 'title');
    const content = frameForSlot('title_and_content', 'content');
    expect(title && content && title.y < content.y).toBe(true);
    expect(frameForSlot('blank', 'title')).toBeNull();
    expect(inchesFrame(title!).w).toBeGreaterThan(1);
  });

  it('seeds headline and chart placeholders when adding a layout page', () => {
    expect(kindForLayoutSlot('title_and_content', 'content')).toBe('chart');
    expect(kindForLayoutSlot('title_only', 'content')).toBe('table');
    const seeded = placeholderObjectsForLayout('title_and_content', { title: 'Finding A' });
    expect(seeded.map(obj => [obj.slotId, obj.kind])).toEqual([
      ['title', 'text'],
      ['content', 'chart'],
    ]);
    expect(seeded[0]?.text).toBe('Finding A');
    expect(seeded[0]?.frame).toEqual(frameForSlot('title_and_content', 'title'));
    expect(seeded[1]?.frame).toEqual(frameForSlot('title_and_content', 'content'));

    const doc = addPage(normalizeReportDocument({ pages: [] }), {
      title: 'Finding A',
      layoutId: 'title_and_content',
    });
    expect(doc.pages[0]?.objects.map(obj => obj.kind)).toEqual(['text', 'chart']);
    expect(doc.pages[0]?.objects.map(obj => obj.slotId)).toEqual(['title', 'content']);

    const blank = addPage(doc, { title: 'Empty', layoutId: 'blank' });
    expect(blank.pages.at(-1)?.objects).toEqual([]);

    const switched = setPageLayout(doc, doc.pages[0]!.id, 'two_content');
    expect(switched.pages[0]?.layoutId).toBe('two_content');
    expect(switched.pages[0]?.objects.filter(obj => obj.slotId === 'title')).toHaveLength(0);
    expect(
      switched.pages[0]?.objects
        .filter(obj => obj.slotId === 'content_left' || obj.slotId === 'content_right')
        .map(obj => obj.kind)
    ).toEqual(['chart', 'chart']);
  });

  it('builds live pages from pins and hides deck:false from export', () => {
    const doc = documentFromPins(pins);
    expect(doc.pages).toHaveLength(3);
    expect(doc.pages[0]?.layoutId).toBe('title_and_content');
    expect(doc.pages[0]?.objects.map(obj => obj.kind)).toEqual(['text', 'chart']);
    expect(doc.pages[0]?.objects[1]?.pinId).toBe('pin-alpha');
    expect(doc.pages[0]?.objects[1]?.runId).toBe('run-1');
    expect(pagesForExport(doc).map(page => page.title)).toEqual(['Alpha finding', 'Gamma finding']);
    // No share bars → Headline + table bound to the run (not another finding's prose).
    expect(doc.pages[1]?.layoutId).toBe('title_only');
    expect(doc.pages[1]?.objects.map(obj => obj.kind)).toEqual(['text', 'table']);
    expect(doc.pages[1]?.objects[0]?.text).toBe('Beta finding');
  });

  it('upserts a pin slide onto an existing deck without dropping cover pages', () => {
    const deck = addPage(normalizeReportDocument({}), {
      title: 'Cover',
      layoutId: 'title_page',
    });
    const { document: withPin, pageId } = upsertPinPage(deck, {
      id: 'pin-spearman',
      runId: 'run-spearman',
      headline: 'Spearman correlation',
      support: 'No real link between the pair.',
      bars: [],
      deck: true,
    });
    expect(withPin.pages).toHaveLength(2);
    const page = withPin.pages.find(item => item.id === pageId);
    expect(page?.title).toBe('No real link between the pair.');
    expect(page?.layoutId).toBe('title_only');
    expect(page?.objects.map(obj => obj.kind)).toEqual(['text', 'table']);
    expect(page?.objects[0]?.text).toBe('No real link between the pair.');
    expect(page?.objects[1]?.text).toBe('');
    const { document: refreshed, pageId: sameId } = upsertPinPage(withPin, {
      id: 'pin-spearman',
      runId: 'run-spearman',
      headline: 'Spearman correlation',
      support: 'Updated finding for this run only.',
      bars: [{ label: 'ρ', percent: 12 }],
      deck: true,
    });
    expect(sameId).toBe(pageId);
    expect(refreshed.pages).toHaveLength(2);
    expect(refreshed.pages[0]?.title).toBe('Cover');
    const again = refreshed.pages.find(item => item.id === pageId);
    expect(again?.title).toBe('Updated finding for this run only.');
    expect(again?.layoutId).toBe('title_and_content');
    expect(again?.objects.map(obj => obj.kind)).toEqual(['text', 'chart']);
  });

  it('TEN-267: pin chart pages put base bars in the footer, not on the chart', () => {
    const page = pageFromPin({
      id: 'pin-reach',
      runId: 'run-reach',
      headline: 'Reach of NYT and WSJ',
      support: 'NYT leads.',
      bars: [
        { label: 'The New York Times', percent: 53.3 },
        { label: 'The Wall Street Journal', percent: 49.7 },
        { label: 'Weighted base', percent: 4822587 },
        { label: 'Unweighted base', percent: 218 },
        { label: 'DEFF', percent: 1.1 },
      ],
      baseFooter: 'Base: n = 218, weighted 4.82m',
      deck: true,
    });
    expect(page?.layoutId).toBe('title_and_content');
    expect(page?.objects.map(obj => obj.kind)).toEqual(['text', 'chart', 'text']);
    expect(page?.objects[2]?.text).toMatch(/^Base:/);
    expect(page?.objects[2]?.text).toContain('n = 218');
    expect(page?.objects[2]?.text).not.toMatch(/deff/i);
    expect(page?.objects[2]?.textStyle.color).toBe('#6A6B66');
  });

  it.each(['correlation', 'partial_correlation', 'mann_whitney_u'] as const)(
    'TEN-267: %s pins stay a table even when bars sneak in',
    op => {
      const page = pageFromPin({
        id: `pin-${op}`,
        runId: `run-${op}`,
        op,
        headline: 'Result',
        support: 'Coefficients for the asked variables.',
        bars: [
          { label: 'Satisfaction', percent: 0.7 },
          { label: 'Trust', percent: 0.1 },
        ],
        deck: true,
      });
      expect(page?.layoutId).toBe('title_only');
      expect(page?.objects.map(obj => obj.kind)).toEqual(['text', 'table']);
    }
  );

  it('reorders, duplicates, groups, sorts, and moves objects', () => {
    const doc = documentFromPins(pins);
    const ids = doc.pages.map(page => page.id);
    const reordered = reorderPages(doc, [ids[2]!, ids[0]!, ids[1]!]);
    expect(reordered.pages.map(page => page.title)).toEqual([
      'Gamma finding',
      'Alpha finding',
      'Beta finding',
    ]);
    const duped = duplicatePage(reordered, ids[2]!);
    expect(duped.pages).toHaveLength(4);
    expect(duped.pages[1]?.title).toBe('Gamma finding (copy)');
    const grouped = groupPagesIntoSection(duped, [ids[0]!, ids[1]!], 'Insights');
    expect(grouped.pages[2]?.section).toBe('Insights');
    expect(sortPages(doc).pages[0]?.title).toBe('Alpha finding');

    const page = doc.pages[0]!;
    const chart = page.objects.find(obj => obj.kind === 'chart')!;
    const moved = moveObject(doc, page.id, chart.id, { x: 0.1, y: 0.2, w: 0.5, h: 0.4 });
    expect(moved.pages[0]?.objects.find(obj => obj.id === chart.id)?.slotId).toBeNull();
    const slotted = placeObjectInSlot(moved, page.id, chart.id, 'content');
    expect(slotted.pages[0]?.objects.find(obj => obj.id === chart.id)?.frame).toEqual(
      frameForSlot('title_and_content', 'content')
    );
    const raised = bringObjectForward(slotted, page.id, chart.id);
    expect(
      raised.pages[0]?.objects.find(obj => obj.id === chart.id)?.zIndex
    ).toBeGreaterThanOrEqual(3);
  });

  it('switches page layouts, remounts slots, and round-trips page templates', () => {
    const doc = documentFromPins(pins.slice(0, 1));
    const page = doc.pages[0]!;
    const chart = page.objects.find(obj => obj.kind === 'chart')!;
    const slotted = placeObjectInSlot(doc, page.id, chart.id, 'content');
    const switched = setPageLayout(slotted, page.id, 'two_content');
    expect(switched.pages[0]?.layoutId).toBe('two_content');
    expect(switched.pages[0]?.objects.find(obj => obj.id === chart.id)?.slotId).toBeNull();
    const remounted = placeObjectInSlot(switched, page.id, chart.id, 'content_left');
    expect(remounted.pages[0]?.objects.find(obj => obj.id === chart.id)?.frame).toEqual(
      frameForSlot('two_content', 'content_left')
    );
    expect(() => setPageLayout(doc, page.id, 'not-a-master')).toThrow(/Unknown page layout/);

    const template = pageAsTemplate(remounted.pages[0]!);
    expect(template.kind).toBe('page');
    expect(template.layoutId).toBe('two_content');
    expect(template.objects.every(obj => !obj.runId && !obj.pinId)).toBe(true);
    const applied = applyPageTemplate(doc, template, { title: 'From template' });
    expect(applied.pages.at(-1)?.title).toBe('From template');
    expect(applied.pages.at(-1)?.layoutId).toBe('two_content');
    expect(applied.pages.at(-1)?.objects).toHaveLength(template.objects.length);
    expect(applied.pages.at(-1)?.id).not.toBe(remounted.pages[0]?.id);

    const saved = savePageAsTemplate(remounted, remounted.pages[0]!.id, 'Audience profile page');
    expect(saved.pageTemplates).toHaveLength(1);
    expect(saved.pageTemplates[0]?.name).toBe('Audience profile page');
    expect(saved.theme.name).toBeTruthy();
    const themed = setDocumentTheme(saved, {
      name: 'Team theme · Test',
      fontFamily: 'Georgia',
      headingFontFamily: 'Inter',
      primaryColour: '#112233',
      chartPalette: ['#112233', '#445566'],
    });
    expect(themed.theme.fontFamily).toBe('Georgia');
    expect(themed.theme.headingFontFamily).toBe('Inter');
    const api = reportDocumentForApi(themed);
    expect((api.theme as { font_family: string }).font_family).toBe('Georgia');
    expect((api.page_templates as { name: string }[])[0]?.name).toBe('Audience profile page');

    const style = objectAsStyleTemplate(
      remounted.pages[0]!.objects.find(obj => obj.id === chart.id)!
    );
    expect(style.kind).toBe('chart');
    expect(() => objectAsStyleTemplate({ kind: 'text', text: 'Nope' })).toThrow(/chart or table/);
  });

  it('serialises snake_case for the deck export API', () => {
    const fresh = documentFromPins(pins);
    const hidden = setPageHidden(fresh, fresh.pages[0]!.id, { hideFromPublish: true });
    const payload = reportDocumentForApi(hidden);
    expect(payload.aspect).toBe('16:9');
    expect(Array.isArray(payload.pages)).toBe(true);
    const first = (payload.pages as Record<string, unknown>[])[0];
    expect(first?.hide_from_publish).toBe(true);
    expect(first?.layout_id).toBe('title_and_content');
    expect(
      normalizeReportDocument({
        pages: [
          {
            layoutId: 'two_content',
            objects: [{ kind: 'table', slotId: 'content_left' }],
          },
        ],
      }).pages[0]?.objects[0]?.frame
    ).toEqual(frameForSlot('two_content', 'content_left'));
  });

  it('snaps, aligns, distributes, and edits objects', () => {
    expect(snapFrameToGrid({ x: 0.113, y: 0.247, w: 0.33, h: 0.19 }, { step: 0.05 })).toEqual({
      x: 0.1,
      y: 0.25,
      w: 0.35,
      h: 0.2,
    });
    const subtitle = normalizeFrame({ x: 0.72, y: 0.5, w: 0.84, h: 0.12 });
    expect(subtitle.x + subtitle.w).toBeLessThanOrEqual(1);
    expect(subtitle.y + subtitle.h).toBeLessThanOrEqual(1);
    expect(subtitle.w).toBeGreaterThan(0.2);

    const doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    const withShapes = insertShape(
      insertShape(doc, pageId, {
        shapeType: 'arrow',
        frame: { x: 0.1, y: 0.2, w: 0.2, h: 0.1 },
      }),
      pageId,
      { shapeType: 'callout', frame: { x: 0.4, y: 0.5, w: 0.2, h: 0.1 } }
    );
    const withImage = insertImage(withShapes, pageId, {
      imageUrl: 'https://example.com/chart.png',
      frame: { x: 0.7, y: 0.2, w: 0.2, h: 0.2 },
    });
    const objects = withImage.pages[0]!.objects.filter(
      obj => obj.kind === 'shape' || obj.kind === 'image'
    );
    expect(objects).toHaveLength(3);
    expect(objects[0]?.shapeType).toBe('arrow');
    expect(objects[2]?.imageUrl).toBe('https://example.com/chart.png');

    const ids = objects.map(obj => obj.id);
    const aligned = alignObjects(withImage, pageId, ids, 'left');
    const xs = aligned.pages[0]!.objects.filter(obj => ids.includes(obj.id)).map(
      obj => obj.frame.x
    );
    expect(new Set(xs.map(value => Number(value.toFixed(6)))).size).toBe(1);

    const distributed = distributeObjects(aligned, pageId, ids, 'vertical');
    const ys = distributed.pages[0]!.objects.filter(obj => ids.includes(obj.id))
      .map(obj => obj.frame.y)
      .sort((a, b) => a - b);
    expect(ys[0]!).toBeLessThan(ys[1]!);
    expect(ys[1]!).toBeLessThan(ys[2]!);

    const moved = moveObject(
      distributed,
      pageId,
      ids[0]!,
      { x: 0.113, y: 0.2, w: 0.2, h: 0.1 },
      { snap: true, gridStep: 0.05 }
    );
    expect(moved.pages[0]!.objects.find(obj => obj.id === ids[0])?.frame.x).toBe(0.1);

    const resized = resizeObject(moved, pageId, ids[0]!, { width: 0.4, height: 0.25 });
    expect(resized.pages[0]!.objects.find(obj => obj.id === ids[0])?.frame).toMatchObject({
      w: 0.4,
      h: 0.25,
    });

    const duped = duplicateObject(resized, pageId, ids[0]!);
    expect(duped.pages[0]!.objects.length).toBe(resized.pages[0]!.objects.length + 1);
    const hidden = setObjectHidden(duped, pageId, ids[1]!, true);
    expect(hidden.pages[0]!.objects.find(obj => obj.id === ids[1])?.hidden).toBe(true);
    const clipped = copyObjects(hidden, pageId, [ids[0]!]);
    const beforeIds = new Set(hidden.pages[0]!.objects.map(obj => obj.id));
    const pasted = pasteObjects(hidden, pageId, clipped);
    expect(pasted.pages[0]!.objects.length).toBe(hidden.pages[0]!.objects.length + 1);
    expect(pasted.pages[0]!.objects.some(obj => !beforeIds.has(obj.id))).toBe(true);
    const front = bringToFront(pasted, pageId, ids[0]!);
    const frontZ = front.pages[0]!.objects.find(obj => obj.id === ids[0])!.zIndex;
    expect(frontZ).toBe(Math.max(...front.pages[0]!.objects.map(obj => obj.zIndex)));
    const deleted = deleteObject(front, pageId, ids[2]!);
    expect(deleted.pages[0]!.objects.some(obj => obj.id === ids[2])).toBe(false);
    const title = deleted.pages[0]!.objects.find(obj => obj.slotId === 'title')!;
    expect(
      alignmentGuides(
        deleted,
        pageId,
        { x: title.frame.x + 0.01, y: title.frame.y, w: 0.2, h: 0.1 },
        { excludeObjectIds: [ids[0]!] }
      ).some(guide => guide.axis === 'x' && guide.sourceObjectId === title.id)
    ).toBe(true);
  });

  it('searches the page tree, adds and deletes pages, and sorts by significance', () => {
    const doc = documentFromPins(pins);
    const grouped = groupPagesIntoSection(doc, [doc.pages[0]!.id], 'Insights');
    expect(searchPages(grouped, 'beta').map(page => page.title)).toEqual(['Beta finding']);
    expect(searchPages(grouped, 'insight').map(page => page.title)).toEqual(['Alpha finding']);

    const withPage = addPage(grouped, {
      title: 'Methods',
      layoutId: 'blank',
      afterPageId: doc.pages[0]!.id,
    });
    expect(withPage.pages[1]?.title).toBe('Methods');
    expect(withPage.pages[1]?.layoutId).toBe('blank');
    const trimmed = deletePage(withPage, withPage.pages[1]!.id);
    expect(trimmed.pages.every(page => page.title !== 'Methods')).toBe(true);

    const scored = sortPages(doc, 'significance', {
      [doc.pages[2]!.id]: 9,
      [doc.pages[0]!.id]: 3,
    });
    expect(scored.pages.map(page => page.title)).toEqual([
      'Gamma finding',
      'Alpha finding',
      'Beta finding',
    ]);
  });

  // Failed before the fix: selection used only caret start → line 0 (QA 10 Dec C10).
  it.each([
    {
      name: 'Cmd-A style range bullets every line',
      indexes: [0, 1, 2],
      patch: { listStyle: 'bullet' as const },
      expectStyles: ['bullet', 'bullet', 'bullet'],
      expectIndents: [0, 0, 0],
    },
    {
      name: 'indent delta on selected lines only',
      indexes: [1, 2],
      patch: { listIndentDelta: 1 },
      expectStyles: ['bullet', 'bullet', 'bullet'],
      expectIndents: [0, 1, 1],
    },
    {
      name: 'numbering on a middle span',
      indexes: [1],
      patch: { listStyle: 'number' as const },
      expectStyles: ['bullet', 'number', 'bullet'],
      expectIndents: [0, 0, 0],
    },
  ])('setObjectParagraphList: $name', ({ indexes, patch, expectStyles, expectIndents }) => {
    let doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    doc = insertTextBox(doc, pageId, {
      text: 'Level one\nLevel two\nLevel three',
      frame: { x: 0.2, y: 0.2, w: 0.4, h: 0.08 },
      textStyle: { fontSizePt: 22, listStyle: 'none', listIndent: 0 },
    });
    const box = doc.pages[0]!.objects.find(
      obj => obj.kind === 'text' && obj.text.includes('Level')
    )!;
    doc = setObjectTextStyle(doc, pageId, box.id, { listStyle: 'bullet', listIndent: 0 });
    const listed = setObjectParagraphList(doc, pageId, box.id, indexes, patch);
    const next = listed.pages[0]!.objects.find(obj => obj.id === box.id)!;
    expect(next.paragraphs?.map(p => p.listStyle)).toEqual(expectStyles);
    expect(next.paragraphs?.map(p => p.listIndent)).toEqual(expectIndents);
    // Box grows so the third line is not clipped under a short frame.
    expect(next.frame.h).toBeGreaterThan(0.08);
  });

  it('grows a short frame when multi-line text is set (TEN-143 C10)', () => {
    let doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    doc = insertTextBox(doc, pageId, {
      text: 'One',
      frame: { x: 0.2, y: 0.2, w: 0.45, h: 0.06 },
      textStyle: { fontSizePt: 18, lineSpacing: 1.4 },
    });
    const box = doc.pages[0]!.objects.find(obj => obj.text === 'One')!;
    const grown = setObjectText(doc, pageId, box.id, {
      text: 'Level one\nLevel two\nLevel three\nLevel four',
    });
    const next = grown.pages[0]!.objects.find(obj => obj.id === box.id)!;
    expect(next.frame.h).toBeGreaterThan(box.frame.h);
    expect(next.paragraphs).toHaveLength(4);
  });

  it.each([
    {
      name: 'headline 22pt bold three lines',
      text: 'Level one\nLevel two\nLevel three',
      style: { fontSizePt: 22, bold: true, lineSpacing: 1.15, listStyle: 'none' as const },
      startH: 0.08,
    },
    {
      name: 'body 18pt with bullets',
      text: 'Depth on markets\nStrongest abroad\nMostly decision makers',
      style: { fontSizePt: 18, bold: false, lineSpacing: 1.4, listStyle: 'bullet' as const },
      startH: 0.07,
    },
    {
      name: 'title 28pt spaced',
      text: 'Alpha\nBeta\nGamma\nDelta',
      style: { fontSizePt: 28, bold: true, lineSpacing: 1.5, listStyle: 'none' as const },
      startH: 0.1,
    },
  ])(
    'frameTallEnoughForParagraphs keeps full font for $name (TEN-143 C10)',
    ({ text, style, startH }) => {
      const frame = frameTallEnoughForParagraphs({ x: 0.12, y: 0.22, w: 0.55, h: startH }, text, {
        ...DEFAULT_TEXT_STYLE,
        ...style,
      });
      expect(frame.h).toBeGreaterThan(startH);
      const { widthPt, heightPt } = frameToPt(frame, {
        pageWidthIn: PAGE_WIDTH_IN,
        pageHeightIn: PAGE_HEIGHT_IN,
        padPt: 12,
      });
      const fitted = fitText(text, {
        widthPt,
        heightPt,
        maxFontPt: style.fontSizePt,
        minFontPt: 8,
        lineSpacing: style.lineSpacing,
        bold: style.bold,
      });
      // Grown frame must hold the author's size — not shrink / truncate line 3.
      expect(fitted.fontSizePt).toBe(style.fontSizePt);
      expect(fitted.truncated).toBe(false);
      expect(fitted.lines.length).toBe(text.split('\n').length);
    }
  );

  it('formats text boxes, paints styles, and renames default labels', () => {
    const doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    expect(doc.defaultLabels).toEqual({ net: 'NET', total: 'Total' });

    const withBox = insertTextBox(doc, pageId, {
      text: 'Headline',
      frame: { x: 0.15, y: 0.15, w: 0.5, h: 0.2 },
      textStyle: {
        fontFamily: 'Georgia',
        fontSizePt: 24,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        lineSpacing: 1.5,
        listStyle: 'bullet',
        listIndent: 1,
        color: '#1e6b58',
      },
    });
    const box = withBox.pages[0]!.objects.find(obj => obj.text === 'Headline')!;
    expect(box.kind).toBe('text');
    expect(box.textStyle.fontFamily).toBe('Georgia');
    expect(box.textStyle.fontSizePt).toBe(24);
    expect(box.textStyle.bold).toBe(true);
    expect(box.textStyle.align).toBe('center');
    expect(box.textStyle.verticalAlign).toBe('middle');
    expect(box.textStyle.listStyle).toBe('bullet');
    expect(box.textStyle.listIndent).toBe(1);
    expect(box.textStyle.color).toBe('#1E6B58');

    const linked = setObjectText(withBox, pageId, box.id, {
      runs: [
        { text: 'See ', bold: false },
        { text: 'methods', underline: true, href: pageHref(pageId), color: '#0000EE' },
        { text: ' page', italic: true },
      ],
    });
    const linkedBox = linked.pages[0]!.objects.find(obj => obj.id === box.id)!;
    expect(linkedBox.text).toBe('See methods page');
    expect(linkedBox.runs).toHaveLength(3);
    expect(resolveTextHref(linkedBox.runs[1]!.href)).toEqual({ kind: 'page', pageId });
    expect(resolveTextHref('https://example.com')).toEqual({
      kind: 'url',
      url: 'https://example.com',
    });
    expect(listPageLinks(linked)).toEqual([
      {
        fromPageId: pageId,
        objectId: box.id,
        pageId,
        href: pageHref(pageId),
      },
    ]);

    const styled = setObjectTextStyle(linked, pageId, box.id, {
      underline: true,
      strikethrough: true,
      listStyle: 'number',
    });
    const styledBox = styled.pages[0]!.objects.find(obj => obj.id === box.id)!;
    expect(styledBox.textStyle.underline).toBe(true);
    expect(styledBox.textStyle.strikethrough).toBe(true);
    expect(styledBox.textStyle.listStyle).toBe('number');
    expect(styledBox.textStyle.fontFamily).toBe('Georgia');

    const other = insertTextBox(styled, pageId, {
      text: 'Body copy',
      frame: { x: 0.2, y: 0.5, w: 0.4, h: 0.2 },
    });
    const otherId = other.pages[0]!.objects.find(obj => obj.text === 'Body copy')!.id;
    const painted = copyStyles(other, pageId, box.id, [otherId]);
    const paintedBox = painted.pages[0]!.objects.find(obj => obj.id === otherId)!;
    expect(paintedBox.textStyle.fontFamily).toBe('Georgia');
    expect(paintedBox.textStyle.bold).toBe(true);
    expect(paintedBox.textStyle.listStyle).toBe('number');
    expect(paintedBox.text).toBe('Body copy');

    const renamed = setDefaultLabels(painted, { net: 'Combined', total: 'All respondents' });
    expect(renamed.defaultLabels).toEqual({ net: 'Combined', total: 'All respondents' });
    expect(applyDefaultLabels('NET', renamed.defaultLabels)).toBe('Combined');
    expect(applyDefaultLabels('Total', renamed.defaultLabels)).toBe('All respondents');
    expect(applyDefaultLabels('NET Agree', renamed.defaultLabels)).toBe('Combined Agree');
    expect(applyDefaultLabels('Brand A', renamed.defaultLabels)).toBe('Brand A');

    const payload = reportDocumentForApi(renamed);
    expect(payload.default_labels).toEqual({ net: 'Combined', total: 'All respondents' });
    const apiBox = (
      (payload.pages as Record<string, unknown>[])[0]!.objects as Record<string, unknown>[]
    ).find(obj => obj.id === box.id)!;
    expect((apiBox.text_style as Record<string, unknown>).font_family).toBe('Georgia');
    expect(Array.isArray(apiBox.runs)).toBe(true);
  });

  it.each([
    {
      id: 'banded-freeze-off',
      style: {
        preset: 'banded' as const,
        freezeHeader: false,
        headerFill: '#E8F1ED',
        fontFamily: 'Georgia',
        fontSizePt: 12,
      },
      rules: [{ type: 'hide_empty', axis: 'rows' }],
    },
    {
      id: 'compact-thick-border',
      style: {
        preset: 'compact' as const,
        freezeHeader: true,
        borderWidthPt: 2,
        borderColor: '#1E6B58',
        bodyColor: '#6A6B66',
      },
      rules: [{ type: 'sort', axis: 'rows', direction: 'desc' }],
    },
    {
      id: 'client-large-type',
      style: {
        preset: 'client' as const,
        fontSizePt: 14,
        headerColor: '#A15C12',
        bodyFill: '#F6F6F3',
      },
      rules: [],
    },
  ])('format painter copies table look and rules between tables ($id)', ({ style, rules }) => {
    let doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    doc = insertTable(doc, pageId, {
      tableSpecId: 'spec-source',
      tableStyle: { preset: 'default' },
    });
    doc = insertTable(doc, pageId, {
      tableSpecId: 'spec-target',
      tableStyle: { preset: 'default' },
      frame: { x: 0.08, y: 0.55, w: 0.4, h: 0.3 },
    });
    const sourceId = doc.pages[0]!.objects.find(obj => obj.tableSpecId === 'spec-source')!.id;
    const targetId = doc.pages[0]!.objects.find(obj => obj.tableSpecId === 'spec-target')!.id;

    doc = setTableStyle(doc, pageId, sourceId, {
      ...style,
      columnWidths: { total: 120 },
      cellFormats: [{ rowId: 'r1', columnId: 'total', fill: '#FF0000' }],
    });
    doc = setTableRules(doc, pageId, sourceId, rules);
    doc = setTableStyle(doc, pageId, targetId, {
      columnWidths: { young: 90 },
      cellFormats: [{ rowId: 'aware', columnId: 'young', bold: true }],
    });
    doc = setTableEdits(doc, pageId, targetId, { renames: { aware: 'Kept rename' } });

    const painted = copyStyles(doc, pageId, sourceId, [targetId]);
    const target = painted.pages[0]!.objects.find(obj => obj.id === targetId)!;
    const source = painted.pages[0]!.objects.find(obj => obj.id === sourceId)!;

    expect(target.tableStyle.preset).toBe(style.preset);
    expect(target.tableStyle.freezeHeader).toBe(
      style.freezeHeader ?? source.tableStyle.freezeHeader
    );
    if (style.headerFill) expect(target.tableStyle.headerFill).toBe(style.headerFill);
    if (style.fontFamily) expect(target.tableStyle.fontFamily).toBe(style.fontFamily);
    if (style.fontSizePt) expect(target.tableStyle.fontSizePt).toBe(style.fontSizePt);
    if (style.borderWidthPt) expect(target.tableStyle.borderWidthPt).toBe(style.borderWidthPt);
    if (style.borderColor) expect(target.tableStyle.borderColor).toBe(style.borderColor);
    if (style.bodyColor) expect(target.tableStyle.bodyColor).toBe(style.bodyColor);
    if (style.headerColor) expect(target.tableStyle.headerColor).toBe(style.headerColor);
    if (style.bodyFill) expect(target.tableStyle.bodyFill).toBe(style.bodyFill);
    expect(target.tableRules.map(rule => rule.type)).toEqual(rules.map(rule => rule.type));
    // Target's own sizes, cell formats, and edits stay put.
    expect(target.tableStyle.columnWidths).toEqual({ young: 90 });
    expect(target.tableStyle.cellFormats).toEqual([
      expect.objectContaining({ rowId: 'aware', columnId: 'young', bold: true }),
    ]);
    expect(target.tableEdits.renames.aware).toBe('Kept rename');
    expect(source.tableStyle.columnWidths).toEqual({ total: 120 });
    expect(paintTableLook(source.tableStyle, target.tableStyle).preset).toBe(style.preset);
  });

  it('setTableCellFormat merges fill then bold on the same cell (TEN-147 C4)', () => {
    const doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    const withTable = insertTable(doc, pageId, {
      tableSpecId: 'spec-1',
      tableStyle: { preset: 'default' },
    });
    const table = withTable.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    const filled = setTableCellFormat(withTable, pageId, table.id, 'aware', 'total', {
      fill: '#1E6B58',
    });
    const bolded = setTableCellFormat(filled, pageId, table.id, 'aware', 'total', {
      bold: true,
    });
    const second = setTableCellFormat(bolded, pageId, table.id, 'aware', 'young', {
      fill: '#A15C12',
    });
    const obj = second.pages[0]!.objects.find(item => item.id === table.id)!;
    expect(obj.tableStyle.cellFormats).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rowId: 'aware',
          columnId: 'total',
          fill: '#1E6B58',
          bold: true,
        }),
        expect.objectContaining({
          rowId: 'aware',
          columnId: 'young',
          fill: '#A15C12',
        }),
      ])
    );
    expect(obj.tableStyle.cellFormats).toHaveLength(2);
  });

  it('stores table style, rules and edits and re-applies them to a live book', () => {
    const doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    const withTable = insertTable(doc, pageId, {
      tableSpecId: 'spec-1',
      tableStyle: { preset: 'compact' },
      tableRules: [{ type: 'hide_empty', axis: 'rows' }],
    });
    const table = withTable.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    expect(table.tableSpecId).toBe('spec-1');
    expect(table.tableStyle.preset).toBe('compact');
    expect(table.tableStyle.fontSizePt).toBe(8);

    const styled = setTableStyle(withTable, pageId, table.id, {
      preset: 'client',
      freezeHeader: false,
    });
    const ruled = setTableRules(styled, pageId, table.id, [{ type: 'hide_empty' }]);
    const noted = setTableNote(ruled, pageId, table.id, 'Fieldwork ran last March.');
    const renamed = renameTableRow(noted, pageId, table.id, 'r1', 'Brand One');
    const hidden = hideTableRow(renamed, pageId, table.id, 'r3');
    const ordered = reorderTableRows(hidden, pageId, table.id, ['r2', 'r1']);
    const merged = mergeTableRowsIntoNet(ordered, pageId, table.id, ['r1', 'r2'], 'NET Brands');
    const obj = merged.pages[0]!.objects.find(item => item.id === table.id)!;
    expect(obj.tableNote).toBe('Fieldwork ran last March.');
    expect(obj.tableEdits.renames.r1).toBe('Brand One');
    expect(obj.tableEdits.hiddenRowIds).toContain('r3');
    expect(obj.tableEdits.merges[0]?.label).toBe('NET Brands');
    const api = reportDocumentForApi(merged) as {
      pages: Array<{ objects: Array<{ table_note?: string }> }>;
    };
    expect(api.pages[0]!.objects.find(item => item.table_note)?.table_note).toBe(
      'Fieldwork ran last March.'
    );

    const presented = presentTableObject(merged, pageId, table.id, {
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'r1',
          label: 'One',
          kind: 'category',
          cells: [{ stub_row_id: 'r1', banner_id: 'total', percent: 40, unweighted_n: 40 }],
        },
        {
          id: 'r2',
          label: 'Two',
          kind: 'category',
          cells: [{ stub_row_id: 'r2', banner_id: 'total', percent: 30, unweighted_n: 30 }],
        },
        {
          id: 'r3',
          label: 'Three',
          kind: 'category',
          cells: [{ stub_row_id: 'r3', banner_id: 'total', percent: 20, unweighted_n: 20 }],
        },
        {
          id: 'empty',
          label: 'Empty',
          kind: 'category',
          cells: [{ stub_row_id: 'empty', banner_id: 'total', percent: 0, unweighted_n: 0 }],
        },
      ],
    });
    const labels = presented.rows.map(row => String(row.label || ''));
    expect(labels).toContain('NET Brands');
    expect(labels).not.toContain('Three');
    expect(labels).not.toContain('Empty');

    const payload = reportDocumentForApi(merged);
    const apiTable = (
      (payload.pages as Record<string, unknown>[])[0]!.objects as Record<string, unknown>[]
    ).find(item => item.id === table.id)!;
    expect((apiTable.table_style as Record<string, unknown>).preset).toBe('client');
    expect(Array.isArray(apiTable.table_rules)).toBe(true);
    expect((apiTable.table_edits as Record<string, unknown>).renames).toEqual({
      r1: 'Brand One',
    });
  });
});

describe('reshapeReportDocument', () => {
  it('prepends a board variant and keeps the full report', () => {
    const source = addPage(documentFromPins(pins), {
      title: 'How to read this report',
      layoutId: 'title_and_content',
      section: 'Methods',
    });
    const originalIds = source.pages.map(page => page.id);
    const result = reshapeReportDocument(source, {
      kind: 'board',
      maxSlides: 5,
      includeRecommendations: true,
      recommendationCount: 3,
      recommendationBullets: ['Prioritise awareness', 'Watch value', 'Revisit the gap'],
    });
    expect(result.keptFull).toBe(true);
    expect(result.variantSection).toBe('Board');
    expect(originalIds.every(id => result.document.pages.some(page => page.id === id))).toBe(true);
    const board = result.document.pages.filter(page => page.section === 'Board');
    expect(board[0]?.id).toBe(result.document.pages[0]?.id);
    expect(board[0]?.layoutId).toBe('title_page');
    expect(board.some(page => page.title === 'Implications')).toBe(true);
    expect(board.every(page => page.title !== 'How to read this report')).toBe(true);
    expect(
      board.filter(page => page.title !== 'Implications' && page.layoutId !== 'title_page')
    ).toHaveLength(2);
  });

  it('picks strongest insights and skips title/exec for a board version', () => {
    let doc = addPage(normalizeReportDocument({ pages: [] }), {
      title: 'Audience Check',
      layoutId: 'title_page',
      section: 'Title',
    });
    doc = addPage(doc, {
      title: 'Executive summary',
      layoutId: 'title_and_content',
      section: 'Executive summary',
    });
    doc = addPage(doc, {
      title: 'United States share higher among female than male respondents (62.8% vs 60.8%)',
      layoutId: 'title_and_content',
      section: 'Insights',
    });
    doc = addPage(doc, {
      title: 'UK reads Global Ledger more (35% vs 28%)',
      layoutId: 'title_and_content',
      section: 'Insights',
    });
    doc = addPage(doc, {
      title: 'The Exchange over-indexes in Germany (22% vs 14%)',
      layoutId: 'title_and_content',
      section: 'Insights',
    });
    const chartPageIds = doc.pages
      .filter(page => page.section === 'Insights' && !page.title.includes('62.8%'))
      .map(page => page.id);
    for (const pageId of chartPageIds) {
      doc = insertTable(doc, pageId, { runId: `run-${pageId}`, tableSpecId: `spec-${pageId}` });
    }

    const result = reshapeReportDocument(doc, {
      kind: 'board',
      maxSlides: 5,
      includeRecommendations: true,
    });
    const board = result.document.pages.filter(page => page.section === 'Board');
    // Title + 2 strong findings + Implications (weak gap dropped, not used as padding).
    expect(board).toHaveLength(4);
    expect(board[0]?.layoutId).toBe('title_page');
    expect(board[0]?.title).toBe('Audience Check');
    expect(board[board.length - 1]?.title).toBe('Implications');
    const findingTitles = board.slice(1, -1).map(page => page.title);
    expect(findingTitles).toContain('UK reads Global Ledger more (35% vs 28%)');
    expect(findingTitles).toContain('The Exchange over-indexes in Germany (22% vs 14%)');
    expect(findingTitles.every(title => !title.includes('62.8%'))).toBe(true);
    const implBody =
      board[board.length - 1]?.objects.find(obj => obj.slotId === 'content')?.text || '';
    expect(implBody).not.toContain('Focus on:');
    expect(implBody).not.toContain('• •');
    expect(implBody.trimStart().startsWith('• ')).toBe(false);
  });

  it('refreshes sample-size, page-number and cell-bound live text', () => {
    const doc = documentFromPins(pins.slice(0, 1));
    const pageId = doc.pages[0]!.id;
    const withTable = insertTable(doc, pageId, { runId: 'run-1', tableSpecId: 'spec-live' });
    const table = withTable.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    const bookV1 = {
      base_label: 'Unweighted, n = 100',
      base_footer: 'Unweighted, n = 100',
      cells: [{ stub_label: 'Aware', banner_label: 'Total', percent: 42, count: 42 }],
    };
    const withBase = insertSampleSizeDescription(withTable, pageId, {
      sourceObjectId: table.id,
      runId: 'run-1',
      source: bookV1,
    });
    const withCell = insertDynamicText(withBase, pageId, {
      rowKey: 'Aware',
      colKey: 'Total',
      sourceObjectId: table.id,
      runId: 'run-1',
      source: bookV1,
      prefix: 'Awareness is ',
    });
    const withPage = insertPageNumber(withCell, pageId, { template: 'Page {n} of {total}' });

    const base = withPage.pages[0]!.objects.find(obj => obj.binding?.kind === 'sample_size')!;
    const cell = withPage.pages[0]!.objects.find(obj => obj.binding?.kind === 'cell')!;
    const pageNo = withPage.pages[0]!.objects.find(obj => obj.binding?.kind === 'page_number')!;
    expect(base.text).toBe('Unweighted, n = 100');
    expect(cell.text).toBe('Awareness is 42%');
    expect(pageNo.text).toBe('Page 1 of 1');

    const bookV2 = {
      base_label: 'base 180 weighted (unweighted 150)',
      base_footer: 'Base: 180 weighted (unweighted 150)',
      weight: {
        weight_aware: true,
        weighted_n: 180,
        unweighted_n: 150,
        kish_effective_base: 140,
      },
      cells: [{ stub_label: 'Aware', banner_label: 'Total', percent: 55.5, count: 83 }],
    };
    const refreshed = refreshLiveText(withPage, { 'run-1': bookV2 });
    const base2 = refreshed.pages[0]!.objects.find(obj => obj.binding?.kind === 'sample_size')!;
    const cell2 = refreshed.pages[0]!.objects.find(obj => obj.binding?.kind === 'cell')!;
    expect(base2.text).toBe('Base: 180 weighted (unweighted 150)');
    expect(cell2.text).toBe('Awareness is 55.5%');
    expect(base2.binding?.stale).toBe(false);
    expect(cell2.binding?.fingerprint).toBeTruthy();

    const payload = reportDocumentForApi(refreshed);
    const apiBase = (
      (payload.pages as Record<string, unknown>[])[0]!.objects as Record<string, unknown>[]
    ).find(obj => (obj.binding as Record<string, unknown> | null)?.kind === 'sample_size')!;
    expect((apiBase.binding as Record<string, unknown>).kind).toBe('sample_size');

    const rebound = setObjectBinding(refreshed, pageId, cell2.id, {
      kind: 'page_number',
      template: '{n} / {total}',
    });
    const pageLive = rebound.pages[0]!.objects.find(obj => obj.id === cell2.id)!;
    expect(pageLive.binding?.kind).toBe('page_number');
    expect(pageLive.text).toBe('1 / 1');
    expect(liveValueShowsLabel(pageLive.binding)).toBe('Page number');
    expect(liveValueFromLabel(pageLive.binding)).toBe('This report');
    expect(liveValueShowsLabel(base2.binding)).toBe('Sample size');
    expect(
      liveValueFromLabel(cell2.binding, refreshed.pages[0]!.objects, { pageTitle: 'Awareness' })
    ).toMatch(/T\d+ · Awareness/);
  });

  it('expands clipped commentary and keeps Inter from falling back to serif', () => {
    const long =
      'Culture shapes food and nutrition advice for 77.1% of respondents, while 22.9% say it does not (n = 380). This makes cultural context a routine part of recommendations rather than an exception across markets and care settings.';
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'page-clip',
          title: 'Finding',
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'comment',
              kind: 'text',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.12 },
              text: long,
              // Legacy decks used the 18pt default and clipped under a 0.12 frame.
              text_style: { font_family: 'Inter', font_size_pt: 18 },
              z_index: 1,
            },
            {
              id: 'table',
              kind: 'table',
              table_spec_id: 'spec-1',
              frame: { x: 0.06, y: 0.34, w: 0.88, h: 0.56 },
              z_index: 2,
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    const comment = fitted.pages[0]!.objects.find(obj => obj.id === 'comment')!;
    const table = fitted.pages[0]!.objects.find(obj => obj.id === 'table')!;
    expect(comment.frame.h).toBeGreaterThan(0.12);
    expect(table.frame.y).toBeGreaterThanOrEqual(comment.frame.y + comment.frame.h + 0.03);
    expect(cssFontStack('Inter')).toMatch(/^Inter, system-ui, sans-serif$/);
    expect(cssFontStack('Inter')).not.toMatch(/(^|,\s*)serif\b/);
  });

  it('TEN-294 grows a commentary box that is short by less than one glyph', () => {
    const body =
      'Most common theme for Why did you give that satisfaction score?: Positive (17.4%). Draft codeframe ready to review.';
    const stored = 0.10358333333333333;
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'themes',
          title: 'Themes',
          objects: [
            {
              id: 'body',
              kind: 'text',
              text: body,
              frame: { x: 0.06, y: 0.22, w: 0.88, h: stored },
              text_style: { font_family: 'Inter', font_size_pt: 14, line_spacing: 1.35 },
              z_index: 1,
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    const text = fitted.pages[0]!.objects.find(obj => obj.id === 'body')!;
    const needed = frameTallEnoughForParagraphs(
      { ...text.frame, h: stored },
      body,
      text.textStyle
    ).h;
    expect(needed).toBeGreaterThan(stored);
    expect(text.frame.h + 1e-6).toBeGreaterThanOrEqual(needed);
  });

  it('promotes insight tables on Headline + chart to charts and remounts other tables', () => {
    const insight = normalizeReportDocument({
      pages: [
        {
          id: 'page-chart',
          title: 'Referral to Registered Dietitians',
          section: 'Insights',
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'title',
              kind: 'text',
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
              text: 'Referral to Registered Dietitians for specialist support.',
              text_style: { font_family: 'Inter', font_size_pt: 22, bold: true },
            },
            {
              id: 'comment',
              kind: 'text',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.08 },
              text: 'Most respondents want specialist support.',
              text_style: { font_family: 'Inter', font_size_pt: 14 },
            },
            {
              id: 'grid',
              kind: 'table',
              table_spec_id: 'spec-referral',
              frame: { x: 0.06, y: 0.3, w: 0.88, h: 0.5 },
            },
          ],
        },
      ],
    });
    const fittedInsight = fitDocumentTextFrames(insight);
    const title = fittedInsight.pages[0]!.objects.find(obj => obj.id === 'title')!;
    const comment = fittedInsight.pages[0]!.objects.find(obj => obj.id === 'comment')!;
    const grid = fittedInsight.pages[0]!.objects.find(obj => obj.id === 'grid')!;
    expect(fittedInsight.pages[0]!.layoutId).toBe('title_and_content');
    expect(grid.kind).toBe('chart');
    expect(comment.frame.y).toBeGreaterThanOrEqual(title.frame.y + title.frame.h + 0.03);
    expect(grid.frame.y).toBeGreaterThanOrEqual(comment.frame.y + comment.frame.h + 0.03);

    const evidence = normalizeReportDocument({
      pages: [
        {
          id: 'page-table',
          title: 'Evidence',
          section: 'Evidence',
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'grid',
              kind: 'table',
              table_spec_id: 'spec-ev',
              frame: { x: 0.06, y: 0.3, w: 0.88, h: 0.5 },
            },
          ],
        },
      ],
    });
    const fittedEvidence = fitDocumentTextFrames(evidence);
    expect(fittedEvidence.pages[0]!.layoutId).toBe('title_only');
    expect(fittedEvidence.pages[0]!.objects.find(obj => obj.id === 'grid')!.kind).toBe('table');
  });

  it('hides Study pages that stored the chat request as the brief', () => {
    expect(
      looksLikeDeckRequestBrief(
        'Executive summary, 10 to 15 insight slides with a clear narrative.'
      )
    ).toBe(true);
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'study',
          title: 'Study',
          section: 'Title',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Study',
              text_style: { font_family: 'Inter', font_size_pt: 22, bold: true },
            },
            {
              id: 'body',
              kind: 'text',
              text: 'Executive summary, 10 to 15 insight slides with a clear narrative.',
              text_style: { font_family: 'Inter', font_size_pt: 14 },
            },
          ],
        },
        {
          id: 'exec',
          title: 'Executive summary',
          section: 'Executive summary',
          objects: [
            {
              id: 'exec-body',
              kind: 'text',
              text: '• Blue leads at 62%.',
              text_style: { font_family: 'Inter', font_size_pt: 14 },
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    // Empty opening brief (chat ask only) is removed; exec summary stays.
    expect(fitted.pages.map(page => page.id)).toEqual(['exec']);
  });

  it('remints duplicate page ids so React keys stay unique', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: '8faf62c889f071704fa1893ab2b84cc9-NPR',
          title: 'Insight A',
          objects: [
            { id: 'obj-dup', kind: 'text', text: 'A1' },
            { id: 'obj-dup', kind: 'text', text: 'A2' },
          ],
        },
        {
          id: '8faf62c889f071704fa1893ab2b84cc9-NPR',
          title: 'Insight B',
          objects: [{ id: 'obj-b', kind: 'text', text: 'B' }],
        },
      ],
    });
    expect(doc.pages).toHaveLength(2);
    expect(doc.pages[0]!.id).not.toBe(doc.pages[1]!.id);
    expect(doc.pages[0]!.objects[0]!.id).not.toBe(doc.pages[0]!.objects[1]!.id);
  });

  it('clears a Title-section body that stored the deck chat request', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'title-page',
          title: 'Ready meals study',
          section: 'Title',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'Ready meals study',
              text_style: { font_family: 'Inter', font_size_pt: 22, bold: true },
            },
            {
              id: 'body',
              kind: 'text',
              text: 'Executive summary, 10 to 15 insight slides with a clear narrative.',
              text_style: { font_family: 'Inter', font_size_pt: 14 },
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    const body = fitted.pages[0]!.objects.find(obj => obj.id === 'body')!;
    expect(body.hidden).toBe(true);
    expect(body.text).toBe('');
    const title = fitted.pages[0]!.objects.find(obj => obj.id === 'title')!;
    expect(title.hidden).toBe(false);
    expect(title.text).toBe('Ready meals study');
  });

  it('pushes commentary under a tall title and strips Base footers above tables', () => {
    expect(stripTrailingBaseFootnote('Lead at 54.2%. Base: Unweighted, n = 380')).toBe(
      'Lead at 54.2%.'
    );
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'page-overlap',
          objects: [
            {
              id: 'title',
              kind: 'text',
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
              text: 'No leads at 54.2% among people who prefer print materials over digital channels for patient education yours?',
              text_style: { font_family: 'Inter', font_size_pt: 22, bold: true },
              z_index: 1,
            },
            {
              id: 'comment',
              kind: 'text',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.1 },
              text: 'No leads at 54.2% for print. Base: Unweighted, n = 380',
              text_style: { font_family: 'Inter', font_size_pt: 14 },
              z_index: 2,
            },
            {
              id: 'table',
              kind: 'table',
              table_spec_id: 'spec-1',
              frame: { x: 0.06, y: 0.34, w: 0.88, h: 0.5 },
              z_index: 3,
            },
          ],
        },
      ],
    });
    const fitted = fitDocumentTextFrames(doc);
    const title = fitted.pages[0]!.objects.find(obj => obj.id === 'title')!;
    const comment = fitted.pages[0]!.objects.find(obj => obj.id === 'comment')!;
    const table = fitted.pages[0]!.objects.find(obj => obj.id === 'table')!;
    expect(title.frame.h).toBeGreaterThan(0.12);
    expect(comment.frame.y).toBeGreaterThanOrEqual(title.frame.y + title.frame.h + 0.03);
    expect(comment.text).toBe('No leads at 54.2% for print.');
    expect(table.frame.y).toBeGreaterThanOrEqual(comment.frame.y + comment.frame.h + 0.03);
  });

  it('migrates browser serif defaults to Inter and keeps Times New Roman', () => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          objects: [
            {
              id: 'a',
              kind: 'text',
              text: 'House',
              text_style: { font_family: 'serif' },
            },
            {
              id: 'b',
              kind: 'text',
              text: 'Chosen',
              text_style: { font_family: 'Times New Roman' },
            },
          ],
        },
      ],
    });
    expect(doc.pages[0]!.objects[0]!.textStyle.fontFamily).toBe('Inter');
    expect(doc.pages[0]!.objects[1]!.textStyle.fontFamily).toBe('Times New Roman');
    expect(cssFontStack('serif')).toMatch(/^Inter, system-ui, sans-serif$/);
  });

  it('fits only the named page so first paint stays cheap on large decks', () => {
    const long =
      'Culture shapes food and nutrition advice for 77.1% of respondents, while 22.9% say it does not.';
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'page-a',
          objects: [
            {
              id: 'a',
              kind: 'text',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.08 },
              text: long,
              text_style: { font_family: 'Inter', font_size_pt: 18 },
            },
          ],
        },
        {
          id: 'page-b',
          objects: [
            {
              id: 'b',
              kind: 'text',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.08 },
              text: long,
              text_style: { font_family: 'Inter', font_size_pt: 18 },
            },
          ],
        },
      ],
    });
    const firstOnly = fitPageTextFrames(doc, 'page-a');
    expect(firstOnly.pages[0]!.objects[0]!.frame.h).toBeGreaterThan(0.08);
    expect(firstOnly.pages[1]!.objects[0]!.frame.h).toBe(0.08);
  });

  it('shows the table preview title and the footer the API stamped', () => {
    expect(tablePreviewTitle({ title: 'Frequency Table: Patient culture' })).toBe(
      'Frequency Table: Patient culture'
    );
    expect(
      tablePreviewFootnote({
        base_label: 'Base: all respondents (380)',
        weight: { weight_aware: true, weighted_n: 380, unweighted_n: 380 },
        significance_display: 'column_letters',
        significance_alpha: 0.05,
        letters: [{ row: 'Yes', col: 'Total', letters: 'a' }],
        base_footer: 'Base: all respondents (380) · Weighted · Letters: 95% vs column',
      })
    ).toBe('Base: all respondents (380) · Weighted · Letters: 95% vs column');
  });
});

describe('setTableSource', () => {
  const tableOf = (doc: ReturnType<typeof insertTable>, pageId: string) =>
    doc.pages.find(page => page.id === pageId)!.objects.find(obj => obj.kind === 'table')!;

  it.each([
    { start: { tableSpecId: null }, next: 'spec-1', expected: 'spec-1' },
    { start: { tableSpecId: 'spec-a' }, next: 'spec-b', expected: 'spec-b' },
    { start: { tableSpecId: 'spec-a' }, next: '  ', expected: null },
    { start: { tableSpecId: 'spec-a' }, next: null, expected: null },
  ])('links $start to $next', ({ start, next, expected }) => {
    const base = normalizeReportDocument({});
    const withPage = addPage(base, { title: 'Page' });
    const pageId = withPage.pages[0]!.id;
    const inserted = insertTable(withPage, pageId, {
      ...start,
      tableRules: [{ type: 'shade_alternate_rows' }],
      tableEdits: { renames: { a: 'Alpha' } },
    });
    const objectId = tableOf(inserted, pageId).id;
    const linked = tableOf(setTableSource(inserted, pageId, objectId, next), pageId);
    expect(linked.tableSpecId).toBe(expected);
    // Rules and edits are the user's and stay when the data source changes.
    expect(linked.tableRules).toHaveLength(1);
    expect(linked.tableEdits.renames).toEqual({ a: 'Alpha' });
  });

  it('drops an analysis-run link when a saved table is chosen', () => {
    const withPage = addPage(normalizeReportDocument({}), { title: 'Page' });
    const pageId = withPage.pages[0]!.id;
    const inserted = insertTable(withPage, pageId, { runId: 'run-1' });
    const objectId = tableOf(inserted, pageId).id;
    const linked = tableOf(setTableSource(inserted, pageId, objectId, 'spec-9'), pageId);
    expect(linked.runId).toBeNull();
    expect(linked.tableSpecId).toBe('spec-9');
  });
});

// TEN-149: live text reads real table books by label and says why it is flagged.
type LiveBookOptions = {
  rows: Array<[string, string]>;
  banners: Array<[string, string]>;
  values: Record<string, number>;
  shape: 'engine' | 'presented';
  baseLabel?: string;
};

function liveBook(options: LiveBookOptions): Record<string, unknown> {
  const banner_columns = options.banners.map(([id, label]) => ({ id, label }));
  if (options.shape === 'engine') {
    return {
      spec: { id: 'spec-a' },
      base_label: options.baseLabel || 'Base: all respondents (200)',
      banner_columns,
      stubs: [{ id: 'q1', rows: options.rows.map(([id, label]) => ({ id, label })) }],
      cells: options.rows.flatMap(([rowId]) =>
        options.banners.map(([bannerId]) => ({
          stub_row_id: rowId,
          banner_id: bannerId,
          percent: options.values[`${rowId}:${bannerId}`] ?? 0,
        }))
      ),
    };
  }
  return {
    spec_id: 'spec-a',
    base_label: options.baseLabel || 'Base: 150',
    banner_columns,
    rows: options.rows.map(([id, label]) => ({
      id,
      label,
      kind: 'value',
      cells: options.banners.map(([bannerId]) => ({
        banner_id: bannerId,
        percent: options.values[`${id}:${bannerId}`] ?? 0,
      })),
    })),
  };
}

describe('live text over real table books (TEN-149)', () => {
  const cases: Array<{
    name: string;
    book: Record<string, unknown>;
    rowKey: string;
    colKey: string | null;
    expected: string;
  }> = [
    {
      name: 'engine book, named column',
      book: liveBook({
        shape: 'engine',
        rows: [
          ['r1', 'Daily'],
          ['r2', 'Weekly'],
        ],
        banners: [
          ['total', 'Total'],
          ['b1', 'Under 35'],
        ],
        values: { 'r1:total': 31, 'r1:b1': 44.5, 'r2:total': 12, 'r2:b1': 8 },
      }),
      rowKey: 'Weekly',
      colKey: 'Under 35',
      expected: '8%',
    },
    {
      name: 'presented book, case-insensitive and not a partial match',
      book: liveBook({
        shape: 'presented',
        rows: [
          ['a', 'Very satisfied'],
          ['b', 'Satisfied'],
        ],
        banners: [
          ['n', 'North'],
          ['total', 'Total'],
        ],
        values: { 'a:n': 20, 'a:total': 25, 'b:n': 40, 'b:total': 35.5 },
      }),
      rowKey: 'satisfied',
      colKey: 'North',
      expected: '40%',
    },
    {
      name: 'no column named: the Total column answers, not the first cell',
      book: liveBook({
        shape: 'engine',
        rows: [['x', 'Yes']],
        banners: [
          ['b1', 'Under 35'],
          ['total', 'Total'],
        ],
        values: { 'x:b1': 70, 'x:total': 50 },
      }),
      rowKey: 'Yes',
      colKey: null,
      expected: '50%',
    },
  ];

  it.each(cases)('finds a cell by label: $name', ({ book, rowKey, colKey, expected }) => {
    expect(cellValueText(book, { rowKey, colKey })).toBe(expected);
  });

  it('carries labels, never ids, on every cell record', () => {
    const book = liveBook({
      shape: 'engine',
      rows: [['r1', 'Daily']],
      banners: [['b1', 'Under 35']],
      values: { 'r1:b1': 1 },
    });
    const record = bookCellRecords(book)[0]!;
    expect(record._rowLabel).toBe('Daily');
    expect(record._colLabel).toBe('Under 35');
  });

  it.each([3, 25, 80])('fingerprint sees a change in the last cell of %i rows', n => {
    const rows: Array<[string, string]> = Array.from({ length: n }, (_, i) => [
      `r${i}`,
      `Answer ${i}`,
    ]);
    const banners: Array<[string, string]> = [
      ['total', 'Total'],
      ['g', 'Group'],
    ];
    const values: Record<string, number> = {};
    for (const [id] of rows) for (const [bid] of banners) values[`${id}:${bid}`] = 10;
    const before = liveBook({ shape: 'engine', rows, banners, values });
    const after = liveBook({
      shape: 'engine',
      rows,
      banners,
      values: { ...values, [`r${n - 1}:g`]: 11 },
    });
    expect(sourceFingerprint(before)).not.toBe(sourceFingerprint(after));
    expect(sourceFingerprint(before)).toBe(
      sourceFingerprint(liveBook({ shape: 'engine', rows, banners, values }))
    );
  });

  function docWithTable(specId: string, runId: string | null = null) {
    const base = normalizeReportDocument({
      pages: [{ id: 'p1', title: 'Page one', objects: [] }],
    });
    const withTable = insertTable(base, 'p1', { tableSpecId: specId, runId });
    const table = withTable.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    return { doc: withTable, table };
  }

  it.each([
    { row: 'Daily', col: 'Total', before: 31, after: 36 },
    { row: 'Weekly', col: null, before: 12, after: 18.5 },
    { row: 'Daily', col: 'Under 35', before: 44, after: 40 },
  ])('a bound value follows new numbers: $row / $col', ({ row, col, before, after }) => {
    const { doc, table } = docWithTable('spec-a');
    const rows: Array<[string, string]> = [
      ['r1', 'Daily'],
      ['r2', 'Weekly'],
    ];
    const banners: Array<[string, string]> = [
      ['total', 'Total'],
      ['b1', 'Under 35'],
    ];
    const rowId = row === 'Daily' ? 'r1' : 'r2';
    const bannerId = col === 'Under 35' ? 'b1' : 'total';
    const make = (value: number) =>
      liveBook({
        shape: 'engine',
        rows,
        banners,
        values: {
          'r1:total': 5,
          'r1:b1': 5,
          'r2:total': 5,
          'r2:b1': 5,
          [`${rowId}:${bannerId}`]: value,
        },
      });
    const withCell = insertDynamicText(doc, 'p1', {
      rowKey: row,
      colKey: col,
      sourceObjectId: table.id,
      tableSpecId: 'spec-a',
      source: make(before),
    });
    const shown = withCell.pages[0]!.objects.find(obj => obj.binding)!.text;
    const refreshed = refreshLiveText(withCell, { 'spec-a': make(after) });
    const obj = refreshed.pages[0]!.objects.find(item => item.binding)!;
    expect(obj.text).not.toBe(shown);
    expect(obj.text).toBe(cellValueText(make(after), { rowKey: row, colKey: col }));
    expect(obj.binding?.stale).toBe(false);
  });

  it('says why a value is flagged, and does not call a loading table removed', () => {
    const { doc, table } = docWithTable('spec-a');
    const book = liveBook({
      shape: 'presented',
      rows: [['a', 'Yes']],
      banners: [['total', 'Total']],
      values: { 'a:total': 40 },
    });
    const withCell = insertDynamicText(doc, 'p1', {
      rowKey: 'Yes',
      colKey: 'Total',
      sourceObjectId: table.id,
      tableSpecId: 'spec-a',
      source: book,
    });
    const gone = refreshLiveText(withCell, {});
    expect(staleLiveText(gone).map(item => item.message)).toEqual([
      'The table this comes from is no longer in the report.',
    ]);
    expect(gone.pages[0]!.objects.find(obj => obj.binding)!.text).toBe('40%');
    const waiting = refreshLiveText(withCell, {}, { sourcesComplete: false });
    expect(staleLiveText(waiting)).toEqual([]);
    expect(waiting.pages[0]!.objects.find(obj => obj.binding)!.text).toBe('Loading');
    const failed = refreshLiveText(withCell, {}, { sourcesComplete: false, loadState: 'failed' });
    expect(failed.pages[0]!.objects.find(obj => obj.binding)!.text).toBe("Couldn't load");
    const otherBook = liveBook({
      shape: 'presented',
      rows: [['z', 'Maybe']],
      banners: [['total', 'Total']],
      values: { 'z:total': 5 },
    });
    const rowGone = refreshLiveText(withCell, { 'spec-a': otherBook });
    const flagged = rowGone.pages[0]!.objects.find(obj => obj.binding)!.binding;
    expect(flagged?.reason).toBe('value_missing');
    expect(liveValueReasonText(flagged)).toBe('That row or column is no longer in the table.');
  });

  it.each(['Daily', 'Weekly', 'Never'])(
    'a value read from a pin with no saved table is not called removed: %s',
    label => {
      const { doc, table } = docWithTable('', 'run-7');
      const book = liveBook({
        shape: 'presented',
        rows: [['a', label]],
        banners: [['total', 'Total']],
        values: { 'a:total': 9 },
      });
      const withCell = insertDynamicText(doc, 'p1', {
        rowKey: label,
        colKey: 'Total',
        runId: 'run-7',
        sourceObjectId: table.id,
        source: book,
      });
      expect(staleLiveText(refreshLiveText(withCell, {}))).toEqual([]);
    }
  );

  it('flags commentary whose table changed and leaves the author’s words alone', () => {
    const { doc, table } = docWithTable('spec-a');
    const before = liveBook({
      shape: 'presented',
      rows: [
        ['r1', 'Brand A'],
        ['r2', 'Brand B'],
      ],
      banners: [['total', 'Total']],
      values: { 'r1:total': 60, 'r2:total': 40 },
    });
    const after = liveBook({
      shape: 'presented',
      rows: [
        ['r1', 'Brand A'],
        ['r2', 'Brand B'],
      ],
      banners: [['total', 'Total']],
      values: { 'r1:total': 30, 'r2:total': 70 },
    });
    const withText = insertTextBox(doc, 'p1', { text: 'Brand A leads at 60%.' });
    const textObj = withText.pages[0]!.objects.find(obj => obj.kind === 'text')!;
    const bound = setObjectBinding(
      withText,
      'p1',
      textObj.id,
      {
        kind: 'commentary',
        sourceObjectId: table.id,
        tableSpecId: 'spec-a',
        fingerprint: sourceFingerprint(before),
      },
      {}
    );
    // Setting a commentary binding must not overwrite the words.
    expect(bound.pages[0]!.objects.find(obj => obj.id === textObj.id)!.text).toBe(
      'Brand A leads at 60%.'
    );
    expect(staleLiveText(refreshLiveText(bound, { 'spec-a': before }))).toEqual([]);
    const changed = refreshLiveText(bound, { 'spec-a': after });
    expect(staleLiveText(changed)).toEqual([
      expect.objectContaining({ objectId: textObj.id, kind: 'commentary' }),
    ]);
    expect(changed.pages[0]!.objects.find(obj => obj.id === textObj.id)!.text).toBe(
      'Brand A leads at 60%.'
    );
    expect(changed.pages[0]!.objects.find(obj => obj.id === textObj.id)!.binding?.reason).toBe(
      'numbers_changed'
    );
  });

  it('lists the saved tables live text reads, and tells a changed refresh from an unchanged one', () => {
    const { doc, table } = docWithTable('spec-z');
    const withCell = insertDynamicText(doc, 'p1', { rowKey: 'Yes', sourceObjectId: table.id });
    const withPageNo = insertPageNumber(withCell, 'p1');
    expect(liveTextSpecIds(withPageNo)).toEqual(['spec-z']);
    expect(
      Object.keys(sourcesFromBooks([{ spec: { id: 'spec-z' }, run_id: 'run-9' }, null]))
    ).toEqual(['spec-z', 'run-9']);
    const before = liveTextSignature(withPageNo);
    const waiting = refreshLiveText(withPageNo, {}, { sourcesComplete: false });
    expect(waiting.pages[0]!.objects.find(obj => obj.binding?.kind === 'cell')!.text).toBe(
      'Loading'
    );
  });

  it('keeps the page footer switches through a save', () => {
    const doc = normalizeReportDocument({
      page_footer: { base_line: true, page_numbers: true, page_number_template: '{n} / {total}' },
      pages: [{ id: 'p1', title: 'One', objects: [] }],
    });
    expect(doc.pageFooter).toEqual({
      baseLine: true,
      pageNumbers: true,
      pageNumberTemplate: '{n} / {total}',
    });
    expect(reportDocumentForApi(doc).page_footer).toEqual({
      base_line: true,
      page_numbers: true,
      page_number_template: '{n} / {total}',
    });
    expect(normalizePageFooter(undefined)).toEqual({
      baseLine: false,
      pageNumbers: false,
      pageNumberTemplate: '{n}',
    });
  });
});

describe('pageStatesBase (TEN-154)', () => {
  const text = (value: string, extra: Record<string, unknown> = {}) =>
    ({ kind: 'text', hidden: false, runs: [], binding: null, text: value, ...extra }) as never;
  it.each([
    { label: 'plain base line', objects: [text('Base: all adults (800)')], expected: true },
    { label: 'n = line', objects: [text('n = 412 (weighted 400)')], expected: true },
    { label: 'unweighted line', objects: [text('Unweighted, n = 90')], expected: true },
    {
      label: 'live base',
      objects: [text('', { binding: { kind: 'sample_size' } })],
      expected: true,
    },
    { label: 'commentary only', objects: [text('Younger buyers pay more')], expected: false },
    { label: 'hidden base', objects: [text('Base: 10', { hidden: true })], expected: false },
    { label: 'no objects', objects: [], expected: false },
  ])('$label', ({ objects, expected }) => {
    expect(pageStatesBase({ objects })).toBe(expected);
  });

  it('shows the stamped table footnote even when the page already states the base', () => {
    const book = {
      base_label: 'Base: all adults (800)',
      weight: { weight_aware: true },
      base_footer: 'Base: all adults (800) · Weighted',
    };
    expect(tablePreviewFootnote(book)).toContain('Weighted');
    expect(tablePreviewFootnote(book, { withoutBase: true })).toBe(
      'Base: all adults (800) · Weighted'
    );
  });
});

describe('commentary linked to its table, and report-wide footer switches (TEN-149)', () => {
  const book = (values: Record<string, number>) =>
    liveBook({
      shape: 'presented',
      rows: [
        ['r1', 'Brand A'],
        ['r2', 'Brand B'],
      ],
      banners: [['total', 'Total']],
      values,
    });

  function pageWith(tableCount: number, specPrefix = 'spec') {
    let doc = normalizeReportDocument({ pages: [{ id: 'p1', title: 'Page', objects: [] }] });
    for (let index = 0; index < tableCount; index += 1) {
      doc = insertTable(doc, 'p1', { tableSpecId: `${specPrefix}-${index}` });
    }
    return doc;
  }

  it.each([
    { tables: 1, wording: 'Brand A leads.' },
    { tables: 2, wording: 'Two tables on this page.' },
    { tables: 3, wording: '' },
  ])(
    'linked commentary is flagged only once its table changes ($tables tables)',
    ({ tables, wording }) => {
      const base = pageWith(tables);
      const table = base.pages[0]!.objects.filter(obj => obj.kind === 'table').at(-1)!;
      const withText = insertTextBox(base, 'p1', { text: wording || 'Commentary' });
      const textId = withText.pages[0]!.objects.find(obj => obj.kind === 'text')!.id;
      const linked = bindCommentary(withText, 'p1', textId, { sourceObjectId: table.id });
      const binding = linked.pages[0]!.objects.find(obj => obj.id === textId)!.binding!;
      expect(binding.kind).toBe('commentary');
      expect(binding.tableSpecId).toBe(table.tableSpecId);
      expect(binding.auto).toBe(false);

      const sources = (values: Record<string, number>) => ({ [table.tableSpecId!]: book(values) });
      // First load remembers the numbers; the same numbers never flag.
      const first = refreshLiveText(linked, sources({ 'r1:total': 60, 'r2:total': 40 }));
      expect(commentaryToRewrite(first)).toEqual([]);
      const same = refreshLiveText(first, sources({ 'r1:total': 60, 'r2:total': 40 }));
      expect(commentaryToRewrite(same)).toEqual([]);
      // Any cell moving flags it, and the author's words are left alone.
      const moved = refreshLiveText(same, sources({ 'r1:total': 60, 'r2:total': 41 }));
      expect(commentaryToRewrite(moved)).toEqual([{ page_id: 'p1', object_id: textId }]);
      expect(moved.pages[0]!.objects.find(obj => obj.id === textId)!.text).toBe(
        wording || 'Commentary'
      );
    }
  );

  it('only auto commentary is picked for an automatic rewrite, and a gone table is not a rewrite', () => {
    const base = pageWith(1);
    const table = base.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    let doc = insertTextBox(base, 'p1', { text: 'One' });
    doc = insertTextBox(doc, 'p1', { text: 'Two' });
    const [one, two] = doc.pages[0]!.objects.filter(obj => obj.kind === 'text');
    doc = bindCommentary(doc, 'p1', one!.id, { sourceObjectId: table.id, auto: true });
    doc = bindCommentary(doc, 'p1', two!.id, { sourceObjectId: table.id, auto: false });
    const spec = table.tableSpecId!;
    doc = refreshLiveText(doc, { [spec]: book({ 'r1:total': 10, 'r2:total': 90 }) });
    const changed = refreshLiveText(doc, { [spec]: book({ 'r1:total': 20, 'r2:total': 80 }) });
    expect(commentaryToRewrite(changed, { autoOnly: true })).toEqual([
      { page_id: 'p1', object_id: one!.id },
    ]);
    expect(
      commentaryToRewrite(changed)
        .map(item => item.object_id)
        .sort()
    ).toEqual([one!.id, two!.id].sort());
    const gone = refreshLiveText(doc, {});
    expect(commentaryToRewrite(gone)).toEqual([]);
    expect(staleLiveText(gone)).toHaveLength(2);
  });

  it('unlinking or linking to a table that is not on the page leaves plain text', () => {
    const base = pageWith(1);
    const table = base.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    const withText = insertTextBox(base, 'p1', { text: 'Words' });
    const textId = withText.pages[0]!.objects.find(obj => obj.kind === 'text')!.id;
    const linked = bindCommentary(withText, 'p1', textId, { sourceObjectId: table.id });
    const unlinked = bindCommentary(linked, 'p1', textId, { sourceObjectId: null });
    expect(unlinked.pages[0]!.objects.find(obj => obj.id === textId)!.binding).toBeNull();
    const elsewhere = bindCommentary(withText, 'p1', textId, { sourceObjectId: 'nope' });
    expect(elsewhere.pages[0]!.objects.find(obj => obj.id === textId)!.binding).toBeNull();
    expect(unlinked.pages[0]!.objects.find(obj => obj.id === textId)!.text).toBe('Words');
  });

  it.each([1, 2, 4])(
    'the base line goes under each of %i tables once, and only where there is a table',
    count => {
      let doc = pageWith(count);
      doc = { ...doc, pages: [...doc.pages, { ...doc.pages[0]!, id: 'p2', objects: [] }] };
      const on = setPageFooter(doc, { baseLine: true });
      const lines = (d: typeof on, pageId: string) =>
        d.pages
          .find(page => page.id === pageId)!
          .objects.filter(obj => obj.binding?.kind === 'sample_size' && obj.binding.auto);
      expect(lines(on, 'p1')).toHaveLength(count);
      expect(lines(on, 'p2')).toHaveLength(0);
      // Running it again adds nothing.
      expect(lines(ensureAutoBaseLines(on), 'p1')).toHaveLength(count);
      expect(on.pageFooter.baseLine).toBe(true);
    }
  );

  it('turning the base line off removes only the automatic ones', () => {
    const base = pageWith(2);
    const table = base.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    const own = insertSampleSizeDescription(base, 'p1', {
      sourceObjectId: table.id,
      tableSpecId: table.tableSpecId,
    });
    const on = setPageFooter(own, { baseLine: true });
    const sizeLines = (d: typeof on) =>
      d.pages[0]!.objects.filter(obj => obj.binding?.kind === 'sample_size');
    // The author's own line covers its table; only the other table gets an automatic one.
    expect(sizeLines(on)).toHaveLength(2);
    const off = setPageFooter(on, { baseLine: false });
    expect(sizeLines(off)).toHaveLength(1);
    expect(sizeLines(off)[0]!.binding!.auto).toBe(false);
  });

  it('page numbers are a report-wide switch that survives the API round trip', () => {
    const on = setPageFooter(pageWith(1), { pageNumbers: true, baseLine: true });
    const api = reportDocumentForApi(on) as { page_footer: Record<string, unknown> };
    expect(api.page_footer).toMatchObject({ page_numbers: true, base_line: true });
    const back = normalizeReportDocument(api);
    expect(back.pageFooter.pageNumbers).toBe(true);
    expect(setPageFooter(back, { pageNumbers: false }).pageFooter.baseLine).toBe(true);
  });

  it.each([
    {
      raw: [{ page_id: 'p1', message: "The table's numbers changed since this was written." }],
      expected: ['1 text box was', 'page 1', 'numbers changed'],
    },
    {
      raw: [
        { page_id: 'p2', message: 'That row or column is no longer in the table.' },
        { page_id: 'p2', message: 'That row or column is no longer in the table.' },
        { page_id: 'p1', message: "The table's numbers changed since this was written." },
      ],
      expected: ['3 text boxes were', 'page 2, page 1', 'no longer in the table'],
    },
    { raw: [{ page_id: 'gone', message: '' }], expected: ['no longer in the report'] },
  ])('the export warning names the pages left behind: $expected', ({ raw, expected }) => {
    const doc = normalizeReportDocument({
      pages: [
        { id: 'p1', title: 'A', objects: [] },
        { id: 'p2', title: 'B', objects: [] },
      ],
    });
    const line = staleLiveTextWarning(raw, doc);
    for (const part of expected) expect(line).toContain(part);
  });

  it('says nothing when the export left nothing behind', () => {
    const doc = pageWith(1);
    expect(staleLiveTextWarning([], doc)).toBe('');
    expect(staleLiveTextWarning(undefined, doc)).toBe('');
  });
});

describe('links on part of a text box', () => {
  const plain = (text: string) => runsForText(text, [], DEFAULT_TEXT_STYLE);
  const shown = (runs: ReturnType<typeof plain>) => runs.map(run => [run.text, run.href]);

  it.each([
    { text: 'See the full report here', start: 4, end: 8, linked: 'the ' },
    { text: 'Alpha', start: 0, end: 5, linked: 'Alpha' },
    { text: 'one two three', start: 8, end: 13, linked: 'three' },
    { text: 'x', start: 0, end: 1, linked: 'x' },
  ])('links only "$linked" and keeps the rest unlinked', ({ text, start, end, linked }) => {
    const runs = setRunsHref(plain(text), start, end, 'https://example.com/a');
    expect(textFromRuns(runs)).toBe(text);
    expect(runs.filter(run => run.href).map(run => run.text)).toEqual([linked]);
    expect(
      runs
        .filter(run => !run.href)
        .map(run => run.text)
        .join('')
    ).toBe(text.slice(0, start) + text.slice(end));
  });

  it('is a no-op for an empty or out-of-range selection', () => {
    const runs = plain('some words');
    expect(setRunsHref(runs, 3, 3, 'https://example.com')).toBe(runs);
    expect(setRunsHref(runs, 40, 50, 'https://example.com')).toBe(runs);
  });

  it('takes a link off just the selected words and leaves other links alone', () => {
    let runs = setRunsHref(plain('first second third'), 0, 5, 'https://a.example');
    runs = setRunsHref(runs, 13, 18, 'page:p2');
    runs = setRunsHref(runs, 0, 5, null);
    expect(shown(runs)).toEqual([
      ['first second ', null],
      ['third', 'page:p2'],
    ]);
  });

  it('reads the link of a range only when every word in it shares one', () => {
    const runs = setRunsHref(plain('aa bb cc'), 3, 5, 'https://a.example');
    expect(hrefOfRange(runs, 3, 5)).toBe('https://a.example');
    expect(hrefOfRange(runs, 0, 8)).toBe('');
    expect(hrefOfRange(runs, 0, 2)).toBe('');
  });

  it.each([
    { before: 'Read the guide today', after: 'Read the guide now', link: [9, 14], kept: 'guide' },
    {
      before: 'Read the guide today',
      after: 'Please read the guide today',
      link: [9, 14],
      kept: 'guide',
    },
    { before: 'Read the guide', after: 'Read the guides', link: [9, 14], kept: 'guide' },
  ])('keeps the link on its words when other words change', ({ before, after, link, kept }) => {
    const linked = setRunsHref(plain(before), link[0], link[1], 'https://a.example');
    const edited = replaceRunsText(linked, after);
    expect(textFromRuns(edited)).toBe(after);
    expect(edited.some(run => run.href && run.text === kept)).toBe(true);
    expect(edited.filter(run => run.href).length).toBe(1);
  });

  it('does not extend a link over words typed into it, and clears runs when emptied', () => {
    const linked = setRunsHref(plain('click here'), 0, 10, 'https://a.example');
    const edited = replaceRunsText(linked, 'click here now');
    expect(
      edited
        .filter(run => run.href)
        .map(run => run.text)
        .join('')
    ).toBe('click here');
    expect(replaceRunsText(linked, '')).toEqual([]);
  });
});

describe('live numbers inside a sentence (TEN-149)', () => {
  const awarenessBook = {
    base_label: 'Base: all respondents (1,204)',
    base_footer: 'Base: all respondents (1,204)',
    weight: { weight_aware: true, weighted_n: 1204 },
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'young', label: '18–34' },
    ],
    rows: [
      {
        id: 'aware',
        label: 'Prompted awareness',
        cells: [
          { banner_id: 'total', percent: 62 },
          { banner_id: 'young', percent: 71 },
        ],
      },
    ],
  };

  function proseDoc(text: string) {
    let doc = normalizeReportDocument({
      pages: [{ id: 'p1', title: 'Awareness by age', objects: [] }],
    });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-a' });
    const table = doc.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    doc = insertTextBox(doc, 'p1', {
      text,
      frame: { x: 0.1, y: 0.1, w: 0.7, h: 0.12 },
    });
    const box = doc.pages[0]!.objects.find(obj => obj.kind === 'text')!;
    return { doc, table, box };
  }

  it.each([
    {
      name: 'replaces a placeholder with a cell value',
      text: 'Prompted awareness reached __ this wave.',
      start: 27,
      end: 29,
      kind: 'cell' as const,
      expected: 'Prompted awareness reached 62% this wave.',
      live: '62%',
    },
    {
      name: 'inserts a cell value at the caret',
      text: 'Share is now .',
      start: 13,
      end: 13,
      kind: 'cell' as const,
      expected: 'Share is now 62%.',
      live: '62%',
    },
    {
      name: 'puts the base description mid-sentence',
      text: 'Note — SAMPLE.',
      start: 7,
      end: 13,
      kind: 'sample_size' as const,
      expected: 'Note — Base: all respondents (1,204).',
      live: 'Base: all respondents (1,204)',
    },
  ])('$name', ({ text, start, end, kind, expected, live }) => {
    const { doc, table, box } = proseDoc(text);
    const next = insertLiveValueAtRange(
      doc,
      'p1',
      box.id,
      kind === 'cell'
        ? {
            kind: 'cell',
            rowKey: 'Prompted awareness',
            colKey: 'Total',
            sourceObjectId: table.id,
            tableSpecId: 'spec-a',
          }
        : {
            kind: 'sample_size',
            sourceObjectId: table.id,
            tableSpecId: 'spec-a',
          },
      { start, end },
      { source: awarenessBook }
    );
    const obj = next.pages[0]!.objects.find(item => item.id === box.id)!;
    expect(obj.binding).toBeNull();
    expect(textFromRuns(obj.runs)).toBe(expected);
    expect(obj.text).toBe(expected);
    const bound = obj.runs.filter(run => run.binding);
    expect(bound).toHaveLength(1);
    expect(bound[0]!.text).toBe(live);
    expect(bound[0]!.binding?.kind).toBe(kind);
  });

  it('keeps neighbouring words when the live run is rebound', () => {
    const { doc, table, box } = proseDoc('Reached XX among under-35s.');
    const withLive = insertLiveValueAtRange(
      doc,
      'p1',
      box.id,
      {
        kind: 'cell',
        rowKey: 'Prompted awareness',
        colKey: 'Total',
        sourceObjectId: table.id,
        tableSpecId: 'spec-a',
      },
      { start: 8, end: 10 },
      { source: awarenessBook }
    );
    const rebound = setObjectLiveBinding(
      withLive,
      'p1',
      box.id,
      {
        kind: 'cell',
        rowKey: 'Prompted awareness',
        colKey: '18–34',
        sourceObjectId: table.id,
        tableSpecId: 'spec-a',
      },
      { source: awarenessBook }
    );
    const obj = rebound.pages[0]!.objects.find(item => item.id === box.id)!;
    expect(textFromRuns(obj.runs)).toBe('Reached 71% among under-35s.');
    expect(
      obj.runs
        .filter(run => !run.binding)
        .map(run => run.text)
        .join('')
    ).toBe('Reached  among under-35s.');
  });

  it('refreshes only the live run when its table numbers change', () => {
    const { doc, table, box } = proseDoc('Share is 62% this wave.');
    const withLive = insertLiveValueAtRange(
      doc,
      'p1',
      box.id,
      {
        kind: 'cell',
        rowKey: 'Prompted awareness',
        colKey: 'Total',
        sourceObjectId: table.id,
        tableSpecId: 'spec-a',
      },
      { start: 9, end: 12 },
      { source: awarenessBook }
    );
    const updatedBook = {
      ...awarenessBook,
      rows: [
        {
          id: 'aware',
          label: 'Prompted awareness',
          cells: [
            { banner_id: 'total', percent: 64 },
            { banner_id: 'young', percent: 71 },
          ],
        },
      ],
    };
    const refreshed = refreshLiveText(withLive, { 'spec-a': updatedBook });
    const obj = refreshed.pages[0]!.objects.find(item => item.id === box.id)!;
    expect(textFromRuns(obj.runs)).toBe('Share is 64% this wave.');
    expect(obj.runs.some(run => run.binding?.kind === 'cell')).toBe(true);
  });
});

describe('TEN-154: headline edit and linked table fill the layout slot', () => {
  it.each([
    {
      layout: 'title_only' as const,
      headline: 'Two thirds of readers are men',
    },
    {
      layout: 'title_and_content' as const,
      headline: 'Awareness leads in the North',
    },
    {
      layout: 'title_page' as const,
      headline: 'Q3 brand tracker',
    },
  ])('title-slot edit updates the page name ($layout)', ({ layout, headline }) => {
    const doc = addPage(normalizeReportDocument({ pages: [] }), {
      title: 'Page 1',
      layoutId: layout,
    });
    const page = doc.pages[0]!;
    const titleBox = page.objects.find(obj => obj.slotId === 'title');
    expect(titleBox).toBeTruthy();
    const next = setObjectText(doc, page.id, titleBox!.id, { text: headline });
    expect(next.pages[0]?.title).toBe(headline);
    expect(next.pages[0]?.objects.find(obj => obj.slotId === 'title')?.text).toBe(headline);
  });

  it.each([
    { layout: 'title_only' as const, spec: 'spec-gender' },
    { layout: 'title_and_content' as const, spec: 'spec-age' },
    { layout: 'two_content' as const, spec: 'spec-market' },
  ])('linking a saved table fills the empty $layout content slot', ({ layout, spec }) => {
    const doc = addPage(normalizeReportDocument({ pages: [] }), {
      title: 'Page 1',
      layoutId: layout,
    });
    const pageId = doc.pages[0]!.id;
    const before = doc.pages[0]!.objects.filter(
      obj => obj.kind === 'table' || obj.kind === 'chart'
    ).length;
    expect(before).toBeGreaterThan(0);
    const next = insertTable(doc, pageId, { tableSpecId: spec });
    const content = next.pages[0]!.objects.filter(
      obj => obj.kind === 'table' || obj.kind === 'chart'
    );
    // Still one content object per filled slot — never an empty "Link a saved table" sibling.
    // Chart layouts keep kind "chart" so type/palette export; table layouts stay tables.
    expect(
      content.some(
        obj => (obj.kind === 'table' || obj.kind === 'chart') && obj.tableSpecId === spec
      )
    ).toBe(true);
    expect(
      content.every(obj => obj.tableSpecId || obj.runId || obj.pinId || obj.kind === 'chart')
    ).toBe(true);
    const emptyTables = content.filter(
      obj => obj.kind === 'table' && !obj.tableSpecId && !obj.runId && !obj.pinId
    );
    expect(emptyTables).toHaveLength(0);
  });

  it.each([
    { type: 'column', palette: ['#112233', '#445566'] },
    { type: 'sorted_bar', palette: ['#0072B2', '#E69F00', '#009E73'] },
    { type: 'stacked_bar', palette: ['#1E6B58', '#C45C26'] },
  ])('stores chart type $type and palette for PPTX export', ({ type, palette }) => {
    const doc = addPage(normalizeReportDocument({ pages: [] }), {
      title: 'Chart page',
      layoutId: 'title_and_content',
    });
    const pageId = doc.pages[0]!.id;
    const linked = insertTable(doc, pageId, { tableSpecId: `spec-${type}` });
    const chart = linked.pages[0]!.objects.find(obj => obj.kind === 'chart');
    expect(chart).toBeTruthy();
    const typed = setChartType(linked, pageId, chart!.id, type);
    const coloured = setChartPalette(typed, pageId, chart!.id, palette);
    const saved = coloured.pages[0]!.objects.find(obj => obj.id === chart!.id)!;
    expect(saved.kind).toBe('chart');
    expect(saved.chartType).toBe(type);
    expect(saved.chartPalette).toEqual(palette.map(c => c.toUpperCase()));
    const apiObj = (
      reportDocumentForApi(coloured).pages as Array<{
        objects: Array<Record<string, unknown>>;
      }>
    )[0]!.objects.find(obj => obj.id === chart!.id)!;
    expect(apiObj.chart_type).toBe(type);
    expect(apiObj.chart_palette).toEqual(palette.map(c => c.toUpperCase()));
    const style = objectAsStyleTemplate(saved);
    expect(style.chartType).toBe(type);
    expect(style.chartPalette).toEqual(palette.map(c => c.toUpperCase()));
  });
});

describe('TEN-149 inspector typing and cross-page sources', () => {
  it.each([
    ['US reach is XX today.', 'US reach is XX today.'],
    ['United States (B)', 'United States (B)'],
    ['one  two   three', 'one  two   three'],
    ['Top two box is among readers', 'Top two box is among readers'],
  ])('setObjectText keeps spaces in %j', (typed, expected) => {
    let doc = normalizeReportDocument({ pages: [{ id: 'p1', title: 'Notes', objects: [] }] });
    doc = insertTextBox(doc, 'p1', { text: '' });
    const box = doc.pages[0]!.objects.find(obj => obj.kind === 'text')!;
    // Simulate mid-phrase keystrokes: each commit must keep the trailing space.
    const steps = [];
    let built = '';
    for (const ch of typed) {
      built += ch;
      steps.push(built);
    }
    for (const step of steps) {
      doc = setObjectText(doc, 'p1', box.id, { text: step });
      // The editor commits through normalizeReportDocument on every keystroke.
      doc = normalizeReportDocument(doc);
      expect(doc.pages[0]!.objects.find(obj => obj.id === box.id)!.text).toBe(step);
    }
    expect(doc.pages[0]!.objects.find(obj => obj.id === box.id)!.text).toBe(expected);
  });

  it.each([
    {
      kind: 'cell' as const,
      row: 'Prompted awareness',
      col: 'Total',
      tip: 'Source cell: T1 · Prompted awareness · Total',
      pageTitle: 'Awareness by age',
    },
    {
      kind: 'cell' as const,
      row: 'Bought last 3 months',
      col: '18–34',
      tip: 'Source cell: T1 · Bought last 3 months · 18–34',
      pageTitle: 'Awareness by age',
    },
    {
      kind: 'cell' as const,
      row: 'Financial Times',
      col: 'Total',
      tip: 'Source cell: T1 · Financial Times · Total',
      pageTitle: 'Reach',
    },
    {
      kind: 'sample_size' as const,
      row: '',
      col: '',
      tip: 'Sample size (base)',
      pageTitle: 'Awareness by age',
    },
  ])('liveValueSourceTooltip names the source for $tip', ({ kind, row, col, tip, pageTitle }) => {
    const doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: pageTitle,
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'table-a',
              kind: 'table',
              table_spec_id: 'spec-a',
              frame: { x: 0.1, y: 0.2, w: 0.8, h: 0.5 },
            },
          ],
        },
      ],
    });
    const binding = normalizeTextBinding(
      kind === 'cell'
        ? {
            kind,
            row_key: row,
            col_key: col,
            table_spec_id: 'spec-a',
            source_object_id: 'table-a',
          }
        : { kind, table_spec_id: 'spec-a', source_object_id: 'table-a' }
    );
    expect(
      liveValueSourceTooltip(binding, {
        document: doc,
        pageObjects: doc.pages[0]!.objects,
        pageTitle,
      })
    ).toBe(tip);
  });

  it.each([
    {
      tip: 'Source cell: T6 · Financial Times · Total',
      pageTitle: 'Reach overview',
      row: 'Financial Times',
      col: 'Total',
      number: 6,
      specId: 'spec-ft-country',
    },
    {
      tip: 'Source cell: T8 · Brand Alpha · Male',
      pageTitle: 'Board briefing',
      row: 'Brand Alpha',
      col: 'Male',
      number: 8,
      specId: 'spec-brand-battery',
    },
    {
      tip: 'Source cell: T3 · Selected · Total',
      pageTitle: 'Yes/No reach',
      row: 'Selected',
      col: 'Total',
      number: 3,
      specId: 'spec-yes-no',
    },
  ])(
    'liveValueSourceTooltip uses saved T number and row, never the page title: $tip',
    ({ tip, pageTitle, row, col, number, specId }) => {
      const doc = normalizeReportDocument({
        pages: [
          {
            id: 'p1',
            title: pageTitle,
            layout_id: 'title_and_content',
            objects: [
              {
                id: 'table-a',
                kind: 'table',
                table_spec_id: specId,
                frame: { x: 0.1, y: 0.2, w: 0.8, h: 0.5 },
              },
            ],
          },
        ],
      });
      // Empty row_key reproduces the QA fail that spliced the page title into the tip.
      const binding = normalizeTextBinding({
        kind: 'cell',
        col_key: col,
        table_spec_id: specId,
        source_object_id: 'table-a',
      });
      const source = {
        spec_id: specId,
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'male', label: 'Male' },
        ],
        rows: [
          {
            id: 'r1',
            label: row,
            cells: [
              { banner_id: 'total', percent: 14.2 },
              { banner_id: 'male', percent: 11.0 },
            ],
          },
          {
            id: 'r2',
            label: 'Other',
            cells: [
              { banner_id: 'total', percent: 9.1 },
              { banner_id: 'male', percent: 8.0 },
            ],
          },
        ],
      };
      const got = liveValueSourceTooltip(binding, {
        document: doc,
        pageObjects: doc.pages[0]!.objects,
        pageTitle,
        source,
        savedTables: [{ specId, number, label: row }],
      });
      expect(got).toBe(tip);
      expect(got).not.toContain(pageTitle);
      expect(got).not.toMatch(/\bT1\b/);
    }
  );

  it.each([
    {
      name: 'open row resolves from the book',
      rows: [
        { id: 'r1', label: 'Financial Times', cells: [{ banner_id: 'total', percent: 14.2 }] },
        { id: 'r2', label: 'The Times', cells: [{ banner_id: 'total', percent: 9.1 }] },
      ],
      want: 'Source cell: Financial Times · Total',
    },
    {
      name: 'open row on a yes/no stub',
      rows: [
        { id: 'r1', label: 'Selected', cells: [{ banner_id: 'total', percent: 42 }] },
        { id: 'r2', label: 'Not selected', cells: [{ banner_id: 'total', percent: 58 }] },
      ],
      want: 'Source cell: Selected · Total',
    },
    {
      name: 'open row on a brand battery',
      rows: [
        { id: 'r1', label: 'Brand Alpha', cells: [{ banner_id: 'total', percent: 21.5 }] },
        { id: 'r2', label: 'Brand Beta', cells: [{ banner_id: 'total', percent: 18.0 }] },
      ],
      want: 'Source cell: Brand Alpha · Total',
    },
  ])('liveValueSourceTooltip never invents Category ($name)', ({ rows, want }) => {
    const binding = normalizeTextBinding({
      kind: 'cell',
      col_key: 'Total',
      table_spec_id: 'spec-open',
    });
    const source = {
      spec_id: 'spec-open',
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows,
    };
    expect(liveValueSourceTooltip(binding, { source })).toBe(want);
    expect(liveValueSourceTooltip(binding, { source })).not.toMatch(/Category/i);
  });

  it.each([
    {
      name: 'binding run id',
      objects: [
        {
          id: 'text-a',
          kind: 'text',
          text: '14%',
          binding: { kind: 'cell', run_id: 'run-pin-a', row_key: 'A', col_key: 'Total' },
          frame: { x: 0.1, y: 0.1, w: 0.4, h: 0.1 },
        },
      ],
      want: ['run-pin-a'],
    },
    {
      name: 'linked table run id',
      objects: [
        {
          id: 'table-pin',
          kind: 'table',
          run_id: 'run-pin-b',
          frame: { x: 0.1, y: 0.3, w: 0.8, h: 0.4 },
        },
        {
          id: 'text-b',
          kind: 'text',
          text: '22%',
          binding: {
            kind: 'cell',
            source_object_id: 'table-pin',
            row_key: 'B',
            col_key: 'Total',
          },
          frame: { x: 0.1, y: 0.1, w: 0.4, h: 0.1 },
        },
      ],
      want: ['run-pin-b'],
    },
    {
      name: 'spec-bound live text is not a run',
      objects: [
        {
          id: 'text-c',
          kind: 'text',
          text: '30%',
          binding: { kind: 'cell', table_spec_id: 'spec-x', row_key: 'C', col_key: 'Total' },
          frame: { x: 0.1, y: 0.1, w: 0.4, h: 0.1 },
        },
      ],
      want: [] as string[],
    },
  ])('liveTextRunIds collects pinned runs ($name)', ({ objects, want }) => {
    const doc = normalizeReportDocument({
      pages: [{ id: 'p1', title: 'Finding', layout_id: 'title_and_content', objects }],
    });
    expect(liveTextRunIds(doc)).toEqual(want);
  });

  it.each([
    {
      name: 'share moves under a filter',
      before: 14.2,
      after: 18.5,
      row: 'Brand One',
    },
    {
      name: 'second brand under a filter',
      before: 9.1,
      after: 12.0,
      row: 'Brand Two',
    },
    {
      name: 'weighted-looking share',
      before: 42.0,
      after: 55.5,
      row: 'Selected',
    },
  ])('refreshLiveText updates a pinned-run live value ($name)', ({ before, after, row }) => {
    let doc = normalizeReportDocument({
      pages: [{ id: 'p1', title: 'Finding', layout_id: 'title_and_content', objects: [] }],
    });
    doc = insertDynamicText(doc, 'p1', {
      rowKey: row,
      colKey: 'Total',
      runId: 'run-pin-1',
      source: {
        run_id: 'run-pin-1',
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [{ id: 'r1', label: row, cells: [{ banner_id: 'total', percent: before }] }],
      },
    });
    const everyone = refreshLiveText(
      doc,
      sourcesFromBooks([
        {
          run_id: 'run-pin-1',
          banner_columns: [{ id: 'total', label: 'Total' }],
          rows: [{ id: 'r1', label: row, cells: [{ banner_id: 'total', percent: before }] }],
        },
      ]),
      { sourcesComplete: true }
    );
    const kept = refreshLiveText(
      everyone,
      sourcesFromBooks([
        {
          run_id: 'run-pin-1',
          banner_columns: [{ id: 'total', label: 'Total' }],
          rows: [{ id: 'r1', label: row, cells: [{ banner_id: 'total', percent: after }] }],
        },
      ]),
      { sourcesComplete: true }
    );
    const live = kept.pages[0]!.objects.find(obj => obj.binding?.kind === 'cell');
    expect(String(live?.text || '')).toContain(String(after).split('.')[0]);
  });

  it.each([
    {
      name: 'percent chip between words',
      runs: [
        { text: 'Top', binding: null },
        {
          text: '14.2%',
          binding: {
            kind: 'cell' as const,
            rowKey: 'Brand',
            colKey: 'Total',
            tableSpecId: 'spec-a',
            sourceObjectId: null,
            runId: null,
            pinId: null,
            fingerprint: 'a',
            stale: false,
            reason: null,
            autoRewrite: false,
          },
        },
        { text: 'two box', binding: null },
      ],
      want: 'Top 14.2% two box',
    },
    {
      name: 'integer chip before a word',
      runs: [
        { text: 'Reach', binding: null },
        {
          text: '55%',
          binding: {
            kind: 'cell' as const,
            rowKey: 'Yes',
            colKey: 'Total',
            tableSpecId: 'spec-b',
            sourceObjectId: null,
            runId: null,
            pinId: null,
            fingerprint: 'b',
            stale: false,
            reason: null,
            autoRewrite: false,
          },
        },
        { text: 'today', binding: null },
      ],
      want: 'Reach 55% today',
    },
    {
      name: 'keeps intentional tight symbols',
      runs: [
        { text: '(', binding: null },
        {
          text: '9%',
          binding: {
            kind: 'cell' as const,
            rowKey: 'No',
            colKey: 'Total',
            tableSpecId: 'spec-c',
            sourceObjectId: null,
            runId: null,
            pinId: null,
            fingerprint: 'c',
            stale: false,
            reason: null,
            autoRewrite: false,
          },
        },
        { text: ')', binding: null },
      ],
      want: '(9%)',
    },
  ])('ensureLiveRunWordGaps heals mid-sentence chips ($name)', ({ runs, want }) => {
    const healed = ensureLiveRunWordGaps(
      runs.map(run => ({
        text: run.text,
        bold: false,
        italic: false,
        underline: false,
        strikethrough: false,
        href: null,
        binding: run.binding,
      }))
    );
    expect(textFromRuns(healed)).toBe(want);
  });

  it.each([
    ['United States (B)', 'United States (B)'],
    ['18–34 ', '18–34 '],
    ['Total', 'Total'],
  ])('live cell keys keep spaces while typing %j', (typed, expected) => {
    const binding = normalizeTextBinding({
      kind: 'cell',
      row_key: 'Prompted awareness',
      col_key: typed,
      table_spec_id: 'spec-a',
    });
    expect(binding?.colKey).toBe(expected);
  });

  it('lists tables from every page for the From picker', () => {
    let doc = normalizeReportDocument({
      pages: [
        { id: 'p1', title: 'Board briefing', objects: [] },
        { id: 'p2', title: 'Awareness by age', objects: [] },
      ],
    });
    doc = insertTable(doc, 'p2', { tableSpecId: 'spec-aware' });
    const listed = listReportTables(doc);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.pageTitle).toBe('Awareness by age');
    expect(reportTableOptionLabel(listed[0]!)).toBe('T1 · Awareness by age');
    expect(liveValueFromLabel(null, [], { document: doc })).toBe('');
    const linked = normalizeTextBinding({
      kind: 'cell',
      row_key: 'Aware',
      col_key: 'Total',
      source_object_id: listed[0]!.table.id,
      table_spec_id: 'spec-aware',
    });
    expect(liveValueFromLabel(linked, [], { document: doc })).toBe('T1 · Awareness by age');
  });

  it.each([
    {
      pages: [
        { id: 'p1', title: 'Reach is 90.6%', tables: 1 },
        { id: 'p2', title: 'Monthly spend', tables: 1 },
      ],
      labels: ['T1 · Reach is 90.6%', 'T2 · Monthly spend'],
    },
    {
      pages: [
        { id: 'p1', title: 'Awareness', tables: 2 },
        { id: 'p2', title: 'Satisfaction', tables: 1 },
      ],
      labels: ['T1 · Awareness', 'T2 · Awareness', 'T3 · Satisfaction'],
    },
    {
      pages: [
        { id: 'p1', title: 'Heard of brand', tables: 1 },
        { id: 'p2', title: 'Region', tables: 1 },
        { id: 'p3', title: 'Age band', tables: 1 },
      ],
      labels: ['T1 · Heard of brand', 'T2 · Region', 'T3 · Age band'],
    },
  ])('From / Written from numbers tables across the report: $labels', ({ pages, labels }) => {
    let doc = normalizeReportDocument({
      pages: pages.map(page => ({ id: page.id, title: page.title, objects: [] })),
    });
    for (const page of pages) {
      for (let i = 0; i < page.tables; i += 1) {
        doc = insertTable(doc, page.id, { tableSpecId: `spec-${page.id}-${i}` });
      }
    }
    const listed = listReportTables(doc);
    expect(listed.map(entry => reportTableOptionLabel(entry))).toEqual(labels);
    // No two options share the same T{n} prefix.
    const prefixes = labels.map(label => label.match(/^T\d+/)?.[0]);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it.each([
    {
      name: 'commentary page with no local table',
      commentaryPage: 'Board briefing',
      tablePage: 'Awareness',
    },
    {
      name: 'implications page reading a later table',
      commentaryPage: 'Implications',
      tablePage: 'Reach by market',
    },
    {
      name: 'summary reading an earlier crosstab',
      commentaryPage: 'Summary',
      tablePage: 'Brand funnel',
    },
  ])('bindCommentary links across pages: $name', ({ commentaryPage, tablePage }) => {
    let doc = normalizeReportDocument({
      pages: [
        { id: 'p-note', title: commentaryPage, objects: [] },
        { id: 'p-table', title: tablePage, objects: [] },
      ],
    });
    doc = insertTextBox(doc, 'p-note', { text: 'Share is steady.' });
    doc = insertTable(doc, 'p-table', { tableSpecId: 'spec-x' });
    const note = doc.pages[0]!.objects.find(obj => obj.kind === 'text')!;
    const table = doc.pages[1]!.objects.find(obj => obj.kind === 'table')!;
    const linked = bindCommentary(doc, 'p-note', note.id, {
      sourceObjectId: table.id,
      auto: false,
    });
    const binding = linked.pages[0]!.objects.find(obj => obj.id === note.id)!.binding;
    expect(binding?.kind).toBe('commentary');
    expect(binding?.sourceObjectId).toBe(table.id);
    expect(binding?.tableSpecId).toBe('spec-x');
    expect(liveTextSpecIds(linked)).toEqual(['spec-x']);
  });

  it.each([
    { specId: 'spec-heard', title: 'Chart + commentary' },
    { specId: 'spec-sat', title: 'Findings' },
    { specId: 'spec-spend', title: 'Board note' },
  ])('bindCommentary links a saved table with no placed object: $specId', ({ specId, title }) => {
    let doc = normalizeReportDocument({
      pages: [{ id: 'p-note', title, objects: [] }],
    });
    doc = insertTextBox(doc, 'p-note', { text: 'Share is steady.' });
    const note = doc.pages[0]!.objects.find(obj => obj.kind === 'text')!;
    const linked = bindCommentary(doc, 'p-note', note.id, {
      sourceObjectId: null,
      tableSpecId: specId,
      auto: false,
    });
    const binding = linked.pages[0]!.objects.find(obj => obj.id === note.id)!.binding;
    expect(binding?.kind).toBe('commentary');
    expect(binding?.sourceObjectId).toBeNull();
    expect(binding?.tableSpecId).toBe(specId);
    expect(liveTextSpecIds(linked)).toEqual([specId]);
    const cleared = bindCommentary(linked, 'p-note', note.id, {
      sourceObjectId: null,
      tableSpecId: null,
    });
    expect(cleared.pages[0]!.objects.find(obj => obj.id === note.id)!.binding).toBeNull();
  });

  it.each([
    {
      objects: [{ frame: { x: 0.1, y: 0.08, w: 0.7, h: 0.12 } }],
      expectYAbove: 0.2,
    },
    {
      objects: [
        { frame: { x: 0.1, y: 0.06, w: 0.7, h: 0.1 } },
        { frame: { x: 0.1, y: 0.2, w: 0.5, h: 0.1 } },
      ],
      expectYAbove: 0.28,
    },
    {
      objects: [],
      expectYAbove: 0.15,
    },
  ])('nextFreeTextFrame sits below existing top objects %#', ({ objects, expectYAbove }) => {
    const page = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Slide',
          objects: objects.map((item, index) => ({
            id: `t${index}`,
            kind: 'text',
            text: index === 0 ? 'Headline' : 'Body',
            frame: item.frame,
            z_index: index + 1,
          })),
        },
      ],
    }).pages[0]!;
    const frame = nextFreeTextFrame(page);
    expect(frame.y).toBeGreaterThanOrEqual(expectYAbove);
    for (const obj of page.objects) {
      const overlap =
        obj.frame.x < frame.x + frame.w - 0.01 &&
        frame.x < obj.frame.x + obj.frame.w - 0.01 &&
        obj.frame.y < frame.y + frame.h - 0.01 &&
        frame.y < obj.frame.y + obj.frame.h - 0.01;
      expect(overlap).toBe(false);
    }
  });

  it('nextFreeTextFrame on a fitted finding slide stays off the headline', () => {
    const headline = 'Satisfaction holds, but younger drinkers are less loyal than last wave';
    const page = fitDocumentTextFrames(
      normalizeReportDocument({
        pages: [
          {
            id: 'p2',
            title: headline,
            layout_id: 'title_and_content',
            objects: [
              {
                id: 'finding-headline',
                kind: 'text',
                slot_id: 'title',
                text: headline,
                frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
                text_style: { font_size_pt: 28, bold: true },
                z_index: 1,
              },
              {
                id: 'finding-table',
                kind: 'table',
                slot_id: 'content',
                table_spec_id: 'spec-live',
                frame: { x: 0.06, y: 0.22, w: 0.88, h: 0.58 },
                z_index: 2,
              },
              {
                id: 'finding-base',
                kind: 'text',
                text: 'Base: all respondents (n=1,204)',
                frame: { x: 0.06, y: 0.88, w: 0.88, h: 0.08 },
                z_index: 3,
              },
            ],
          },
        ],
      })
    ).pages[0]!;
    const title = page.objects.find(obj => obj.id === 'finding-headline')!;
    const frame = nextFreeTextFrame(page);
    const overlap =
      title.frame.x < frame.x + frame.w - 0.01 &&
      frame.x < title.frame.x + title.frame.w - 0.01 &&
      title.frame.y < frame.y + frame.h - 0.01 &&
      frame.y < title.frame.y + title.frame.h - 0.01;
    expect(overlap).toBe(false);
  });
});

describe('TEN-149 C3 canonical live binding (one tableSpecId)', () => {
  const savedTables = [
    { specId: 'spec-income', number: 1, label: 'Income by gender' },
    { specId: 'spec-gender', number: 3, label: 'Gender' },
    { specId: 'spec-ft', number: 6, label: 'Financial Times' },
  ];

  function mismatchedDoc() {
    let doc = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Reach overview',
          objects: [],
        },
      ],
    });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-income' });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-gender' });
    doc = insertTable(doc, 'p1', { tableSpecId: 'spec-ft' });
    const tables = listReportTables(doc);
    const income = tables[0]!.table;
    const gender = tables[1]!.table;
    const ft = tables[2]!.table;
    // Stale placement ids disagree with the saved table id (QA 14 Dec).
    const binding = normalizeTextBinding({
      kind: 'cell',
      row_key: 'Financial Times',
      col_key: 'Total',
      source_object_id: gender.id,
      run_id: income.runId || 'run-income',
      table_spec_id: 'spec-ft',
    })!;
    return { doc, income, gender, ft, binding, tables };
  }

  it.each([
    { tip: 'Source cell: T6 · Financial Times · Total' },
    { tip: 'Source cell: T6 · Financial Times · Total' },
    { tip: 'Source cell: T6 · Financial Times · Total' },
  ])('hover / From / Binding all name the same saved table: $tip', ({ tip }) => {
    const { doc, binding, tables } = mismatchedDoc();
    const pageObjects = doc.pages[0]!.objects;
    expect(canonicalLiveTableSpecId(binding)).toBe('spec-ft');
    expect(liveValueFromSelectValue(binding, tables)).toBe(tables[2]!.table.id);
    const fromLabel = liveValueFromLabel(binding, pageObjects, {
      document: doc,
      savedTables,
    });
    expect(fromLabel).toMatch(/^T6 ·/);
    expect(fromLabel).toContain('Financial Times');
    expect(fromLabel).not.toMatch(/Income by gender|Gender/);
    expect(liveValueSourceTooltip(binding, { document: doc, pageObjects, savedTables })).toBe(tip);
  });

  it.each([
    {
      name: 'heals sourceObjectId onto the tableSpecId table',
      expectSource: 'ft',
    },
    {
      name: 'drops conflicting placement when the saved table is not placed',
      expectSource: 'none',
    },
    {
      name: 'keeps a matching placement unchanged',
      expectSource: 'already-ft',
    },
  ])('healLiveBindingLinks: $name', ({ expectSource }) => {
    const { doc, binding, ft, tables } = mismatchedDoc();
    if (expectSource === 'none') {
      const onlyIncome = tables
        .filter(entry => entry.table.tableSpecId !== 'spec-ft')
        .map(e => e.table);
      const healed = healLiveBindingLinks(binding, onlyIncome);
      expect(healed.tableSpecId).toBe('spec-ft');
      expect(healed.sourceObjectId).toBeNull();
      return;
    }
    if (expectSource === 'already-ft') {
      const already = { ...binding, sourceObjectId: ft.id, runId: ft.runId, pinId: ft.pinId };
      expect(
        healLiveBindingLinks(
          already,
          tables.map(e => e.table)
        )
      ).toBe(already);
      return;
    }
    const healed = healLiveBindingLinks(
      binding,
      tables.map(e => e.table)
    );
    expect(healed.tableSpecId).toBe('spec-ft');
    expect(healed.sourceObjectId).toBe(ft.id);
    expect(healed.sourceObjectId).not.toBe(binding.sourceObjectId);
  });

  it('keeps a base line on its own table when another table uses the same saved table', () => {
    const tables = [
      { id: 't-a', kind: 'table', tableSpecId: 'spec-shared' },
      { id: 't-b', kind: 'table', tableSpecId: 'spec-shared' },
    ] as ReportObject[];
    const binding = {
      kind: 'sample_size',
      tableSpecId: 'spec-shared',
      sourceObjectId: 't-b',
    } as TextBinding;
    const healed = healLiveBindingLinks(binding, tables);
    expect(healed.sourceObjectId).toBe('t-b');
  });

  it.each([
    { unfiltered: 14.2, filtered: 22.5, row: 'Financial Times' },
    { unfiltered: 31.0, filtered: 18.4, row: 'Financial Times' },
    { unfiltered: 9.5, filtered: 41.0, row: 'Financial Times' },
  ])(
    'refreshLiveText recomputes through tableSpecId under a filter ($unfiltered → $filtered)',
    ({ unfiltered, filtered, row }) => {
      const { doc, binding, gender } = mismatchedDoc();
      const withLive = insertDynamicText(doc, 'p1', {
        rowKey: binding.rowKey,
        colKey: binding.colKey,
        sourceObjectId: gender.id,
        tableSpecId: 'spec-ft',
        frame: { x: 0.1, y: 0.7, w: 0.3, h: 0.08 },
      });
      // Force the stale mismatch the insert may have healed.
      const page = withLive.pages[0]!;
      const liveObj = page.objects.find(obj => obj.binding?.kind === 'cell')!;
      const staleDoc = {
        ...withLive,
        pages: [
          {
            ...page,
            objects: page.objects.map(obj =>
              obj.id === liveObj.id
                ? {
                    ...obj,
                    binding: {
                      ...obj.binding!,
                      sourceObjectId: gender.id,
                      tableSpecId: 'spec-ft',
                      rowKey: row,
                      colKey: 'Total',
                    },
                    text: `${unfiltered}%`,
                  }
                : obj
            ),
          },
        ],
      };
      const genderBook = liveBook({
        shape: 'presented',
        rows: [['g1', 'Male']],
        banners: [['total', 'Total']],
        values: { 'g1:total': 50 },
      });
      const ftFiltered = liveBook({
        shape: 'presented',
        rows: [['ft', row]],
        banners: [['total', 'Total']],
        values: { [`ft:total`]: filtered },
      });
      Object.assign(ftFiltered, { spec_id: 'spec-ft' });
      Object.assign(genderBook, { spec_id: 'spec-gender' });
      const sources = sourcesFromBooks([genderBook, ftFiltered]);
      const refreshed = refreshLiveText(staleDoc, sources, { sourcesComplete: true });
      const next = refreshed.pages[0]!.objects.find(obj => obj.id === liveObj.id)!;
      expect(next.text).toBe(`${filtered}%`.replace(/\.0%$/, '%'));
      expect(next.binding?.tableSpecId).toBe('spec-ft');
      expect(next.binding?.stale).toBe(false);
      // Healed off the Gender placement id onto the FT table object.
      expect(next.binding?.sourceObjectId).not.toBe(gender.id);
    }
  );

  it('keeps an object-level page link on the title and writes it for export', () => {
    const doc = normalizeReportDocument({
      pages: [
        { id: 'p3', title: 'Slide 3', objects: [] },
        {
          id: 'p5',
          title: 'Slide 5',
          objects: [
            {
              id: 'title',
              kind: 'text',
              text: 'See the later slide',
              href: 'page:p3',
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
            },
          ],
        },
      ],
    });
    const title = doc.pages[1]!.objects[0]!;
    expect(title.href).toBe('page:p3');
    expect(title.runs.some(run => run.href === 'page:p3')).toBe(true);
    const api = reportDocumentForApi(doc);
    const exported = (api.pages as Array<{ objects: Array<{ href?: string }> }>)[1]!.objects[0]!;
    expect(exported.href).toBe('page:p3');
  });

  it('flags commentary whose figure is missing from the filtered book', () => {
    const base = normalizeReportDocument({ pages: [{ id: 'p1', title: 'Page', objects: [] }] });
    const withTable = insertTable(base, 'p1', { tableSpecId: 'spec-top' });
    const table = withTable.pages[0]!.objects.find(obj => obj.kind === 'table')!;
    const withText = insertTextBox(withTable, 'p1', { text: 'Top 2 is 56.7%.' });
    const textId = withText.pages[0]!.objects.find(obj => obj.kind === 'text')!.id;
    const linked = bindCommentary(withText, 'p1', textId, { sourceObjectId: table.id });
    const book = {
      spec_id: 'spec-top',
      rows: [
        {
          id: 'top',
          label: 'Top 2',
          kind: 'net',
          cells: [{ banner_id: 'total', percent: 57.9 }],
        },
      ],
      banner_columns: [{ id: 'total', label: 'Total' }],
    };
    const refreshed = refreshLiveText(linked, { 'spec-top': book });
    expect(commentaryToRewrite(refreshed)).toEqual([{ page_id: 'p1', object_id: textId }]);
    expect(refreshed.pages[0]!.objects.find(obj => obj.id === textId)!.text).toBe(
      'Top 2 is 56.7%.'
    );
  });

  it('fills the empty chart slot on a Headline + chart page from a saved table', () => {
    const blank = normalizeReportDocument({
      pages: [{ id: 'p1', title: 'Choice', layout_id: 'blank', objects: [] }],
    });
    const laid = setPageLayout(blank, 'p1', 'title_and_content');
    const slot = laid.pages[0]!.objects.find(obj => obj.slotId === 'content')!;
    expect(slot.kind).toBe('chart');
    const filled = insertTable(laid, 'p1', { tableSpecId: 'spec-saved' });
    const chart = filled.pages[0]!.objects.find(obj => obj.slotId === 'content')!;
    expect(chart.kind).toBe('chart');
    expect(chart.tableSpecId).toBe('spec-saved');
    expect(
      filled.pages[0]!.objects.filter(obj => obj.kind === 'chart' || obj.kind === 'table')
    ).toHaveLength(1);
    const charted = insertChart(laid, 'p1', { tableSpecId: 'spec-saved' });
    const slotted = charted.pages[0]!.objects.find(obj => obj.slotId === 'content')!;
    expect(slotted.tableSpecId).toBe('spec-saved');
    expect(charted.pages[0]!.objects.filter(obj => obj.kind === 'chart')).toHaveLength(1);
  });

  it('puts an uploaded heading font on the title and keeps it for the API', () => {
    const blank = normalizeReportDocument({
      pages: [
        {
          id: 'p1',
          title: 'Choice',
          objects: [
            {
              id: 'title',
              kind: 'text',
              slot_id: 'title',
              text: 'Choice',
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.1 },
            },
          ],
        },
      ],
    });
    const themed = setDocumentTheme(blank, {
      headingFontFamily: 'Brand Face',
      customFonts: [{ family: 'Brand Face', dataUrl: 'data:font/ttf;base64,AAAA' }],
    });
    expect(themed.theme.customFonts).toEqual([
      { family: 'Brand Face', dataUrl: 'data:font/ttf;base64,AAAA' },
    ]);
    expect(themed.pages[0]!.objects[0]!.textStyle.fontFamily).toBe('Brand Face');
    const api = reportDocumentForApi(themed);
    expect((api.theme as { custom_fonts: unknown[] }).custom_fonts).toEqual([
      { family: 'Brand Face', data_url: 'data:font/ttf;base64,AAAA' },
    ]);
  });
});
