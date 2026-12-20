import { applyLocalText, applyRemoteText, openTextShare, reportOpsBetween } from './report-collab';

describe('report collab text', () => {
  it('keeps both edits when two people type in the same box', () => {
    const seed = openTextShare('', 'Hello');
    const stored = btoa(
      String.fromCharCode(...Array.from(require('yjs').encodeStateAsUpdate(seed.doc) as Uint8Array))
    );
    const ada = openTextShare(stored, 'Hello');
    const bea = openTextShare(stored, 'Hello');
    const adaUpdate = applyLocalText(ada, 'Hello from Ada');
    const beaUpdate = applyLocalText(bea, 'Hello from Bea');
    expect(adaUpdate).toBeTruthy();
    expect(beaUpdate).toBeTruthy();
    const adaSeen = applyRemoteText(ada, beaUpdate);
    const beaSeen = applyRemoteText(bea, adaUpdate);
    expect(adaSeen).toContain('from Ada');
    expect(adaSeen).toContain('from Bea');
    expect(beaSeen).toContain('from Ada');
    expect(beaSeen).toContain('from Bea');
    seed.doc.destroy();
    ada.doc.destroy();
    bea.doc.destroy();
  });

  it('sends a style change and a new page, not only a table move', () => {
    const before = {
      pages: [
        {
          id: 'p3',
          objects: [
            {
              id: 'table',
              kind: 'table',
              frame: { x: 0.1, y: 0.4, w: 0.6, h: 0.3 },
              tableStyle: { preset: 'plain' },
            },
          ],
        },
      ],
    };
    const after = {
      pages: [
        {
          id: 'p3',
          objects: [
            {
              id: 'table',
              kind: 'table',
              frame: { x: 0.3, y: 0.5, w: 0.6, h: 0.3 },
              tableStyle: { preset: 'banded' },
            },
          ],
        },
        { id: 'p4', objects: [] },
      ],
    };
    const ops = reportOpsBetween(before, after);
    expect(ops).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'upsert_object', pageId: 'p3' }),
        expect.objectContaining({ kind: 'set_frame', objectId: 'table' }),
        expect.objectContaining({ kind: 'upsert_page', pageId: 'p4' }),
      ])
    );
  });
});
