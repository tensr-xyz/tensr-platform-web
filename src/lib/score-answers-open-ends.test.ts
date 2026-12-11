import { openTextOptionsForScoring } from '@/lib/score-answers-open-ends';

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
        { name: 'sat_reason', label: 'Why that score?', type: 'string', measure: 'nominal' },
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
});
