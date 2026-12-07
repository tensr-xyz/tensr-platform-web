/** What an uploaded file brought across, as the API words it. */
export type ImportNote = {
  kind: 'data' | 'structure';
  /** Parser source, e.g. triple_s — used to offer Attach the answers. */
  format: string | null;
  headline: string;
  cameAcross: string[];
  notIncluded: string[];
};

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean);
}

/** Read the note off an upload response. Anything malformed is no note. */
export function importNoteFrom(value: unknown): ImportNote | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const headline = typeof raw.headline === 'string' ? raw.headline.trim() : '';
  if (!headline) return null;
  const format = typeof raw.format === 'string' && raw.format.trim() ? raw.format.trim() : null;
  return {
    kind: raw.kind === 'structure' ? 'structure' : 'data',
    format,
    headline,
    cameAcross: textList(raw.came_across),
    notIncluded: textList(raw.not_included),
  };
}
