import { framesStackExactly, nextFreeFrame } from './report-free-frame';
import type { ReportPage } from './report-document';

function pageWith(frames: Array<{ x: number; y: number; w: number; h: number }>): ReportPage {
  return {
    id: 'p1',
    title: 'Page',
    layoutId: 'blank',
    section: null,
    hideFromExport: false,
    hideFromPublish: false,
    objects: frames.map((frame, index) => ({
      id: `obj-${index}`,
      kind: 'table' as const,
      frame,
      zIndex: index + 1,
      hidden: false,
      slotId: null,
      text: '',
      textStyle: {
        fontFamily: 'Inter',
        fontSizePt: 18,
        color: '#1B1C1A',
        bold: false,
        italic: false,
        underline: false,
        strikethrough: false,
        align: 'left' as const,
        verticalAlign: 'top' as const,
        lineSpacing: 1.15,
        listStyle: 'none' as const,
        listIndent: 0,
      },
      runs: [],
      binding: null,
      shapeType: null,
      imageUrl: null,
      runId: null,
      pinId: null,
      tableSpecId: null,
      tableStyle: { preset: 'default' },
      tableRules: [],
      tableEdits: {
        renames: {},
        hiddenRowIds: [],
        hiddenColumnIds: [],
        rowOrder: [],
        merges: [],
      },
      keepLive: true,
    })),
  };
}

describe('nextFreeFrame (TEN-144 C11)', () => {
  const size = { w: 0.84, h: 0.52 };

  it.each([
    {
      name: 'empty page uses preferred origin',
      frames: [] as Array<{ x: number; y: number; w: number; h: number }>,
      preferred: { x: 0.08, y: 0.28 },
      expectY: 0.28,
    },
    {
      name: 'one table at default Add spot pushes the next down',
      frames: [{ x: 0.08, y: 0.28, w: 0.84, h: 0.52 }],
      preferred: { x: 0.08, y: 0.28 },
      expectYAbove: 0.28,
    },
    {
      name: 'two stacked Adds never land on the same origin',
      frames: [
        { x: 0.08, y: 0.28, w: 0.84, h: 0.52 },
        { x: 0.08, y: 0.33, w: 0.84, h: 0.52 },
      ],
      preferred: { x: 0.08, y: 0.28 },
      expectYAbove: 0.33,
    },
  ])('$name', ({ frames, preferred, expectY, expectYAbove }) => {
    const page = pageWith(frames);
    const frame = nextFreeFrame(page, size, preferred);
    if (expectY !== undefined) expect(frame.y).toBeCloseTo(expectY, 3);
    if (expectYAbove !== undefined) expect(frame.y).toBeGreaterThan(expectYAbove);
    for (const existing of frames) {
      expect(framesStackExactly(frame, existing)).toBe(false);
    }
  });

  it.each([
    { w: 0.3, h: 0.2, preferred: { x: 0.35, y: 0.35 }, label: 'rectangle' },
    { w: 0.4, h: 0.2, preferred: { x: 0.2, y: 0.2 }, label: 'text box' },
    { w: 0.5, h: 0.4, preferred: { x: 0.25, y: 0.25 }, label: 'image' },
  ])('offsets a $label when the preferred spot is taken', ({ w, h, preferred }) => {
    const page = pageWith([
      { ...preferred, w, h } as { x: number; y: number; w: number; h: number },
    ]);
    const frame = nextFreeFrame(page, { w, h }, preferred);
    expect(framesStackExactly(frame, { ...preferred, w, h })).toBe(false);
    expect(frame.w).toBeCloseTo(w, 3);
    expect(frame.h).toBeCloseTo(h, 3);
  });

  it('three sequential Adds of the same size never stack exactly', () => {
    let page = pageWith([]);
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (let i = 0; i < 3; i++) {
      const frame = nextFreeFrame(page, size, { x: 0.08, y: 0.28 });
      for (const earlier of placed) {
        expect(framesStackExactly(frame, earlier)).toBe(false);
      }
      placed.push(frame);
      page = pageWith(placed);
    }
    expect(placed).toHaveLength(3);
  });

  it.each([
    { w: 0.84, h: 0.52, label: 'wide table' },
    { w: 0.9, h: 0.6, label: 'near-full slide' },
    { w: 0.72, h: 0.52, label: 'chart-sized' },
  ])('cascades a $label when clear space cannot fit', ({ w, h }) => {
    const first = { x: 0.08, y: 0.22, w, h };
    const page = pageWith([first]);
    const frame = nextFreeFrame(page, { w, h }, { x: 0.08, y: 0.22 });
    expect(framesStackExactly(frame, first)).toBe(false);
    // Offset from the last object — partial overlap is fine; exact stack is not.
    expect(frame.x !== first.x || frame.y !== first.y).toBe(true);
  });

  it('places three text boxes on a chart and table page without covering them', () => {
    const page = pageWith([
      { x: 0.08, y: 0.18, w: 0.84, h: 0.36 },
      { x: 0.08, y: 0.58, w: 0.84, h: 0.28 },
    ]);
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (let index = 0; index < 3; index += 1) {
      const frame = nextFreeFrame(page, { w: 0.55, h: 0.16 }, { x: 0.12, y: 0.22 });
      for (const other of [...page.objects.map(obj => obj.frame), ...placed]) {
        const pad = 0.01;
        const overlap =
          frame.x < other.x + other.w - pad &&
          frame.x + frame.w > other.x + pad &&
          frame.y < other.y + other.h - pad &&
          frame.y + frame.h > other.y + pad;
        expect(overlap).toBe(false);
      }
      placed.push(frame);
      page.objects.push({
        ...page.objects[0]!,
        id: `text-${index}`,
        kind: 'text',
        frame,
      });
    }
  });
});
