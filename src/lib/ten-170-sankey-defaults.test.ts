import { defaultSankeyColumns, type ChartMetadata } from './chart-builder-columns';

const coffee = [
  { id: 'resp_id', header: 'Respondent ID' },
  { id: 'region', header: 'Region' },
  { id: 'gender', header: 'Gender' },
  { id: 'age_band', header: 'Age band' },
  { id: 'aware_brewco', header: 'Have you heard of Brew & Co?' },
  { id: 'usage_brewco', header: 'How often do you visit Brew & Co?' },
  { id: 'sat_brewco', header: 'How satisfied are you with Brew & Co overall?' },
  { id: 'trust_brewco', header: 'Brew & Co is a brand I trust' },
  { id: 'nps_brewco', header: 'How likely are you to recommend Brew & Co to a friend? (0-10)' },
  { id: 'value_for_money', header: 'Coffee shops near me are good value for money' },
  { id: 'spend_month', header: 'Monthly spend on coffee out of home (GBP)' },
  { id: 'sat_reason', header: 'Why did you give that satisfaction score?' },
  { id: 'design_weight', header: 'Design weight' },
];

const coffeeMeta: ChartMetadata = {
  active_weight_column: 'design_weight',
  weight_columns: ['design_weight'],
  columns: [
    { name: 'resp_id', label: 'Respondent ID', n_unique: 800, missing_count: 0 },
    {
      name: 'region',
      label: 'Region',
      n_unique: 5,
      missing_count: 0,
      value_labels: { '1': 'North', '2': 'Midlands', '3': 'South', '4': 'London', '5': 'Scotland' },
    },
    {
      name: 'gender',
      label: 'Gender',
      n_unique: 2,
      missing_count: 0,
      value_labels: { '1': 'Male', '2': 'Female' },
    },
    {
      name: 'age_band',
      label: 'Age band',
      n_unique: 3,
      missing_count: 0,
      value_labels: { '1': '18-34', '2': '35-54', '3': '55+' },
    },
    {
      name: 'aware_brewco',
      label: 'Have you heard of Brew & Co?',
      n_unique: 2,
      missing_count: 0,
      value_labels: { '0': 'No', '1': 'Yes' },
    },
    {
      name: 'usage_brewco',
      label: 'How often do you visit Brew & Co?',
      n_unique: 5,
      missing_count: 197,
      value_labels: {
        '1': 'Never',
        '2': 'Less than monthly',
        '3': 'Monthly',
        '4': 'Weekly',
        '5': 'Daily',
      },
    },
    {
      name: 'sat_brewco',
      label: 'How satisfied are you with Brew & Co overall?',
      n_unique: 5,
      missing_count: 300,
      value_labels: {
        '1': 'Very dissatisfied',
        '2': 'Dissatisfied',
        '3': 'Neither',
        '4': 'Satisfied',
        '5': 'Very satisfied',
      },
    },
    {
      name: 'trust_brewco',
      label: 'Brew & Co is a brand I trust',
      n_unique: 5,
      missing_count: 197,
      value_labels: { '1': 'Strongly disagree', '5': 'Strongly agree' },
    },
    { name: 'nps_brewco', label: 'Recommend', n_unique: 11, missing_count: 300 },
    {
      name: 'value_for_money',
      label: 'Value for money',
      n_unique: 5,
      missing_count: 0,
      value_labels: { '1': 'Very poor', '5': 'Excellent' },
    },
    { name: 'spend_month', label: 'Monthly spend', n_unique: 757, missing_count: 0 },
    { name: 'sat_reason', label: 'Why that score?', n_unique: 17, missing_count: 0 },
    {
      name: 'design_weight',
      label: 'Design weight',
      n_unique: 30,
      missing_count: 0,
      role: 'weight',
    },
  ],
};

describe('TEN-170 Sankey defaults', () => {
  it('starts Coffee on visit frequency to satisfaction, not Region to Gender', () => {
    expect(defaultSankeyColumns(coffee, coffeeMeta, 800)).toEqual({
      x: 'usage_brewco',
      y: 'sat_brewco',
    });
  });

  it('does not start on the first two demographics when a routed pair exists', () => {
    const picked = defaultSankeyColumns(coffee, coffeeMeta, 800);
    expect(picked.x).not.toBe('region');
    expect(picked.y).not.toBe('gender');
  });

  it('keeps the first two columns when nothing says which questions were asked', () => {
    expect(
      defaultSankeyColumns(
        [
          { id: 'region', header: 'Region' },
          { id: 'job', header: 'Job' },
        ],
        null,
        undefined
      )
    ).toEqual({ x: 'region', y: 'job' });
  });
});
