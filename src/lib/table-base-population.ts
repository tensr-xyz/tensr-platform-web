/** Table-level base population (TEN-163 C7 / Displayr H033). */

export type TableBasePopulation = 'answered' | 'asked' | 'all';

export const DEFAULT_TABLE_BASE_POPULATION: TableBasePopulation = 'answered';

export const TABLE_BASE_POPULATION_OPTIONS: {
  value: TableBasePopulation;
  label: string;
  hint: string;
}[] = [
  {
    value: 'answered',
    label: 'Answered',
    hint: 'Gave an answer. Skips and missing leave the base.',
  },
  {
    value: 'asked',
    label: 'Asked',
    hint: 'Saw the question. Blank answers stay in the base.',
  },
  {
    value: 'all',
    label: 'All respondents',
    hint: 'Everyone in the filter, including not asked.',
  },
];

const ALIASES: Record<string, TableBasePopulation> = {
  answered: 'answered',
  asked: 'asked',
  all: 'all',
  all_respondents: 'all',
  everyone: 'all',
  total: 'all',
  total_sample: 'all',
  respondents: 'all',
};

/** Map a stored or request value to answered / asked / all. */
export function normalizeTableBasePopulation(raw: unknown): TableBasePopulation {
  const text = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_')
    .replace(/\s+/g, '_');
  return ALIASES[text] || DEFAULT_TABLE_BASE_POPULATION;
}

/** Toolbar chip: "Base · Answered ▾". */
export function tableBaseToolbarLabel(raw: unknown): string {
  const mode = normalizeTableBasePopulation(raw);
  const option = TABLE_BASE_POPULATION_OPTIONS.find(item => item.value === mode);
  return `Base · ${option?.label || 'Answered'} ▾`;
}

/** Read the population from a saved book or spec. */
export function tableBasePopulationFromBook(
  book:
    | { base_population?: unknown; spec?: { base_population?: unknown } | null }
    | null
    | undefined
): TableBasePopulation {
  if (!book) return DEFAULT_TABLE_BASE_POPULATION;
  if (book.base_population != null) return normalizeTableBasePopulation(book.base_population);
  const spec = book.spec;
  if (spec && spec.base_population != null) {
    return normalizeTableBasePopulation(spec.base_population);
  }
  return DEFAULT_TABLE_BASE_POPULATION;
}
