/** Data pyramid (population pyramid) series from a banner book. */

export type PyramidBand = {
  label: string;
  left: number;
  right: number;
};

export type PyramidSeries = {
  leftLabel: string;
  rightLabel: string;
  bands: PyramidBand[];
};

function bannerLabel(col: Record<string, unknown>): string {
  return String(col.label || col.name || col.id || '')
    .trim()
    .replace(/\s*\([A-Za-z]+\)\s*$/, '')
    .trim();
}

/**
 * Two opposing series for a data pyramid: the first two non-Total banner
 * columns (e.g. Male / Female) × value rows (e.g. age bands). Labels come from
 * the book — never from column codes.
 */
export function pyramidSeriesFromBannerBook(
  book: Record<string, unknown> | null | undefined
): PyramidSeries | null {
  if (!book || typeof book !== 'object') return null;
  const banners = (Array.isArray(book.banner_columns) ? book.banner_columns : []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  const dataCols = banners.filter(col => {
    const id = String(col.id || '')
      .trim()
      .toLowerCase();
    const label = bannerLabel(col).toLowerCase();
    return id !== 'total' && label !== 'total' && label !== 'all';
  });
  if (dataCols.length < 2) return null;
  const leftCol = dataCols[0]!;
  const rightCol = dataCols[1]!;
  const leftId = String(leftCol.id || '');
  const rightId = String(rightCol.id || '');
  const rows = (Array.isArray(book.rows) ? book.rows : []).filter(
    row => row && typeof row === 'object'
  ) as Array<{
    label?: string;
    kind?: string;
    cells?: Array<{ banner_id?: string; percent?: number | null }>;
  }>;
  const bands: PyramidBand[] = [];
  for (const row of rows) {
    const kind = String(row.kind || 'value');
    if (['header', 'base', 'mean', 'net', 'sd'].includes(kind)) continue;
    const label = String(row.label || '').trim();
    if (!label) continue;
    // Sample-size / Base lines sometimes arrive as value rows — never plot them.
    if (/^(weighted\s+)?base\b|^n\b|^unweighted\b|^effective\s+base\b|^deff\b/i.test(label)) {
      continue;
    }
    const cells = Array.isArray(row.cells) ? row.cells : [];
    const leftCell = cells.find(item => String(item.banner_id || '') === leftId);
    const rightCell = cells.find(item => String(item.banner_id || '') === rightId);
    const left = Number(leftCell?.percent);
    const right = Number(rightCell?.percent);
    if (!Number.isFinite(left) && !Number.isFinite(right)) continue;
    bands.push({
      label,
      left: Number.isFinite(left) ? left : 0,
      right: Number.isFinite(right) ? right : 0,
    });
  }
  if (!bands.length) return null;
  return {
    leftLabel: bannerLabel(leftCol) || 'Left',
    rightLabel: bannerLabel(rightCol) || 'Right',
    bands: bands.slice(0, 16),
  };
}
