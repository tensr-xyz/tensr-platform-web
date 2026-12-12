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

function runLooksLikeBannerTable(run: Record<string, unknown>): boolean {
  if (bannerBookFromPublicRun(run)) return false;
  const op = String(run.op || '')
    .trim()
    .toLowerCase();
  if (op.includes('banner') || op === 'crosstab') return true;
  const result =
    run.result && typeof run.result === 'object' && !Array.isArray(run.result)
      ? (run.result as Record<string, unknown>)
      : null;
  if (result && Array.isArray(result.banner_columns) && result.banner_columns.length > 0) {
    return true;
  }
  const report =
    run.report && typeof run.report === 'object' && !Array.isArray(run.report)
      ? (run.report as Record<string, unknown>)
      : null;
  const meta =
    report?.meta && typeof report.meta === 'object' && !Array.isArray(report.meta)
      ? (report.meta as Record<string, unknown>)
      : null;
  const key = String(meta?.analysis_key || '')
    .trim()
    .toLowerCase();
  if (key.includes('banner')) return true;
  const tables = Array.isArray(report?.tables) ? report.tables : [];
  for (const table of tables) {
    if (!table || typeof table !== 'object' || Array.isArray(table)) continue;
    const title = String((table as { title?: unknown }).title || '')
      .trim()
      .toLowerCase();
    if (title === 'stub' || title === 'stubs') return true;
    const columns = (table as { columns?: unknown }).columns;
    if (
      Array.isArray(columns) &&
      columns.length &&
      ['stub', 'stubs'].includes(
        String(columns[0] || '')
          .trim()
          .toLowerCase()
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * TEN-171 C1: when GET left a thin / missing banner book, the All view must call
 * `/view` (same datasets path as a group pick) so cells are clickable.
 */
export function publicRunsNeedViewBootstrap(
  runs: Record<string, Record<string, unknown>> | null | undefined
): boolean {
  if (!runs || typeof runs !== 'object') return false;
  const values = Object.values(runs);
  if (!values.length) return false;
  return values.some(run => run && typeof run === 'object' && runLooksLikeBannerTable(run));
}

export function publicRunNeedsViewBootstrap(
  run: Record<string, unknown> | null | undefined
): boolean {
  if (!run || typeof run !== 'object') return false;
  return runLooksLikeBannerTable(run);
}
