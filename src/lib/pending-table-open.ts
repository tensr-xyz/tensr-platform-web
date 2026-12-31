/** A table picked on another file version waits until that file is showing. */

const keyFor = (datasetId: string) => `tensr-open-table:${datasetId}`;

export function rememberTableToOpen(datasetId: string, specId: string): void {
  const id = String(datasetId || '').trim();
  const spec = String(specId || '').trim();
  if (!id || !spec) return;
  try {
    window.sessionStorage.setItem(keyFor(id), spec);
  } catch {
    // Without storage the file still switches; its first table opens.
  }
}

/** Read the waiting table and leave it in place until that table has opened. */
export function pendingTableToOpen(datasetId: string): string {
  const id = String(datasetId || '').trim();
  if (!id) return '';
  try {
    return window.sessionStorage.getItem(keyFor(id)) || '';
  } catch {
    return '';
  }
}

export function forgetTableToOpen(datasetId: string, specId: string): void {
  const id = String(datasetId || '').trim();
  const spec = String(specId || '').trim();
  if (!id || !spec) return;
  try {
    if (window.sessionStorage.getItem(keyFor(id)) === spec) {
      window.sessionStorage.removeItem(keyFor(id));
    }
  } catch {
    // Nothing stored.
  }
}
