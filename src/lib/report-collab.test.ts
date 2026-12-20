import { applyLocalText, applyRemoteText, openTextShare } from './report-collab';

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
});
