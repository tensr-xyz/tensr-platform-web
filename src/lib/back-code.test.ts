import {
  backCodeAssignmentKeys,
  backCodeConfirmLabel,
  backCodeNewAnswerCode,
  backCodeOptionLabel,
  backCodeRowHint,
  columnChoiceOptions,
  guessWriteInColumn,
  pickBackCodePair,
} from './back-code';

describe('back-code helpers', () => {
  const options = [
    { code: '1', label: 'Waitrose' },
    { code: '2', label: 'Tesco' },
  ];

  it('labels options and confirm copy for varied counts', () => {
    expect(backCodeOptionLabel(options, '1')).toBe('Waitrose');
    expect(backCodeOptionLabel(options, '9')).toBe('9');
    expect(backCodeConfirmLabel(0)).toBe('Back-code answers');
    expect(backCodeConfirmLabel(1)).toBe('Back-code 1 answer');
    expect(backCodeConfirmLabel(2)).toBe('Back-code 2 answers');
  });

  it('hints show suggested label, group counts, or no match', () => {
    expect(
      backCodeRowHint({ row: 0, respondent_id: '204', text: 'x', suggested: ['1'] }, options)
    ).toContain('suggested Waitrose');
    expect(backCodeRowHint({ row: 3, text: 'y' }, options)).toContain('no match yet');
    expect(
      backCodeRowHint({ row: 1, text: 'Costa', count: 3, rows: [1, 4, 7] }, options)
    ).toContain('3 write-ins');
  });

  it('expands grouped cards to every row key for apply', () => {
    expect(backCodeAssignmentKeys({ row: 2, text: 'solo' })).toEqual(['2']);
    expect(backCodeAssignmentKeys({ row: 0, text: 'Costa', rows: [0, 3, 5], count: 3 })).toEqual([
      '0',
      '3',
      '5',
    ]);
  });

  it.each(['Costa coffee', 'Local shop on the high street', 'Pret'])(
    'builds a stable new-answer code from %s',
    label => {
      const code = backCodeNewAnswerCode(label, options);
      expect(code).toMatch(/^[a-z0-9_]+$/);
      expect(backCodeNewAnswerCode(label, [...options, { code, label }])).not.toBe(code);
    }
  );

  it('picks the pair for the column the menu was opened on', () => {
    const pairs = [
      { parent_column: 'brand', text_column: 'brand_other', parent_label: 'Brand used' },
      { parent_column: 'shop', text_column: 'shop_oe', parent_label: 'Main supermarket' },
    ];
    expect(pickBackCodePair(pairs, 'brand_other')?.parent_column).toBe('brand');
    expect(pickBackCodePair(pairs, 'Brand used')?.parent_column).toBe('brand');
    expect(pickBackCodePair(pairs, 'shop')?.text_column).toBe('shop_oe');
  });

  it.each([
    ['brand_used', 'brand_used_other'],
    ['q12', 'q12_specify'],
    ['fav_shop', 'fav_shop_oth'],
  ])('guesses write-in %s → %s from name suffixes', (parent, writeIn) => {
    expect(
      guessWriteInColumn(
        [
          { column: parent, label: parent },
          { column: writeIn, label: writeIn, kind: 'write_in' },
          { column: 'noise', label: 'Noise' },
        ],
        parent
      )
    ).toBe(writeIn);
  });

  it('lists column choices excluding the parent', () => {
    const optionsList = columnChoiceOptions(
      [
        { column: 'brand_used', label: 'Brand used' },
        { column: 'brand_used_other', label: 'Other specify' },
      ],
      'brand_used'
    );
    expect(optionsList.map(row => row.value)).toEqual(['brand_used_other']);
    expect(optionsList[0].label).toContain('Other specify');
  });
});
