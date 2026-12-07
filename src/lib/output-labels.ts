/**
 * Built-in table labels: one place to rename them, one place to translate them.
 * Mirrors `tensr-api/app/output_labels.py` so the editor preview and the export agree.
 * Labels that come from the data (answers, question wording) are never touched.
 */

export { localiseNote } from '@/lib/output-note-labels';
import { localiseNote } from '@/lib/output-note-labels';

export const DEFAULT_OUTPUT_LANGUAGE = 'en';

export const OUTPUT_LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Português' },
  { code: 'nl', label: 'Nederlands' },
];

type Catalogue = Record<string, Record<string, string>>;

const BUILT_IN: Catalogue = {
  net: { en: 'NET', fr: 'NET', de: 'NET', es: 'NET', it: 'NET', pt: 'NET', nl: 'NET' },
  total: {
    en: 'Total',
    fr: 'Total',
    de: 'Gesamt',
    es: 'Total',
    it: 'Totale',
    pt: 'Total',
    nl: 'Totaal',
  },
  base: { en: 'Base', fr: 'Base', de: 'Basis', es: 'Base', it: 'Base', pt: 'Base', nl: 'Basis' },
  'weighted base': {
    en: 'Weighted base',
    fr: 'Base pondérée',
    de: 'Gewichtete Basis',
    es: 'Base ponderada',
    it: 'Base ponderata',
    pt: 'Base ponderada',
    nl: 'Gewogen basis',
  },
  'unweighted base': {
    en: 'Unweighted base',
    fr: 'Base non pondérée',
    de: 'Ungewichtete Basis',
    es: 'Base sin ponderar',
    it: 'Base non ponderata',
    pt: 'Base não ponderada',
    nl: 'Ongewogen basis',
  },
  mean: {
    en: 'Mean',
    fr: 'Moyenne',
    de: 'Mittelwert',
    es: 'Media',
    it: 'Media',
    pt: 'Média',
    nl: 'Gemiddelde',
  },
  median: {
    en: 'Median',
    fr: 'Médiane',
    de: 'Median',
    es: 'Mediana',
    it: 'Mediana',
    pt: 'Mediana',
    nl: 'Mediaan',
  },
  'standard deviation': {
    en: 'Standard deviation',
    fr: 'Écart type',
    de: 'Standardabweichung',
    es: 'Desviación típica',
    it: 'Deviazione standard',
    pt: 'Desvio padrão',
    nl: 'Standaarddeviatie',
  },
  count: {
    en: 'Count',
    fr: 'Effectif',
    de: 'Anzahl',
    es: 'Recuento',
    it: 'Conteggio',
    pt: 'Contagem',
    nl: 'Aantal',
  },
  'column %': {
    en: 'Column %',
    fr: '% colonne',
    de: 'Spalten-%',
    es: '% columna',
    it: '% colonna',
    pt: '% coluna',
    nl: 'Kolom-%',
  },
  'row %': {
    en: 'Row %',
    fr: '% ligne',
    de: 'Zeilen-%',
    es: '% fila',
    it: '% riga',
    pt: '% linha',
    nl: 'Rij-%',
  },
};

const ALIASES: Record<string, string> = {
  'std dev': 'standard deviation',
  'std. dev.': 'standard deviation',
  'std. deviation': 'standard deviation',
  sd: 'standard deviation',
  'base (n)': 'base',
  'base:': 'base',
  'column percent': 'column %',
  'row percent': 'row %',
};

export type RenameLabels = { net?: string; total?: string } | null | undefined;

/** A supported language code. Blank or unknown is English, or "" for a table override. */
export function normalizeOutputLanguage(raw: unknown, allowEmpty = false): string {
  const code = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace('_', '-');
  if (!code) return allowEmpty ? '' : DEFAULT_OUTPUT_LANGUAGE;
  const head = code.split('-')[0];
  const known = OUTPUT_LANGUAGES.find(
    item => item.code === head || item.label.toLowerCase() === code
  );
  if (known) return known.code;
  return allowEmpty ? '' : DEFAULT_OUTPUT_LANGUAGE;
}

function keyFor(text: string): string | null {
  const folded = text.trim().toLowerCase();
  const key = ALIASES[folded] || folded;
  return BUILT_IN[key] ? key : null;
}

function builtIn(key: string, language: string): string {
  const entry = BUILT_IN[key] || {};
  return entry[normalizeOutputLanguage(language)] || entry[DEFAULT_OUTPUT_LANGUAGE] || key;
}

/** True for Base, Weighted base or Unweighted base in any output language. */
export function isTranslatedBaseLabel(label: unknown): boolean {
  const folded = String(label ?? '')
    .trim()
    .toLowerCase()
    .replace(/:$/, '')
    .trim();
  if (!folded) return false;
  return ['base', 'weighted base', 'unweighted base'].some(key =>
    Object.values(BUILT_IN[key]).some(text => text.toLowerCase() === folded)
  );
}

/** Rename or translate one built-in label. Any other text comes back unchanged. */
export function localiseLabel(
  label: unknown,
  options?: { language?: string; renames?: RenameLabels }
): string {
  const text = label == null ? '' : String(label);
  const stripped = text.trim();
  if (!stripped) return text;
  const language = normalizeOutputLanguage(options?.language);
  const renames = options?.renames || {};
  const pick = (key: 'net' | 'total'): string => {
    const custom = String(renames[key] || '').trim();
    if (custom && custom !== BUILT_IN[key][DEFAULT_OUTPUT_LANGUAGE]) return custom;
    return builtIn(key, language);
  };
  const key = keyFor(stripped);
  if (key) return key === 'net' || key === 'total' ? pick(key) : builtIn(key, language);
  const [head, ...rest] = stripped.split(' ');
  if (rest.length && head.toUpperCase() === 'NET') return `${pick('net')} ${rest.join(' ')}`;
  return text;
}

export function labelsAreDefault(language: unknown, renames: RenameLabels): boolean {
  if (normalizeOutputLanguage(language) !== DEFAULT_OUTPUT_LANGUAGE) return false;
  const net = String(renames?.net || '').trim();
  const total = String(renames?.total || '').trim();
  return (!net || net === 'NET') && (!total || total === 'Total');
}

type BookLike = Record<string, unknown>;

const NOTE_FIELDS = [
  'base_label',
  'base_text',
  'letter_test',
  'reading_notes',
  'footnote',
] as const;

/** Copy of a table book with every built-in row, column, stub and note localised. */
export function localiseBook<T extends BookLike>(
  book: T,
  options?: { language?: string; renames?: RenameLabels }
): T {
  if (!book || typeof book !== 'object') return book;
  if (labelsAreDefault(options?.language, options?.renames)) return book;
  const out = JSON.parse(JSON.stringify(book)) as BookLike;
  const language = normalizeOutputLanguage(options?.language);
  if (language !== DEFAULT_OUTPUT_LANGUAGE) {
    out.output_language = language;
    for (const field of NOTE_FIELDS) {
      if (typeof out[field] === 'string' && out[field]) {
        out[field] = localiseNote(out[field], { language });
      }
    }
    if (Array.isArray(out.methods_notes)) {
      out.methods_notes = out.methods_notes.map(note =>
        typeof note === 'string' ? localiseNote(note, { language }) : note
      );
    }
  }
  const fix = (item: unknown, field = 'label') => {
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (record[field]) record[field] = localiseLabel(record[field], options);
    }
  };
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  list(out.banner_columns).forEach(col => fix(col));
  list(out.rows).forEach(row => {
    fix(row);
    list((row as BookLike)?.cells).forEach(cell => fix(cell, 'stub_label'));
  });
  list(out.stubs).forEach(stub => list((stub as BookLike)?.rows).forEach(srow => fix(srow)));
  list(out.cells).forEach(cell => fix(cell, 'stub_label'));
  return out as T;
}

/** Header row and first column of a plain grid (analysis-run tables). */
export function localiseGrid(
  rows: string[][],
  options?: { language?: string; renames?: RenameLabels }
): string[][] {
  if (labelsAreDefault(options?.language, options?.renames)) return rows;
  return rows.map((row, rowIndex) =>
    row.map((cell, colIndex) =>
      rowIndex === 0 || colIndex === 0 ? localiseLabel(cell, options) : cell
    )
  );
}
