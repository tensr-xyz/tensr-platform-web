/**
 * Steps for getting a file out of a survey tool Tensr cannot pull from directly.
 * Decided-out platforms stay off this list so Import does not offer them (TEN-158 C6).
 * Customer wording only: no ids or codes. Menu names differ by plan, so every guide says so.
 */
export type ExportGuide = {
  id: string;
  label: string;
  /** Short line shown under the tile name, e.g. the best format to ask for. */
  best: string;
  steps: string[];
};

/** Empty until a platform is approved for export-guide steps. */
export const EXPORT_GUIDES: ExportGuide[] = [];

const BY_ID = new Map(EXPORT_GUIDES.map(guide => [guide.id, guide]));

export function exportGuideFor(id: string): ExportGuide | null {
  return BY_ID.get(id) || null;
}

/** One closing line every guide shares. */
export const EXPORT_GUIDE_FOOTER =
  'Menu names can differ by plan. Want this one pulled in automatically? Request a connector.';
