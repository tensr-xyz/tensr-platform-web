/**
 * Tables options-key rebuild gate (TEN-163 C7).
 *
 * Changing Base (or weight / digits / …) must re-run the open table. If we advance
 * `lastOptions` while the book is still null (preview in flight), the later book
 * arrival never sees a key mismatch and the caption stays on the old base.
 */

export function tablesOptionsRebuildPlan(opts: {
  optionsKey: string;
  lastOptionsKey: string;
  loadingSaved: boolean;
  hasStub: boolean;
  hasBook: boolean;
}): { rebuild: boolean; advanceLastOptions: boolean } {
  if (opts.optionsKey === opts.lastOptionsKey) {
    return { rebuild: false, advanceLastOptions: false };
  }
  if (opts.loadingSaved) {
    // Opening a saved table copies its options; sync the key without a draft rebuild.
    return { rebuild: false, advanceLastOptions: true };
  }
  if (!opts.hasStub || !opts.hasBook) {
    // Keep lastOptions behind so when the book lands we still rebuild for the new key.
    return { rebuild: false, advanceLastOptions: false };
  }
  return { rebuild: true, advanceLastOptions: true };
}
