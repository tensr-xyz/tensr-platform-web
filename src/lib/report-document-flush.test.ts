import {
  flushPendingReportDocuments,
  registerReportDocumentFlush,
} from '@/lib/report-document-flush';

describe('flushPendingReportDocuments (TEN-154)', () => {
  it.each([
    { label: 'one pending save', count: 1 },
    { label: 'two editors mounted', count: 2 },
    { label: 'three flushes registered', count: 3 },
  ])('runs every registered flusher: $label', async ({ count }) => {
    const seen: number[] = [];
    const unregisters = Array.from({ length: count }, (_, index) =>
      registerReportDocumentFlush(() => {
        seen.push(index);
      })
    );
    await flushPendingReportDocuments();
    expect(seen).toEqual(Array.from({ length: count }, (_, index) => index));
    unregisters.forEach(unregister => unregister());
    seen.length = 0;
    await flushPendingReportDocuments();
    expect(seen).toEqual([]);
  });
});
