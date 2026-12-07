import {
  DEFAULT_TABLE_BASE_POPULATION,
  normalizeTableBasePopulation,
  tableBasePopulationFromBook,
  tableBaseToolbarLabel,
  TABLE_BASE_POPULATION_OPTIONS,
} from '@/lib/table-base-population';

describe('table base population (TEN-163 C7)', () => {
  it.each([
    ['answered', 'answered'],
    ['Asked', 'asked'],
    ['all respondents', 'all'],
    ['total_sample', 'all'],
    ['', DEFAULT_TABLE_BASE_POPULATION],
    [null, DEFAULT_TABLE_BASE_POPULATION],
  ])('normalizes %j to %s', (raw, want) => {
    expect(normalizeTableBasePopulation(raw)).toBe(want);
  });

  it('lists three Base menu choices with plain-language hints', () => {
    expect(TABLE_BASE_POPULATION_OPTIONS.map(option => option.value)).toEqual([
      'answered',
      'asked',
      'all',
    ]);
    for (const option of TABLE_BASE_POPULATION_OPTIONS) {
      expect(option.label).toBeTruthy();
      expect(option.hint.length).toBeGreaterThan(10);
      expect(option.label).not.toMatch(/visit|coffee|gender|region/i);
    }
  });

  it.each([
    ['answered', 'Base · Answered ▾'],
    ['asked', 'Base · Asked ▾'],
    ['all', 'Base · All respondents ▾'],
  ])('toolbar label for %s', (mode, label) => {
    expect(tableBaseToolbarLabel(mode)).toBe(label);
  });

  it('reads base_population from the book or its saved spec', () => {
    expect(tableBasePopulationFromBook({ base_population: 'asked' })).toBe('asked');
    expect(tableBasePopulationFromBook({ spec: { base_population: 'all' } })).toBe('all');
    expect(tableBasePopulationFromBook({})).toBe('answered');
    expect(tableBasePopulationFromBook(null)).toBe('answered');
  });
});
