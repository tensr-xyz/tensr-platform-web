/** Resolve a sheet header, label, or name to the stored dataset column name. */

export type NamedColumn = {
  name?: string | null;
  label?: string | null;
  source_text_column?: string | null;
};

const THEME_LABEL_SUFFIX_RE =
  /(?:\s+themes(?:\s*\((?:all mentioned|main theme)\))?|\s+first theme)\s*$/i;

type ThemeRole = 'main' | 'multi' | 'stem';

function themeQuestionStem(label: string): string {
  return String(label || '')
    .replace(THEME_LABEL_SUFFIX_RE, '')
    .trim();
}

function themeRoleFromRef(ref: string): ThemeRole | null {
  const text = String(ref || '').trim();
  if (!text) return null;
  if (/\bthemes\s*\(\s*main theme\s*\)\s*$/i.test(text) || /\bfirst theme\s*$/i.test(text)) {
    return 'main';
  }
  if (/\bthemes\s*\(\s*all mentioned\s*\)\s*$/i.test(text)) return 'multi';
  if (/\bthemes\s*$/i.test(text)) return 'stem';
  return null;
}

function isMainThemeName(name: string): boolean {
  return /(_first_theme|_themes_main)$/i.test(String(name || '').trim());
}

function isAllMentionedName(name: string): boolean {
  const trimmed = String(name || '').trim();
  if (isMainThemeName(trimmed)) return false;
  return /(_themes|_codes)$/i.test(trimmed);
}

function columnThemeRole(column: NamedColumn): ThemeRole {
  const name = String(column.name || '').trim();
  const label = String(column.label || '').trim();
  if (isMainThemeName(name)) return 'main';
  if (/\bthemes\s*\(\s*main theme\s*\)\s*$/i.test(label) || /\bfirst theme\s*$/i.test(label)) {
    return 'main';
  }
  if (isAllMentionedName(name)) return 'multi';
  if (/\bthemes\s*\(\s*all mentioned\s*\)\s*$/i.test(label)) return 'multi';
  if (THEME_LABEL_SUFFIX_RE.test(label) || isAllMentionedName(name) || isMainThemeName(name)) {
    return 'stem';
  }
  return 'stem';
}

function looksLikeCodedThemeColumn(column: NamedColumn): boolean {
  const name = String(column.name || '').trim();
  const label = String(column.label || '').trim();
  if (!name) return false;
  if (isMainThemeName(name) || isAllMentionedName(name)) return true;
  return THEME_LABEL_SUFFIX_RE.test(label);
}

/**
 * Map a themes set stem or role-qualified label onto a real member column.
 * Parent set titles like "Q22 themes" are not parquet columns — main / all-mentioned are.
 */
function resolveCodedThemeColumn(ref: string, columns: NamedColumn[]): string | null {
  const role = themeRoleFromRef(ref);
  if (!role) return null;
  const stem = themeQuestionStem(ref).toLowerCase();
  if (!stem) return null;

  const members = columns.filter(looksLikeCodedThemeColumn).filter(column => {
    const label = String(column.label || '').trim();
    const labelStem = themeQuestionStem(label).toLowerCase();
    const labelLower = label.toLowerCase();
    return labelStem === stem || labelLower === stem || labelLower.startsWith(`${stem} `);
  });

  if (!members.length) return null;

  const pick = (wanted: ThemeRole) =>
    members.find(column => columnThemeRole(column) === wanted) ||
    members.find(column => {
      const name = String(column.name || '').trim();
      return wanted === 'main' ? isMainThemeName(name) : isAllMentionedName(name);
    });

  if (role === 'main') {
    const main = pick('main');
    if (main?.name) return String(main.name).trim();
  }
  if (role === 'multi') {
    const multi = pick('multi');
    if (multi?.name) return String(multi.name).trim();
  }
  // Bare set stem: prefer all-mentioned (code frame), then main, then any member.
  const multi = pick('multi');
  if (multi?.name) return String(multi.name).trim();
  const main = pick('main');
  if (main?.name) return String(main.name).trim();
  return String(members[0]?.name || '').trim() || null;
}

/**
 * `/columns/{name}/values` and friends look up the parquet column by name only.
 * Sheet headers are often labels (spaces, "?", theme suffixes) — never send those.
 * Theme set stems ("… themes") resolve to the main / all-mentioned member, never the stem.
 */
export function resolveDatasetColumnName(
  ref: string,
  columns: NamedColumn[] = [],
  options?: {
    /** Parallel preview `variable_names` for the same header index. */
    variableNames?: string[];
    headerIndex?: number;
  }
): string {
  const index = options?.headerIndex;
  if (typeof index === 'number' && index >= 0) {
    const byIndex = String(options?.variableNames?.[index] || '').trim();
    if (byIndex) return byIndex;
  }

  const text = String(ref || '').trim();
  if (!text) return '';

  const exactName = columns.find(column => String(column.name || '').trim() === text);
  if (exactName?.name) return String(exactName.name).trim();

  const exactLabel = columns.find(column => String(column.label || '').trim() === text);
  if (exactLabel?.name) return String(exactLabel.name).trim();

  const lower = text.toLowerCase();
  const soft = columns.find(column => {
    const name = String(column.name || '')
      .trim()
      .toLowerCase();
    const label = String(column.label || '')
      .trim()
      .toLowerCase();
    return name === lower || label === lower;
  });
  if (soft?.name) return String(soft.name).trim();

  const theme = resolveCodedThemeColumn(text, columns);
  if (theme) return theme;

  return text;
}

/** Path segment for column APIs — always the stored name, URL-encoded. */
export function columnValuesRequestPath(datasetId: string, columnName: string): string {
  const id = String(datasetId || '').trim();
  const name = String(columnName || '').trim();
  return `/datasets/${id}/columns/${encodeURIComponent(name)}/values`;
}
