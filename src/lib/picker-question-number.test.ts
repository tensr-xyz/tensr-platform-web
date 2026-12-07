import {
  pickerLabelWithQuestionNumber,
  questionNumberFrom,
  stripLeadingQuestionNumber,
} from './picker-question-number';

describe('questionNumberFrom', () => {
  it.each([
    ['Q3 Which titles have you read', 'Q3'],
    ['Q7. Trust in brand', 'Q7'],
    ['(S4) Job title', 'S4'],
    ['QF3a Likelihood to recommend', 'QF3a'],
    ['Q4_1', 'Q4_1'],
    ['q05', 'q05'],
    ['Region', null],
    ['have you heard of', null],
    ['Q3_titles', null],
    ['', null],
  ])('reads %j as %j', (text, expected) => {
    expect(questionNumberFrom(text)).toBe(expected);
  });
});

describe('stripLeadingQuestionNumber', () => {
  it.each([
    ['Q3 Which titles have you read', 'Which titles have you read'],
    ['Q7. Trust in brand', 'Trust in brand'],
    ['S4: Job title', 'Job title'],
    ['Region', 'Region'],
    ['Q3', ''],
  ])('strips %j to %j', (text, expected) => {
    expect(stripLeadingQuestionNumber(text)).toBe(expected);
  });
});

describe('pickerLabelWithQuestionNumber', () => {
  it('prefixes a number from the variable name when the label has none', () => {
    expect(pickerLabelWithQuestionNumber('Which titles have you read', 'Q3')).toBe(
      'Q3. Which titles have you read'
    );
    expect(pickerLabelWithQuestionNumber('Trust in brand', 'q7', 'trust')).toBe(
      'q7. Trust in brand'
    );
    expect(pickerLabelWithQuestionNumber('Likelihood to recommend', 'QF3a')).toBe(
      'QF3a. Likelihood to recommend'
    );
  });

  it('normalises a number already on the label to "Q3. Label"', () => {
    expect(pickerLabelWithQuestionNumber('Q3 Which titles have you read', 'titles')).toBe(
      'Q3. Which titles have you read'
    );
    expect(pickerLabelWithQuestionNumber('Q7. Trust in brand')).toBe('Q7. Trust in brand');
    expect(pickerLabelWithQuestionNumber('S4: Job title', 'S4')).toBe('S4. Job title');
  });

  it('leaves labels alone when the file has no question number', () => {
    expect(pickerLabelWithQuestionNumber('Region', 'region')).toBe('Region');
    expect(pickerLabelWithQuestionNumber('Audience', 'audience', 'aud')).toBe('Audience');
    expect(pickerLabelWithQuestionNumber('Have you heard of…', 'awareness', 'heard_1')).toBe(
      'Have you heard of…'
    );
  });

  it('prefers the label number over a different name code', () => {
    expect(pickerLabelWithQuestionNumber('Q3. Age', 'Q99', 'age')).toBe('Q3. Age');
  });

  it('uses the set name when that name is the question number', () => {
    expect(pickerLabelWithQuestionNumber('Have you heard of…', 'Q4', 'awareness')).toBe(
      'Q4. Have you heard of…'
    );
  });

  it('does not invent a number from a snake_case stem', () => {
    expect(pickerLabelWithQuestionNumber('Satisfaction', 'q3_titles')).toBe('Satisfaction');
    expect(pickerLabelWithQuestionNumber('Read last month', 'Read last month')).toBe(
      'Read last month'
    );
  });
});
