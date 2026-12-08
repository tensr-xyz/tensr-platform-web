/** Report page size (widescreen 16:9 or standard 4:3). */

export const PAGE_SIZE_OPTIONS = [
  {
    id: '16:9' as const,
    label: 'Widescreen (16:9)',
    widthIn: 13.333,
    heightIn: 7.5,
  },
  {
    id: '4:3' as const,
    label: 'Standard (4:3)',
    widthIn: 10,
    heightIn: 7.5,
  },
] as const;

export type PageAspectId = (typeof PAGE_SIZE_OPTIONS)[number]['id'];

export type PageSize = {
  aspect: PageAspectId;
  pageWidthIn: number;
  pageHeightIn: number;
};

const BY_ID = Object.fromEntries(PAGE_SIZE_OPTIONS.map(option => [option.id, option])) as Record<
  PageAspectId,
  (typeof PAGE_SIZE_OPTIONS)[number]
>;

/** Coerce a stored or typed aspect to a known page size. Unknown → widescreen. */
export function normalizePageSize(raw: unknown): PageSize {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const aspectRaw = String(
    (typeof raw === 'string' ? raw : null) ??
      source.aspect ??
      source.page_aspect ??
      source.pageAspect ??
      ''
  )
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  let id: PageAspectId = '16:9';
  if (aspectRaw === '4:3' || aspectRaw === '4/3' || aspectRaw === 'standard') id = '4:3';
  if (aspectRaw === '16:9' || aspectRaw === '16/9' || aspectRaw === 'widescreen') id = '16:9';
  const option = BY_ID[id];
  return {
    aspect: option.id,
    pageWidthIn: option.widthIn,
    pageHeightIn: option.heightIn,
  };
}

export function pageAspectRatio(aspect: PageAspectId | string | null | undefined): number {
  const size = normalizePageSize(aspect);
  return size.pageWidthIn / size.pageHeightIn;
}

export function pageSizeLabel(aspect: PageAspectId | string | null | undefined): string {
  const size = normalizePageSize(aspect);
  return BY_ID[size.aspect].label;
}
