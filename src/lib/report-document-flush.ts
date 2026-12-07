/**
 * Pending Slides document saves. Download PPTX and other readers hit the API
 * copy, so a save still sitting in the 400ms debounce must flush first.
 */

type Flusher = () => void | Promise<void>;

const flushers = new Set<Flusher>();

export function registerReportDocumentFlush(flush: Flusher): () => void {
  flushers.add(flush);
  return () => {
    flushers.delete(flush);
  };
}

/** Run every registered flush and wait a tick so the PUTs leave the browser. */
export async function flushPendingReportDocuments(): Promise<void> {
  const pending = [...flushers].map(flush => Promise.resolve(flush()));
  if (!pending.length) return;
  await Promise.all(pending);
  // Let the in-flight PUTs start before a GET that would otherwise race them.
  await new Promise<void>(resolve => setTimeout(resolve, 0));
}
