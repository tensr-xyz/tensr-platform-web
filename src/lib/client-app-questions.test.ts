import {
  controlDefaults,
  controlFromQuestion,
  displayValues,
  fillPlaceholders,
  newWidget,
  optionLabel,
  outputsToNarrow,
  questionLinks,
  relinkControl,
  usableQuestions,
  type AppWidget,
  type QuestionChoice,
} from './client-apps';

const blank = (): AppWidget => ({ ...newWidget('control'), id: 'c1' });

const question = (
  column: string,
  label: string,
  answers: Record<string, string>
): QuestionChoice => ({
  column,
  label,
  options: Object.entries(answers).map(([value, text]) => ({ value, label: text })),
});

describe('a new control', () => {
  it('has no made-up choices', () => {
    const control = newWidget('control');
    expect(control.options).toEqual([]);
    expect(control.variable).toBe('');
    expect(JSON.stringify(control)).not.toMatch(/First|Second/);
  });
});

describe('controlFromQuestion', () => {
  it.each([
    ['region', 'Region of residence', { '1': 'North', '2': 'South' }, 'buttons', ['All', '1', '2']],
    [
      'age',
      'Age band',
      { a: '16-24', b: '25-34', c: '35-54', d: '55+', e: 'Refused' },
      'select',
      ['All', 'a', 'b', 'c', 'd', 'e'],
    ],
    ['own', 'Owns a car', { Yes: 'Yes', No: 'No' }, 'buttons', ['All', 'Yes', 'No']],
  ])(
    'builds a control from %s with its answers filled in',
    (column, label, answers, kind, options) => {
      const control = controlFromQuestion(blank(), question(column, label, answers));
      expect(control.control).toBe(kind);
      expect(control.options).toEqual(options);
      expect(control.default).toBe('All');
      expect(control.column).toBe(column);
      expect(control.variable).toBe(label);
      expect(control.label).toBe(label);
      // Each answer is shown by its label; a code that is its own label needs no mapping.
      for (const [code, text] of Object.entries(answers)) {
        expect(optionLabel(control, code)).toBe(text);
      }
      expect(optionLabel(control, 'All')).toBe('All');
    }
  );

  it('starts on "everyone", so nothing is narrowed until a reader picks', () => {
    const control = controlFromQuestion(
      blank(),
      question('q', 'Region', { '1': 'North', '2': 'South' })
    );
    expect(controlDefaults([control])).toEqual({ Region: 'All' });
    const output: AppWidget = { ...newWidget('output'), id: 'o', run_id: 'r', uses: ['Region'] };
    expect(outputsToNarrow([control, output], controlDefaults([control]))).toEqual([]);
    expect(outputsToNarrow([control, output], { Region: '1' })).toEqual(['o']);
  });

  it.each([
    ['Region (Q3)', 'Region'],
    ['Age band (S2_1)', 'Age band'],
    ['Satisfaction', 'Satisfaction'],
  ])('names the control for the question, without its variable code: %s', (label, expected) => {
    const control = controlFromQuestion(blank(), question('c', label, { '1': 'A', '2': 'B' }));
    expect(control.variable).toBe(expected);
  });

  it.each([
    [[], 'Region'],
    [['Region'], 'Region 2'],
    [['region', 'Region 2'], 'Region 3'],
  ])('never repeats the name of another control (%j)', (taken, expected) => {
    const control = controlFromQuestion(
      blank(),
      question('c', 'Region', { '1': 'A', '2': 'B' }),
      taken
    );
    expect(control.variable).toBe(expected);
  });
});

describe('usableQuestions', () => {
  it('keeps questions with two to twelve labelled answers', () => {
    const many = Object.fromEntries(
      Array.from({ length: 13 }, (_, i) => [String(i), `Answer ${i}`])
    );
    const list = usableQuestions([
      question('a', 'One answer', { '1': 'Only' }),
      question('b', 'Two answers', { '1': 'A', '2': 'B' }),
      question('c', 'Thirteen answers', many),
      question('d', 'Blank label', { '1': 'A', '2': ' ' }),
      { column: 'e', label: 'No answers', options: [] },
    ]);
    expect(list.map(item => item.column)).toEqual(['b']);
  });
});

describe('showing a reader labels, not codes', () => {
  it.each([
    ['Region', { '1': 'North' }, '1', 'Sales in North'],
    ['Wave', { w3: 'Wave 3' }, 'w3', 'Sales in Wave 3'],
    ['Segment', {}, 'Core', 'Sales in Core'],
  ])('fills {{%s}} with the label of the pick', (name, labels, pick, expected) => {
    const control: AppWidget = {
      ...blank(),
      variable: name,
      options: ['All', ...Object.keys(labels)],
      option_labels: labels,
    };
    const shown = displayValues([control], { [name]: pick });
    expect(fillPlaceholders(`Sales in {{${name}}}`, shown)).toBe(expected);
  });

  it('leaves tick boxes and unknown values alone', () => {
    const control: AppWidget = { ...blank(), variable: 'Flag', control: 'checkbox' };
    expect(displayValues([control], { Flag: true, Other: 'x' })).toEqual({
      Flag: true,
      Other: 'x',
    });
  });
});

describe('questionLinks', () => {
  const control = (variable: string, column?: string): AppWidget => ({
    ...blank(),
    id: `c-${variable}`,
    variable,
    column,
  });

  it.each([
    [[control('Region', 'region')], ['region', 'age'], [{ variable: 'Region', column: 'region' }]],
    [[control('Region', 'region')], ['age'], []],
    [
      [control('Region', 'region'), control('Age', 'age'), control('Mine')],
      ['region', 'age'],
      [
        { variable: 'Region', column: 'region' },
        { variable: 'Age', column: 'age' },
      ],
    ],
  ])('links controls whose question the output data has (%#)', (controls, columns, expected) => {
    const out = questionLinks(controls, { filter_by: [], uses: [] }, columns);
    expect(out.filter_by).toEqual(expected);
    expect(out.uses).toEqual(expected.map(row => row.variable));
  });

  it('does not touch a link the owner already chose', () => {
    const out = questionLinks(
      [control('Region', 'region')],
      { filter_by: [{ variable: 'Region', column: 'other' }], uses: ['Region'] },
      ['region']
    );
    expect(out.filter_by).toEqual([{ variable: 'Region', column: 'other' }]);
  });
});

describe('relinkControl', () => {
  const output = (links: { variable: string; column: string }[]): AppWidget => ({
    ...newWidget('output'),
    id: 'o',
    run_id: 'r',
    filter_by: links,
    uses: links.map(link => link.variable),
  });

  it.each([
    [
      'rename keeps the column',
      { variable: 'Area', column: 'region' },
      [{ variable: 'Area', column: 'region' }],
    ],
    [
      'new question moves the column',
      { variable: 'Age', column: 'age' },
      [{ variable: 'Age', column: 'age' }],
    ],
    ['own choices drop the link', { variable: 'Region', column: undefined }, []],
  ])('%s', (_name, after, expected) => {
    const [next] = relinkControl(
      [output([{ variable: 'Region', column: 'region' }])],
      { variable: 'Region', column: 'region' },
      after
    );
    expect(next.filter_by).toEqual(expected);
    expect(next.uses).toEqual(expected.map(row => row.variable));
  });

  it('leaves outputs that did not use the control, and unchanged controls, as they are', () => {
    const widgets = [output([{ variable: 'Other', column: 'x' }])];
    expect(
      relinkControl(widgets, { variable: 'Region', column: 'a' }, { variable: 'Area', column: 'a' })
    ).toEqual(widgets);
    expect(
      relinkControl(widgets, { variable: 'Other', column: 'x' }, { variable: 'Other', column: 'x' })
    ).toBe(widgets);
  });
});
