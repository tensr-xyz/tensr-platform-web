import { labelPairs, questionWording, wordingRowIds, type WordingColumn } from './stack-wording';

const names: Record<string, string> = { en: 'survey_EN', de: 'survey_DE', fr: 'survey_FR' };
const nameOf = (id: string) => names[id] || id;

const col = (
  name: string,
  label: string,
  value_labels?: Record<string, string>
): WordingColumn => ({ name, label, value_labels });

describe('questionWording', () => {
  it.each([
    [['en', 'de'], 'Do you know brand A?', 'Kennen Sie Marke A?', 2],
    [['en', 'de', 'fr'], 'How satisfied are you?', 'Wie zufrieden sind Sie?', 3],
    [['de', 'en'], 'Wie alt sind Sie?', 'How old are you?', 2],
    [['en', 'fr'], 'Are you aware of brand A?', 'Connaissez-vous la marque A ?', 2],
  ])('lists the wording per file, first file leading (%j)', (picked, english, german, count) => {
    const columnsById = {
      en: [col('q1', english)],
      de: [col('q1', german)],
      fr: [col('q1', 'Etes-vous satisfait ?')],
    };
    const found = questionWording('q1', picked, columnsById, nameOf);
    expect(found).toHaveLength(count);
    expect(found?.[0].fileId).toBe(picked[0]);
  });

  it('is null when the wording agrees, a file has none, or the label is just the code', () => {
    const same = { en: [col('q1', 'Same  words')], de: [col('q1', 'same words')] };
    expect(questionWording('q1', ['en', 'de'], same, nameOf)).toBeNull();
    const one = { en: [col('q1', 'Words')], de: [col('q1', '')] };
    expect(questionWording('q1', ['en', 'de'], one, nameOf)).toBeNull();
    const code = { en: [col('q1', 'q1')], de: [col('q1', 'Wort')] };
    expect(questionWording('q1', ['en', 'de'], code, nameOf)).toBeNull();
  });
});

describe('labelPairs', () => {
  it('pairs the translated label of each code, in code order', () => {
    const columnsById = {
      en: [col('q', 'Q', { '2': 'No', '1': 'Yes' })],
      de: [col('q', 'Q', { '1': 'Ja', '2': 'Nein' })],
    };
    const pairs = labelPairs('q', ['en', 'de'], columnsById, nameOf);
    expect(pairs.map(pair => [pair.code, pair.labels.map(item => item.text)])).toEqual([
      ['1', ['Yes', 'Ja']],
      ['2', ['No', 'Nein']],
    ]);
  });

  it('keeps English answer labels beside French ones for a scale', () => {
    const columnsById = {
      en: [
        col('likes', 'How much do you like brand A?', {
          '1': 'Disagree',
          '5': 'Agree',
        }),
      ],
      fr: [
        col('likes', 'Dans quelle mesure aimez-vous la marque A ?', {
          '1': "Pas d'accord",
          '5': "Tout à fait d'accord",
        }),
      ],
    };
    const pairs = labelPairs('likes', ['en', 'fr'], columnsById, nameOf);
    expect(pairs.map(pair => [pair.code, pair.labels.map(item => item.text)])).toEqual([
      ['1', ['Disagree', "Pas d'accord"]],
      ['5', ['Agree', "Tout à fait d'accord"]],
    ]);
  });

  it('leaves out codes whose labels agree and caps the list', () => {
    const many = (suffix: string) =>
      Object.fromEntries(
        Array.from({ length: 12 }, (_, index) => [String(index + 1), `L${index}${suffix}`])
      );
    const columnsById = { en: [col('q', 'Q', many(''))], de: [col('q', 'Q', many('x'))] };
    expect(labelPairs('q', ['en', 'de'], columnsById, nameOf)).toHaveLength(8);
    expect(labelPairs('q', ['en', 'de'], columnsById, nameOf, 3)).toHaveLength(3);
    const same = { en: [col('q', 'Q', { '1': 'Yes' })], de: [col('q', 'Q', { '1': 'yes' })] };
    expect(labelPairs('q', ['en', 'de'], same, nameOf)).toEqual([]);
  });
});

describe('wordingRowIds', () => {
  it('flags matched same-name rows whose wording or labels differ', () => {
    const rows = [
      { id: 'a\ta', left: 'a', right: 'a', kind: 'matched' },
      { id: 'b\tb', left: 'b', right: 'b', kind: 'matched' },
      { id: 'c\tc', left: 'c', right: 'c', kind: 'check' },
      { id: 'd\t', left: 'd', right: '—', kind: 'check' },
    ];
    const columnsById = {
      en: [col('a', 'Hello?'), col('b', 'Same'), col('c', 'One')],
      de: [col('a', 'Hallo?'), col('b', 'Same'), col('c', 'Eins')],
    };
    expect([...wordingRowIds(rows, ['en', 'de'], columnsById, nameOf)]).toEqual(['a\ta']);
  });
});
