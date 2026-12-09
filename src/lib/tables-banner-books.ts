/**
 * Tables rail · Banner books naming and labels (TEN-273 C7 / Paper 5 · Tables).
 * Prefer a short label from the open table; keep names unique in the list.
 */

export function tableLabelForBannerBook(args: {
  title?: string | null;
  stubLabel?: string | null;
  bannerLabels?: string[] | null;
}): string {
  const title = String(args.title || '').trim();
  if (title) return title.slice(0, 80);
  const stub = String(args.stubLabel || '').trim();
  const banners = (args.bannerLabels || []).map(item => String(item || '').trim()).filter(Boolean);
  if (stub && banners.length) return `${stub} × ${banners.join(', ')}`.slice(0, 80);
  if (stub) return stub.slice(0, 80);
  return 'Banner book';
}

/** Unique display name among books already on the rail. */
export function uniqueBannerBookName(preferred: string, existing: string[]): string {
  const base = String(preferred || '').trim() || 'Banner book';
  const taken = new Set(
    existing
      .map(name =>
        String(name || '')
          .trim()
          .toLowerCase()
      )
      .filter(Boolean)
  );
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; n < 200; n += 1) {
    const candidate = `${base} (${n})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} (${Date.now()})`;
}

/** Rail copy: name plus table count when known. */
export function bannerBookRailLabel(
  name: string | null | undefined,
  nSpecs?: number | null
): string {
  const label = String(name || '').trim() || 'Banner book';
  if (nSpecs == null || !Number.isFinite(nSpecs)) return label;
  const n = Math.max(0, Math.floor(Number(nSpecs)));
  return `${label} · ${n} table${n === 1 ? '' : 's'}`;
}
