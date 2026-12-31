import { isTableSourceChanged } from '@/components/flow/stale-table';
import { waveSwapInProgress } from '@/lib/wave-swap-live';

/** TEN-150 C7: slide table/chart is Outdated when the linked saved table is stale. */
export function slideOutputIsOutdated(args: {
  specId: string;
  staleSpecIds?: ReadonlySet<string> | string[];
  book?: Record<string, unknown> | null;
  error?: unknown;
}): boolean {
  const specId = String(args.specId || '').trim();
  if (!specId) return false;
  if (waveSwapInProgress()) return true;
  const staleIds = args.staleSpecIds;
  if (staleIds) {
    const hit =
      staleIds instanceof Set
        ? staleIds.has(specId)
        : Array.from(staleIds as readonly string[]).includes(specId);
    if (hit) return true;
  }
  if (isTableSourceChanged(args.error)) return true;
  const book = args.book;
  if (book && (book.stale === true || book.source_changed === true)) return true;
  const missing = book?.missing_questions;
  if (Array.isArray(missing) && missing.length > 0) return true;
  return false;
}

/** Spec ids whose saved table still names a question this wave does not have. */
export function specIdsWithMissingQuestions(
  specs:
    | Array<{
        spec_id?: unknown;
        id?: unknown;
        missing_questions?: unknown;
        missingQuestions?: unknown;
      }>
    | null
    | undefined
): string[] {
  const ids: string[] = [];
  for (const spec of specs || []) {
    const missing = spec.missing_questions ?? spec.missingQuestions;
    if (!Array.isArray(missing) || missing.length === 0) continue;
    const id = String(spec.spec_id || spec.id || '').trim();
    if (id) ids.push(id);
  }
  return ids;
}
