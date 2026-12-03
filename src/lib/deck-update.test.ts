import {
  backupDeckName,
  bytesToBase64,
  deckUpdateGroups,
  deckUpdateHeadline,
  editedNote,
  isPptxFile,
  leftAsIsNote,
  reviewDeckUpdate,
  slideCountLabel,
  slideName,
  type DeckUpdateReview,
} from '@/lib/deck-update';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));
jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: jest.fn(async () => undefined),
}));

beforeEach(() => flowJson.mockReset());

describe('backupDeckName', () => {
  it.each([
    ['Brand tracker.pptx', 'Brand tracker (before update).pptx'],
    ['wave 2 FINAL.PPTX', 'wave 2 FINAL (before update).pptx'],
    ['deck without extension', 'deck without extension (before update).pptx'],
    ['', 'deck (before update).pptx'],
  ])('%s -> %s', (input, expected) => {
    expect(backupDeckName(input)).toBe(expected);
  });
});

describe('isPptxFile', () => {
  it('accepts .pptx in any case and refuses other files', () => {
    expect(isPptxFile({ name: 'a.pptx' })).toBe(true);
    expect(isPptxFile({ name: 'B.PPTX' })).toBe(true);
    expect(isPptxFile({ name: 'a.ppt' })).toBe(false);
    expect(isPptxFile({ name: 'a.xlsx' })).toBe(false);
    expect(isPptxFile(null)).toBe(false);
  });
});

describe('notes never show shapes or keys', () => {
  it('names what the person edited', () => {
    expect(editedNote(['title'])).toBe('You edited the title');
    expect(editedNote(['title', 'lead'])).toBe('You edited the title and the lead sentence');
    expect(editedNote(['footnote', 'table', 'title'])).toBe(
      'You edited the footnote, table cells and the title'
    );
    expect(editedNote([])).toBe('You edited this slide');
  });

  it('says why a slide is left as it is', () => {
    expect(leftAsIsNote({ roles: ['slide'] })).toBe('No longer in the report');
    expect(leftAsIsNote({ roles: ['chart', 'picture'] })).toMatch(/picture/);
    expect(leftAsIsNote({ roles: ['table'] })).toMatch(/removed part of this slide/);
  });

  it('falls back to a slide number, then a plain name, when a slide has no title', () => {
    expect(slideName({ slide_number: 4, title: '  ' })).toBe('Slide 4');
    expect(slideName({ title: '' })).toBe('Untitled slide');
    expect(slideName({ slide_number: 2, title: 'Reach' })).toBe('Reach');
  });
});

describe('deckUpdateGroups', () => {
  it('returns nothing for a refused or missing review', () => {
    expect(deckUpdateGroups(null)).toEqual([]);
    expect(deckUpdateGroups({ ok: false, refuse: 'nope' })).toEqual([]);
  });

  it('drops empty groups and orders slides by their number in the deck', () => {
    const review: DeckUpdateReview = {
      ok: true,
      changes: [
        { action: 'redraw', slide_number: 5, title: 'Fifth' },
        { action: 'redraw', slide_number: 2, title: 'Second' },
      ],
    };
    const groups = deckUpdateGroups(review);
    expect(groups.map(group => group.key)).toEqual(['redrawn']);
    expect(groups[0].rows.map(row => [row.number, row.title])).toEqual([
      [2, 'Second'],
      [5, 'Fifth'],
    ]);
  });

  it('groups a mixed review: redrawn, kept text, left as it is, added', () => {
    const review: DeckUpdateReview = {
      ok: true,
      changes: [
        { action: 'redraw', slide_number: 1, title: 'Intro' },
        { action: 'update_figures_keep_text', slide_number: 3, title: 'Edited one' },
        { action: 'add', title: 'Brand new page', slide_number: 99 },
      ],
      kept_as_edited: [{ slide_number: 3, title: 'Edited one', edited_roles: ['lead'] }],
      left_as_is: [
        { slide_number: 4, title: 'Pictured', roles: ['picture'] },
        { slide_number: 6, title: 'Dropped', roles: ['slide'] },
      ],
    };
    const groups = deckUpdateGroups(review);
    expect(groups.map(group => group.key)).toEqual(['redrawn', 'kept', 'left', 'added']);
    expect(groups[1].rows[0].note).toBe('You edited the lead sentence');
    expect(groups[2].rows.map(row => row.note)).toEqual([
      expect.stringMatching(/picture/),
      'No longer in the report',
    ]);
    // An added slide has no number in the person's deck yet.
    expect(groups[3].rows[0]).toMatchObject({ number: null, title: 'Brand new page' });
  });

  it('never exposes a slide key', () => {
    const review = {
      ok: true,
      changes: [{ action: 'redraw', slide_number: 1, title: 'A', slide_key: 'page:abc123' }],
    } as DeckUpdateReview;
    expect(JSON.stringify(deckUpdateGroups(review))).not.toContain('page:abc123');
  });
});

describe('deckUpdateHeadline and counts', () => {
  it('writes the deck and report sizes, singular and plural', () => {
    expect(deckUpdateHeadline({ counts: { slides_in_deck: 12, slides_in_report: 13 } })).toBe(
      '12 slides in your deck · 13 in the report'
    );
    expect(deckUpdateHeadline({ counts: { slides_in_deck: 1, slides_in_report: 1 } })).toBe(
      '1 slide in your deck · 1 in the report'
    );
    expect(deckUpdateHeadline({})).toBe('');
    expect(slideCountLabel(0)).toBe('0 slides');
  });
});

describe('bytesToBase64', () => {
  it('round trips small and chunk-spanning inputs', () => {
    for (const size of [0, 1, 5, 0x8000 + 3, 70000]) {
      const bytes = new Uint8Array(size).map((_, index) => index % 251);
      const decoded = Uint8Array.from(atob(bytesToBase64(bytes)), char => char.charCodeAt(0));
      expect(decoded.length).toBe(size);
      expect(decoded.every((value, index) => value === bytes[index])).toBe(true);
    }
  });
});

describe('reviewDeckUpdate', () => {
  it('asks for a dry run with the old deck and the rebuilt one, and returns the review', async () => {
    flowJson.mockResolvedValue({ ok: true, review: { ok: true, counts: { redrawn: 2 } } });
    const file = new File([new Uint8Array([80, 75, 3, 4])], 'my deck.pptx');
    const review = await reviewDeckUpdate({
      datasetId: 'ds-1',
      file,
      freshBase64: 'RlJFU0g=',
      deckSpecId: 'spec-9',
    });
    expect(review.counts?.redrawn).toBe(2);
    const [path, init] = flowJson.mock.calls[0];
    expect(path).toBe('/datasets/ds-1/export/deck/update');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      dry_run: true,
      filename: 'my deck.pptx',
      fresh_pptx_base64: 'RlJFU0g=',
      deck_spec_id: 'spec-9',
    });
    expect(atob(body.pptx_base64)).toBe('PK\u0003\u0004');
  });

  it('lets a refusal from the server reach the person', async () => {
    flowJson.mockRejectedValue(new Error('That PowerPoint was exported from a different report.'));
    const file = new File([new Uint8Array([1])], 'x.pptx');
    await expect(
      reviewDeckUpdate({ datasetId: 'ds-2', file, freshBase64: 'AA==' })
    ).rejects.toThrow(/different report/);
  });
});
