import {
  columnOptions,
  emptyColumnsMessage,
  labelFor,
  optionsForKind,
  type SchemaColumn,
} from './dialog-columns';

const schemaA: SchemaColumn[] = [
  { name: 'q1', label: 'Gender', type: 'categorical' },
  { name: 'q2_a', label: 'Cartons bought: Alpha', type: 'numeric' },
  { name: 'q2_b', label: 'Cartons bought: Beta', type: 'numeric' },
  { name: 'q3', label: '  ', type: 'numeric' },
  { name: 'when', label: 'Date of visit', type: 'date' },
];

describe('columnOptions', () => {
  it('uses the question label and falls back to the name when the file has none', () => {
    const options = columnOptions(['q1', 'q3', 'q2_a'], schemaA);
    expect(options.map(o => o.label)).toEqual(['Gender', 'q3', 'Cartons bought: Alpha']);
  });

  it('keeps the order it was given', () => {
    expect(columnOptions(['q2_b', 'q1'], schemaA).map(o => o.name)).toEqual(['q2_b', 'q1']);
  });

  it('marks only numeric columns as volumes', () => {
    const numeric = columnOptions(['q1', 'q2_a', 'q2_b', 'q3', 'when'], schemaA)
      .filter(o => o.numeric)
      .map(o => o.name);
    expect(numeric).toEqual(['q2_a', 'q2_b', 'q3']);
  });

  it('offers nothing as a volume until the schema has loaded', () => {
    const options = columnOptions(['q1', 'q2_a'], null);
    expect(optionsForKind(options, 'volume')).toEqual([]);
    expect(optionsForKind(options, 'any')).toHaveLength(2);
  });

  it('keeps a column the schema does not list selectable', () => {
    const options = columnOptions(['mystery'], schemaA);
    expect(options[0]).toEqual({
      name: 'mystery',
      label: 'mystery',
      numeric: true,
      valueLabelCount: 0,
      valueLabels: {},
      weight: false,
    });
  });
});

describe('optionsForKind', () => {
  it('volume keeps counts and amounts, any keeps everything', () => {
    const options = columnOptions(['q1', 'q2_a', 'when'], schemaA);
    expect(optionsForKind(options, 'volume').map(o => o.name)).toEqual(['q2_a']);
    expect(optionsForKind(options).map(o => o.name)).toEqual(['q1', 'q2_a', 'when']);
  });

  it('gives an empty list for a file of only choice questions', () => {
    const only = columnOptions(
      ['region', 'age_band', 'aware_x'],
      ['region', 'age_band', 'aware_x'].map(name => ({ name, label: name, type: 'categorical' }))
    );
    expect(optionsForKind(only, 'volume')).toEqual([]);
  });

  it('works for a file with a single numeric question', () => {
    const one = columnOptions(['spend'], [{ name: 'spend', label: 'Spend', type: 'numeric' }]);
    expect(optionsForKind(one, 'volume')).toHaveLength(1);
  });

  it('intent keeps 5-point questions and drops weights', () => {
    const five = {
      '1': 'Definitely not',
      '2': 'Probably not',
      '3': 'Might',
      '4': 'Probably',
      '5': 'Definitely',
    };
    const options = columnOptions(
      ['pi_concept_a', 'segment', 'weight'],
      [
        {
          name: 'pi_concept_a',
          label: 'How likely would you be to buy Concept A?',
          type: 'numeric',
          value_labels: five,
        },
        {
          name: 'segment',
          label: 'Shopper segment',
          type: 'categorical',
          value_labels: { '1': 'A', '2': 'B' },
        },
        { name: 'weight', label: 'Weight', type: 'numeric' },
      ]
    );
    expect(optionsForKind(options, 'intent').map(option => option.name)).toEqual(['pi_concept_a']);
  });
});

describe('labelFor', () => {
  it('shows the label and the name for an unknown column', () => {
    const options = columnOptions(['q2_a'], schemaA);
    expect(labelFor(options, 'q2_a')).toBe('Cartons bought: Alpha');
    expect(labelFor(options, 'other')).toBe('other');
  });
});

describe('emptyColumnsMessage', () => {
  it('says plainly when a file has no volume or spend questions', () => {
    expect(emptyColumnsMessage('volume', false, true)).toMatch(/no numeric volume or spend/i);
  });

  it('says loading while columns are on their way', () => {
    expect(emptyColumnsMessage('volume', true, false)).toBe('Fetching columns…');
    expect(emptyColumnsMessage('any', true, true)).toBe('Fetching columns…');
  });

  it('asks for a dataset when there are no columns at all', () => {
    expect(emptyColumnsMessage('any', false, false)).toBe('Open a dataset to choose columns.');
    expect(emptyColumnsMessage('volume', false, false)).toBe('Open a dataset to choose columns.');
  });
});
