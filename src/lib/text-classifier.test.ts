import {
  classifierLabelsProblem,
  classifierRequest,
  parseClassifierLabels,
  scoreAnswersBlocker,
  scoreAnswersButtonLabel,
  shareSummary,
} from './text-classifier';

describe('parseClassifierLabels', () => {
  it.each([
    ['Easy\nHard\n\n  Neither  ', ['Easy', 'Hard', 'Neither']],
    ['Price – mentions cost\nService', ['Price', 'Service']],
    ['Well-known brand - the name is recognised\nOther', ['Well-known brand', 'Other']],
    ['', []],
  ])('reads %j', (text, labels) => {
    expect(parseClassifierLabels(text).map(item => item.label)).toEqual(labels);
  });

  it('keeps a definition that follows a dash and leaves hyphenated words whole', () => {
    expect(parseClassifierLabels('Price – mentions cost')[0]).toEqual({
      label: 'Price',
      definition: 'mentions cost',
    });
    expect(parseClassifierLabels('Follow-up')).toEqual([{ label: 'Follow-up' }]);
  });
});

describe('classifierLabelsProblem', () => {
  const many = Array.from({ length: 13 }, (_, i) => ({ label: `Label ${i}` }));
  it.each([
    [[{ label: 'One' }], 'at least two'],
    [[{ label: 'Same' }, { label: 'same!' }], 'read the same'],
    [many, '12 labels or fewer'],
  ])('flags %#', (labels, text) => {
    expect(classifierLabelsProblem(labels)).toContain(text);
  });
  it('accepts two to twelve distinct labels', () => {
    expect(classifierLabelsProblem([{ label: 'A' }, { label: 'B' }])).toBe('');
    expect(classifierLabelsProblem(many.slice(0, 12))).toBe('');
  });
});

describe('classifierRequest', () => {
  it('sends a context column when classify-by-variable is set', () => {
    expect(
      classifierRequest({
        textColumn: 'why',
        kind: 'custom',
        labelsText: 'Yes\nNo',
        name: 'Mentions price',
        contextColumn: 'region',
      }).context_column
    ).toBe('region');
  });

  it('sends labels and a name only for a custom set', () => {
    expect(
      classifierRequest({ textColumn: 'why', kind: 'emotion', name: 'x', labelsText: 'a\nb' })
    ).toEqual({
      text_column: 'why',
      use_model: true,
      confirm_verbatims_sent: true,
      classifier: 'emotion',
    });
    const custom = classifierRequest({
      textColumn: 'remark',
      kind: 'custom',
      labelsText: 'Easy\nHard',
      name: ' Usability ',
      weightColumn: 'wt',
      jobId: 'j1',
    });
    expect(custom.labels).toEqual([{ label: 'Easy' }, { label: 'Hard' }]);
    expect(custom).toMatchObject({
      classifier_name: 'Usability',
      weight_column: 'wt',
      job_id: 'j1',
    });
  });
});

describe('scoreAnswersBlocker', () => {
  it('asks for a column, valid labels, then consent', () => {
    expect(
      scoreAnswersBlocker({ textColumn: '', kind: 'sentiment', labelsText: '', confirmed: true })
    ).toMatch(/Choose the answers/);
    expect(
      scoreAnswersBlocker({ textColumn: 'a', kind: 'custom', labelsText: 'x', confirmed: true })
    ).toMatch(/at least two/);
    expect(
      scoreAnswersBlocker({ textColumn: 'a', kind: 'intent', labelsText: '', confirmed: false })
    ).toMatch(/sent to the model/);
    expect(
      scoreAnswersBlocker({ textColumn: 'a', kind: 'custom', labelsText: 'x\ny', confirmed: true })
    ).toBe('');
  });
});

describe('labels shown to people', () => {
  it('pluralises the button and prints share labels', () => {
    expect(scoreAnswersButtonLabel(1)).toBe('Score 1 answer');
    expect(scoreAnswersButtonLabel(2259)).toBe('Score 2,259 answers');
    expect(scoreAnswersButtonLabel(null)).toBe('Score answers');
    expect(
      shareSummary([
        { id: 'positive', label: 'Positive', n: 3, percent: 37.5 },
        { id: 'uncoded', label: 'Not yet scored', n: 1, percent: 12.5 },
      ])
    ).toBe('Positive 37.5% · Not yet scored 12.5%');
    expect(shareSummary(undefined)).toBe('');
  });
});
