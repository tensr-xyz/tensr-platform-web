import {
  emptyOpenTextPickerLabel,
  openTextOptionsForScoring,
  scoringEmptyColumnLabel,
} from '@/lib/score-answers-open-ends';

describe('openTextOptionsForScoring', () => {
  it.each([
    {
      name: 'coffee-shaped',
      options: [
        { name: 'sat_reason', label: 'Why that score?', numeric: false },
        { name: 'region', label: 'Region', numeric: false },
        { name: 'gender', label: 'Gender', numeric: false },
        { name: 'aware_brand', label: 'Aware of Brand', numeric: false },
        { name: 'weight', label: 'Design weight', numeric: true },
      ],
      schema: [
        {
          name: 'sat_reason',
          label: 'Why that score?',
          type: 'categorical',
          measure: 'nominal',
          storage_type: 'string',
          open_end: true,
        },
        {
          name: 'region',
          label: 'Region',
          type: 'categorical',
          measure: 'nominal',
          value_labels: { '1': 'North', '2': 'South' },
        },
        {
          name: 'gender',
          label: 'Gender',
          type: 'categorical',
          measure: 'nominal',
          value_labels: { '1': 'Men', '2': 'Women' },
        },
        {
          name: 'aware_brand',
          label: 'Aware of Brand',
          type: 'categorical',
          measure: 'nominal',
          value_labels: { '0': 'No', '1': 'Yes' },
        },
        { name: 'weight', label: 'Design weight', type: 'numeric', measure: 'scale' },
      ],
      want: ['sat_reason'],
    },
    {
      name: 'metadata drops derived theme and sentiment',
      options: [
        { name: 'sat_reason', label: 'Why that score?', numeric: false },
        {
          name: 'sat_reason_themes_main',
          label: 'Why that score? themes (main theme)',
          numeric: false,
        },
        { name: 'sat_reason_sentiment', label: 'Sentiment for Why that score?', numeric: false },
        { name: 'region', label: 'Region', numeric: false },
      ],
      schema: [
        {
          name: 'sat_reason',
          label: 'Why that score?',
          type: 'text',
          measure: 'nominal',
          n_unique: 180,
        },
        {
          name: 'sat_reason_themes_main',
          label: 'Why that score? themes (main theme)',
          type: 'string',
          source_text_column: 'sat_reason',
          codeframe: { source_text_column: 'sat_reason', codes: [] },
        },
        {
          name: 'sat_reason_sentiment',
          label: 'Sentiment for Why that score?',
          type: 'string',
          source_text_column: 'sat_reason',
        },
        {
          name: 'region',
          label: 'Region',
          type: 'categorical',
          value_labels: { '1': 'North' },
        },
      ],
      want: ['sat_reason'],
    },
    {
      name: 'two open ends',
      options: [
        { name: 'oe1', label: 'First open', numeric: false },
        { name: 'oe2', label: 'Second open', numeric: false },
        { name: 'age', label: 'Age', numeric: false },
      ],
      schema: [
        { name: 'oe1', label: 'First open', type: 'text' },
        { name: 'oe2', label: 'Second open', type: 'string' },
        {
          name: 'age',
          label: 'Age',
          type: 'categorical',
          value_labels: { '1': '18-34', '2': '35+' },
        },
      ],
      want: ['oe1', 'oe2'],
    },
    {
      name: 'labels preferred over raw names',
      options: [{ name: 'q22', label: 'What would help?', numeric: false }],
      schema: [{ name: 'q22', label: 'What would help?', type: 'string' }],
      wantLabels: ['What would help?'],
    },
    {
      name: 'held-out raw _coding name stays in; plain coded name stays out',
      options: [
        { name: 'comments_coding', label: 'Any other comments?', numeric: false },
        { name: 'notes', label: 'Notes', numeric: false },
      ],
      schema: [
        { name: 'comments_coding', label: 'Any other comments?', type: 'text' },
        {
          name: 'notes',
          label: 'Notes',
          type: 'string',
          source_text_column: 'comments_coding',
          producing_operation: 'open_end_coding',
        },
      ],
      want: ['comments_coding'],
    },
    {
      name: 'raw open end labelled Codes for stays in; provenance drops a plain name',
      options: [
        { name: 'parking', label: 'Codes for parking', numeric: false },
        { name: 'notes', label: 'Notes', numeric: false },
      ],
      schema: [
        { name: 'parking', label: 'Codes for parking', type: 'text' },
        {
          name: 'notes',
          label: 'Notes',
          type: 'string',
          source_text_column: 'parking',
          producing_operation: 'open_end_coding',
        },
      ],
      want: ['parking'],
    },
    {
      name: 'held-out notes with provenance stay out; raw notes stay in',
      options: [
        { name: 'notes', label: 'Anything else?', numeric: false },
        { name: 'visit_theme', label: 'Visit theme', numeric: false },
      ],
      schema: [
        { name: 'notes', label: 'Anything else?', type: 'text' },
        {
          name: 'visit_theme',
          label: 'Visit theme',
          type: 'string',
          source_text_column: 'notes',
          first_theme_of: 'notes_codes',
        },
      ],
      want: ['notes'],
    },
    {
      name: 'raw question keeps its own codeframe',
      options: [{ name: 'why', label: 'Why that score?', numeric: false }],
      schema: [
        {
          name: 'why',
          label: 'Why that score?',
          type: 'text',
          codeframe: { source_text_column: 'why' },
        },
      ],
      want: ['why'],
    },
    {
      name: 'coffee satisfaction reason stays scorable after n_unique is stamped',
      options: [
        { name: 'sat_reason', label: 'Why did you give that satisfaction score?', numeric: false },
        { name: 'region', label: 'Region', numeric: false },
      ],
      schema: [
        {
          name: 'sat_reason',
          label: 'Why did you give that satisfaction score?',
          type: 'string',
          measure: 'nominal',
          storage_type: 'string',
          n_unique: 16,
          n_rows: 800,
        },
        {
          name: 'region',
          label: 'Region',
          type: 'categorical',
          measure: 'nominal',
          value_labels: { '1': 'North', '2': 'South' },
        },
      ],
      want: ['sat_reason'],
      wantLabels: ['Why did you give that satisfaction score?'],
    },
    {
      name: 'no open ends → empty, never Region/Gender',
      options: [
        { name: 'region', label: 'Region', numeric: false },
        { name: 'gender', label: 'Gender', numeric: false },
        { name: 'aware_x', label: 'Aware X', numeric: false },
      ],
      schema: [
        {
          name: 'region',
          label: 'Region',
          type: 'categorical',
          value_labels: { '1': 'North' },
        },
        {
          name: 'gender',
          label: 'Gender',
          type: 'categorical',
          value_labels: { '1': 'Men' },
        },
        {
          name: 'aware_x',
          label: 'Aware X',
          type: 'categorical',
          value_labels: { '0': 'No', '1': 'Yes' },
        },
      ],
      want: [],
    },
  ])('$name', ({ options, schema, want, wantLabels }) => {
    const rows = openTextOptionsForScoring(options, schema);
    if (want) {
      expect(rows.map(row => row.value)).toEqual(want);
    }
    if (wantLabels) {
      expect(rows.map(row => row.label)).toEqual(wantLabels);
    }
    for (const row of rows) {
      expect(row.label).toBeTruthy();
      expect(row.label.includes('_') && row.label === row.value).toBe(false);
    }
  });

  it('never says open a dataset when a file is in use', () => {
    expect(
      emptyOpenTextPickerLabel({
        datasetId: '11111111-1111-4111-8111-111111111111',
        hasOpenEnds: false,
      })
    ).toBe('This file has no open-ended answers');
    expect(emptyOpenTextPickerLabel({ datasetId: null, hasOpenEnds: false })).toBe(
      'Open a dataset first'
    );
  });
});

describe('scoringEmptyColumnLabel', () => {
  it('says open a dataset only when none is in use', () => {
    expect(scoringEmptyColumnLabel({})).toBe('Open a dataset first');
    expect(scoringEmptyColumnLabel({ datasetId: null })).toBe('Open a dataset first');
  });

  it('never says open a dataset when a file is in use', () => {
    expect(scoringEmptyColumnLabel({ datasetId: 'ds-1', loading: true })).toBe('Fetching columns…');
    expect(scoringEmptyColumnLabel({ datasetId: 'ds-1', hasOpenText: false })).toBe(
      'No open-text answers in this file'
    );
  });
});
