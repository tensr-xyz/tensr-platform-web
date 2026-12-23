import { columnOptions, optionsForKind, type SchemaColumn } from './dialog-columns';

const intent = {
  '1': 'Definitely would not buy',
  '2': 'Probably would not buy',
  '3': 'Might or might not buy',
  '4': 'Probably would buy',
  '5': 'Definitely would buy',
};

const rating = {
  '1': 'Very poor',
  '2': 'Poor',
  '3': 'Fair',
  '4': 'Good',
  '5': 'Excellent',
};

describe('intent column filter', () => {
  it('keeps a 5-point buy scale and drops ratings, weights, and other questions', () => {
    const schema: SchemaColumn[] = [
      {
        name: 'offer_north',
        label: 'How likely would you be to buy Offer North?',
        type: 'numeric',
        value_labels: intent,
      },
      {
        name: 'taste',
        label: 'How would you rate the taste?',
        type: 'numeric',
        value_labels: rating,
      },
      { name: 'design_weight', label: 'Design weight', type: 'numeric', role: 'weight' },
      {
        name: 'segment',
        label: 'Shopper segment',
        type: 'categorical',
        value_labels: { '1': 'Value', '2': 'Premium' },
      },
    ];
    const options = columnOptions(['taste', 'design_weight', 'segment', 'offer_north'], schema);
    expect(optionsForKind(options, 'intent').map(option => option.name)).toEqual(['offer_north']);
  });

  it('reads the buy scale from the answer labels, not the column name', () => {
    const schema: SchemaColumn[] = [
      {
        name: 'q12',
        label: 'Question 12',
        type: 'numeric',
        value_labels: {
          '1': 'Unlikely',
          '2': 'Somewhat unlikely',
          '3': 'Neither',
          '4': 'Somewhat likely',
          '5': 'Likely',
        },
      },
    ];
    expect(
      optionsForKind(columnOptions(['q12'], schema), 'intent').map(option => option.name)
    ).toEqual(['q12']);
  });
});
