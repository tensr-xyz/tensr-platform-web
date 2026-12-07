/**
 * Pull a banner book out of a public share run so the viewer can drill a number.
 * Public payloads nest result differently by analysis path; walk the common layers.
 */

export type PublicBannerBook = Record<string, unknown> & {
  banner_columns: unknown[];
  rows: unknown[];
};

function isBannerBook(value: unknown): value is PublicBannerBook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (record.superseded === true) return false;
  const columns = record.banner_columns;
  const rows = record.rows;
  return Array.isArray(columns) && columns.length > 0 && Array.isArray(rows) && rows.length > 0;
}

/** Banner book buried under a public run (result / nested result / report tables). */
export function bannerBookFromPublicRun(
  run: Record<string, unknown> | null | undefined
): PublicBannerBook | null {
  if (!run || typeof run !== 'object') return null;
  const result =
    run.result && typeof run.result === 'object' && !Array.isArray(run.result)
      ? (run.result as Record<string, unknown>)
      : null;
  const nested =
    result?.result && typeof result.result === 'object' && !Array.isArray(result.result)
      ? (result.result as Record<string, unknown>)
      : null;
  for (const layer of [run, result, nested]) {
    if (isBannerBook(layer)) return layer;
  }
  return null;
}
