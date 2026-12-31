import {
  formatSheetCellDisplay,
  isWeightColumnRecord,
  responsesColumnTitle,
  sheetColumnHint,
  variablePanelKind,
} from './sheet-cell-format';

describe('formatSheetCellDisplay', () => {
  it('shows weight cells to two decimal places', () => {
    expect(formatSheetCellDisplay(1.05123456789, { column_kind: 'weight' })).toBe('1.05');
    expect(formatSheetCellDisplay('0.987654321', { role: 'weight' })).toBe('0.99');
    expect(formatSheetCellDisplay(1.15, { producing_operation: 'rake' })).toBe('1.15');
    expect(formatSheetCellDisplay(1.08, { column_kind: 'weight' })).toBe('1.08');
  });

  it('leaves other columns as typed', () => {
    expect(formatSheetCellDisplay(1.05123456789, 'Q1')).toBe('1.05123456789');
    expect(formatSheetCellDisplay('East', 'Q3')).toBe('East');
  });

  it('drops trailing .0 on whole-number id cells', () => {
    expect(formatSheetCellDisplay('1001.0', 'resp_id')).toBe('1001');
    expect(formatSheetCellDisplay(1002.0, 'respondent_id')).toBe('1002');
    expect(formatSheetCellDisplay('10.0', 'id')).toBe('10');
  });

  it('recognises a weight from the API record', () => {
    expect(isWeightColumnRecord({ column_kind: 'weight' })).toBe(true);
    expect(isWeightColumnRecord({ role: 'weight' })).toBe(true);
    expect(isWeightColumnRecord({ column_kind: 'raw_question' })).toBe(false);
  });
});

describe('sheetColumnHint', () => {
  it('never prints measure words — only abc or 123', () => {
    expect(sheetColumnHint({ measure: 'scale', type: 'numeric' })).toBe('123');
    expect(sheetColumnHint({ measure: 'nominal', type: 'categorical' })).toBe('abc');
    expect(sheetColumnHint({ measure: 'ordinal', type: 'categorical' })).toBe('abc');
    expect(sheetColumnHint({ type: 'string' })).toBe('abc');
    expect(sheetColumnHint({ type: 'id' })).toBe('abc');
  });

  it('a choice question stored as numbers still reads abc', () => {
    expect(sheetColumnHint({ measure: 'nominal', type: 'numeric' })).toBe('abc');
    expect(
      sheetColumnHint({
        measure: 'nominal',
        type: 'numeric',
        value_labels: { '1': 'Male', '2': 'Female' },
      })
    ).toBe('abc');
    expect(
      sheetColumnHint({
        measure: 'ordinal',
        type: 'numeric',
        value_labels: { '1': 'Low', '2': 'Mid', '3': 'High' },
      })
    ).toBe('abc');
  });

  it('unlabelled numbers and scales stay 123', () => {
    expect(sheetColumnHint({ measure: 'ordinal', type: 'numeric' })).toBe('123');
    expect(sheetColumnHint({ measure: 'scale', type: 'numeric' })).toBe('123');
    expect(sheetColumnHint({ type: 'integer' })).toBe('123');
  });
});

describe('responsesColumnTitle', () => {
  it('heads a labelled question with the label, not the raw name', () => {
    expect(responsesColumnTitle({ name: 'region', label: 'Region' })).toBe('Region');
    expect(responsesColumnTitle({ name: 'age_band', label: 'Age band' })).toBe('Age band');
    expect(responsesColumnTitle({ name: 'spend' })).toBe('spend');
  });
});

describe('variablePanelKind', () => {
  it('labels a labelled ordinal as Single choice · N codes', () => {
    expect(
      variablePanelKind(
        {
          measure: 'ordinal',
          value_labels: {
            '1': 'Not at all',
            '2': 'Not very',
            '3': 'Neither',
            '4': 'Fairly',
            '5': 'Very',
          },
        },
        5
      )
    ).toBe('Single choice · 5 codes');
  });

  it('never says scale for a labelled categorical stored as scale', () => {
    expect(
      variablePanelKind(
        {
          measure: 'scale',
          type: 'numeric',
          value_labels: { '1': 'North', '2': 'South', '3': 'East' },
        },
        3
      )
    ).toBe('Single choice · 3 codes');
  });

  it('labels Region-style numeric storage with value labels as Single choice', () => {
    expect(
      variablePanelKind(
        {
          measure: '',
          type: 'numeric',
          value_labels: {
            '1': 'North',
            '2': 'Midlands',
            '3': 'South',
            '4': 'London',
            '5': 'Scotland & Wales',
          },
        },
        5
      )
    ).toBe('Single choice · 5 codes');
  });

  it('calls an unlabelled numeric column Numeric, never scale', () => {
    expect(variablePanelKind({ measure: 'scale', type: 'numeric' }, 0)).toBe('Numeric');
    expect(variablePanelKind({ measure: 'scale', type: 'numeric', role: 'weight' }, 0)).toBe(
      'Weight'
    );
  });

  it('labels a date as Date, not single choice', () => {
    expect(variablePanelKind({ type: 'date', measure: 'nominal' }, 300)).toBe('Date');
    expect(variablePanelKind({ type: 'datetime', measure: 'nominal' }, 800)).toBe('Date');
  });

  it('labels an ID column as ID, not single choice', () => {
    expect(
      variablePanelKind(
        {
          measure: 'nominal',
          type: 'numeric',
          role: 'admin',
          column_kind: 'id',
          value_labels: Object.fromEntries(
            Array.from({ length: 8 }, (_, index) => [String(index + 1), String(1001 + index)])
          ),
        },
        800
      )
    ).toBe('ID');
  });

  it('labels text and multiple response plainly', () => {
    expect(variablePanelKind({ type: 'text', measure: 'nominal' }, 0)).toBe('Text');
    expect(
      variablePanelKind(
        { measure: 'nominal', multiple: true, value_labels: { '0': 'No', '1': 'Yes' } },
        2
      )
    ).toBe('Multiple · 2 codes');
  });
});
