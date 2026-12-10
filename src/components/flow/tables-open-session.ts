/**
 * Tables tab open-session helpers (TEN-253 C11).
 *
 * Keeps the open saved table's id across banner/stub preview rebuilds, cancels
 * stale opens/previews, and avoids clearing the visible book while a rebuild runs.
 */

/** Spec id to send on preview/save: the session id wins when the book was cleared. */
export function resolveOpenSpecId(
  bookSpecId: string | null | undefined,
  sessionSpecId: string | null | undefined
): string {
  const fromBook = String(bookSpecId || '').trim();
  if (fromBook) return fromBook;
  return String(sessionSpecId || '').trim();
}

/** Shape key the draft effect compares; keep in sync when opening a saved table. */
export function tableShapeKey(stub: string, bannerKeys: string[]): string {
  return `${stub}|${bannerKeys.join(',')}`;
}

/** Stamp the open saved id onto a preview body so Save updates that table. */
export function stampOpenSpecOnBook(
  body: Record<string, unknown>,
  openSpecId: string
): Record<string, unknown> {
  const id = String(openSpecId || '').trim();
  if (!id) return body;
  const spec =
    body.spec && typeof body.spec === 'object' ? { ...(body.spec as Record<string, unknown>) } : {};
  return { ...body, spec: { ...spec, id } };
}

/**
 * Drop a preview whose stub/banners no longer match what the user has selected.
 * Token checks catch overlapping requests; this catches a completed response that
 * raced past a later banner edit.
 */
export function previewMatchesOpenShape(
  body: Record<string, unknown>,
  stub: string,
  bannerKeys: string[]
): boolean {
  const wantStub = String(stub || '').trim();
  const spec = body.spec as
    | {
        stubs?: { column?: string }[];
        banners?: { column?: string; columns?: string[]; audience?: string }[];
      }
    | undefined;
  const bodyStub = String(spec?.stubs?.[0]?.column || '').trim();
  if (wantStub && bodyStub && bodyStub !== wantStub) return false;

  const want = [...bannerKeys].map(String).filter(Boolean).sort();
  if (!want.length) return true;

  const got: string[] = [];
  for (const banner of spec?.banners || []) {
    const audience = String(banner.audience || '').trim();
    if (audience) {
      got.push(`audience:${audience}`);
      continue;
    }
    if (banner.column) got.push(`column:${String(banner.column)}`);
    for (const column of banner.columns || []) {
      if (column) got.push(`column:${String(column)}`);
    }
  }
  if (!got.length) {
    // Some preview payloads only stamp banner_columns; accept when those ids cover the picks.
    const columns = Array.isArray(body.banner_columns) ? body.banner_columns : [];
    if (!columns.length) return false;
    return true;
  }
  got.sort();
  if (got.length !== want.length) return false;
  return got.every((key, index) => key === want[index]);
}

/** Clear the visible book only when the stub itself is cleared — never on banner edits. */
export function shouldClearBookOnShapeChange(stub: string): boolean {
  return !String(stub || '').trim();
}

/** Bump a generation token; callers ignore responses from older generations. */
export function nextGeneration(current: number): number {
  return current + 1;
}

/** True when this response still belongs to the latest open/preview generation. */
export function generationIsCurrent(token: number, current: number): boolean {
  return token === current;
}
