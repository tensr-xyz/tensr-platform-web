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
  'total %': {
    en: 'Total %',
    fr: '% total',
    de: 'Gesamt-%',
    es: '% total',
    it: '% totale',
    pt: '% total',
    nl: 'Totaal-%',
  },
  index: {
    en: 'Index',
    fr: 'Indice',
    de: 'Index',
    es: 'Índice',
    it: 'Indice',
    pt: 'Índice',
    nl: 'Index',
  },
  'projected thousands': {
    en: 'Projected thousands',
    fr: 'Milliers projetés',
    de: 'Projizierte Tausender',
    es: 'Miles proyectados',
    it: 'Migliaia proiettate',
    pt: 'Milhares projetados',
    nl: 'Geprojecteerde duizendtallen',
  },
  'effective base': {
    en: 'Effective base',
    fr: 'Base effective',
    de: 'Effektive Basis',
    es: 'Base efectiva',
    it: 'Base effettiva',
    pt: 'Base efetiva',
    nl: 'Effectieve basis',
  },
  'standard error': {
    en: 'Standard error',
    fr: 'Erreur type',
    de: 'Standardfehler',
    es: 'Error estándar',
    it: 'Errore standard',
    pt: 'Erro padrão',
    nl: 'Standaardfout',
  },
  'responses %': {
    en: 'Responses %',
    fr: '% réponses',
    de: 'Antworten-%',
    es: '% respuestas',
    it: '% risposte',
    pt: '% respostas',
    nl: 'Antwoorden-%',
  },
  'confidence interval': {
    en: 'Confidence interval',
    fr: 'Intervalle de confiance',
    de: 'Konfidenzintervall',
    es: 'Intervalo de confianza',
    it: 'Intervallo di confidenza',
    pt: 'Intervalo de confiança',
    nl: 'Betrouwbaarheidsinterval',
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
  'column proportion': 'column %',
  column_proportion: 'column %',
  'row percent': 'row %',
  'row proportion': 'row %',
  row_proportion: 'row %',
  'column mean': 'mean',
  column_mean: 'mean',
  'total percent': 'total %',
  'total proportion': 'total %',
  total_proportion: 'total %',
  projected_thousands: 'projected thousands',
  'projected 000s': 'projected thousands',
  unweighted_base: 'unweighted base',
  effective_base: 'effective base',
  standard_error: 'standard error',
  column_responses_percent: 'responses %',
  confidence_interval: 'confidence interval',
  counts: 'count',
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

/** Display name for a statistic code or label in the output language. */
export function statisticLabel(raw: unknown, options?: { language?: string }): string {
  const text = raw == null ? '' : String(raw).trim();
  if (!text) return text;
  let key = keyFor(text);
  if (!key && text.includes('_')) key = keyFor(text.replace(/_/g, ' '));
  if (key) return builtIn(key, normalizeOutputLanguage(options?.language));
  const human = text.replace(/_/g, ' ').trim();
  return human ? human.charAt(0).toUpperCase() + human.slice(1) : human;
}

/** Translate each comma-separated statistic name in a Figures shown list. */
export function localiseStatNameList(names: string, language: string): string {
  return names
    .split(',')
    .map(part => {
      const trimmed = part.trim();
      return trimmed ? localiseLabel(trimmed, { language }) : trimmed;
    })
    .join(', ');
}

function statisticsFromSource(source: unknown): unknown[] {
  if (!source || typeof source !== 'object') return [];
  const record = source as Record<string, unknown>;
  for (const key of ['book', 'table'] as const) {
    const nested = record[key];
    if (nested && typeof nested === 'object' && nested !== source) {
      const found = statisticsFromSource(nested);
      if (found.length) return found;
    }
  }
  const spec =
    record.spec && typeof record.spec === 'object'
      ? (record.spec as Record<string, unknown>)
      : null;
  const stats = Array.isArray(spec?.statistics) ? spec.statistics : null;
  if (stats?.length) return stats.filter(item => String(item ?? '').trim());
  return [];
}

/** English ``Figures shown: Column %, Mean.`` from statistic codes (never raw codes). */
export function figuresShownEnglish(...sources: unknown[]): string {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown) => {
    const label = statisticLabel(raw, { language: DEFAULT_OUTPUT_LANGUAGE });
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(label);
  };
  for (const source of sources) {
    if (Array.isArray(source)) {
      for (const item of source) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          for (const code of statisticsFromSource(item)) add(code);
        } else {
          add(item);
        }
      }
      continue;
    }
    for (const code of statisticsFromSource(source)) add(code);
  }
  if (!ordered.length) add('column_proportion');
  return `Figures shown: ${ordered.join(', ')}.`;
}

/** Prepend Figures shown when the text does not already carry that clause. */
export function ensureFiguresShownLine(text: unknown, ...sources: unknown[]): string {
  const raw = text == null ? '' : String(text);
  if (/Figures shown\s*:/i.test(raw)) return raw;
  const clause = figuresShownEnglish(...sources);
  const stripped = raw.trim();
  if (!stripped) return clause;
  if (raw.includes('\n')) return `${clause}\n\n${stripped}`;
  return `${clause} ${stripped}`;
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
  'title',
  'spec_title',
  'support',
  'summary',
  'caption',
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
