import {
  columnDisplay,
  joinColumnSummary,
  joinFileTitles,
  manualJoinKey,
  noSharedColumnHint,
  sharedIdOptions,
} from './join-files';

describe('sharedIdOptions', () => {
  it('matches on the column name whatever the labels say', () => {
    expect(
      sharedIdOptions(
        [{ name: 'id' }, { name: 'q0' }, { name: 'q1' }],
        [
          { name: 'id', label: 'Respondent ID' },
          { name: 'region', label: 'Region' },
        ]
      )
    ).toEqual([{ leftName: 'id', rightName: 'id', label: 'Respondent ID (id)' }]);
    expect(
      sharedIdOptions(
        [{ name: 'CaseNo', label: 'Case' }],
        [{ name: 'caseno', label: 'Interview number' }]
      )
    ).toEqual([
      {
        leftName: 'CaseNo',
        rightName: 'caseno',
        label: 'Case (CaseNo) ↔ Interview number (caseno)',
      },
    ]);
    expect(
      sharedIdOptions([{ name: 'wave_a_id', label: 'Respondent ID' }], [{ name: 'wave_a_id' }])[0]
        .label
    ).toBe('Respondent ID (wave_a_id)');
    expect(
      sharedIdOptions(
        [{ name: 'a', label: 'Same text' }],
        [
          { name: 'b', label: 'Same text' },
          { name: 'a', label: 'Other' },
        ]
      )[0].rightName
    ).toBe('a');
  });

  it('does not match a name in one file against a label in the other', () => {
    expect(
      sharedIdOptions([{ name: 'id', label: 'Respondent' }], [{ name: 'rid', label: 'id' }])
    ).toEqual([]);
  });

  it('pairs leftover columns whose labels read the same when the names differ', () => {
    expect(
      sharedIdOptions(
        [
          { name: 'resp_id', label: 'Respondent ID' },
          { name: 'age', label: 'Age of respondent' },
        ],
        [
          { name: 'id', label: 'Respondent ID' },
          { name: 'age', label: 'Age of respondent' },
        ]
      )
    ).toEqual([
      { leftName: 'age', rightName: 'age', label: 'Age of respondent (age)' },
      {
        leftName: 'resp_id',
        rightName: 'id',
        label: 'Respondent ID (resp_id) ↔ Respondent ID (id)',
      },
    ]);
  });

  it('shows a bare name when there is no label', () => {
    const options = sharedIdOptions(
      [{ name: 'case_id' }, { name: 'score' }],
      [{ name: 'case_id' }, { name: 'score' }]
    );
    expect(options.map(option => option.label)).toEqual(['case_id', 'score']);
  });
});

describe('columnDisplay', () => {
  it('reads the same on both sides: label with the name in brackets', () => {
    expect(columnDisplay({ name: 'id', label: 'Respondent ID' })).toBe('Respondent ID (id)');
    expect(columnDisplay({ name: 'q0' })).toBe('q0');
    expect(columnDisplay({ name: 'Region', label: 'region' })).toBe('Region');
    expect(columnDisplay({ name: 'sat', label: ' Overall satisfaction ' })).toBe(
      'Overall satisfaction (sat)'
    );
  });
});

describe('joinFileTitles', () => {
  it('gives two versions of one upload different titles', () => {
    const titles = joinFileTitles([
      { dataset_id: 'a', original_filename: 'tracker.sav' },
      {
        dataset_id: 'b',
        original_filename: 'tracker.sav',
        parent_dataset_id: 'a',
        lineage_label: 'create variables',
        created_at: '2026-12-03T15:19:10',
      },
    ] as never);
    expect(titles[0]).toBe('tracker.sav');
    expect(titles[1]).toMatch(/^Create variables · 3 Dec 15:19/);
  });

  it('stamps same-named copies and numbers any that still collide', () => {
    const copy = (id: string, at?: string) => ({
      dataset_id: id,
      original_filename: 'wave.sav',
      parent_dataset_id: 'root',
      lineage_label: 'weighted',
      created_at: at,
    });
    const titles = joinFileTitles([
      copy('1', '2026-12-02T10:00:00'),
      copy('2', '2026-12-02T11:30:00'),
      copy('3'),
      copy('4'),
    ] as never);
    expect(new Set(titles).size).toBe(4);
  });

  it('leaves unique names alone', () => {
    expect(
      joinFileTitles([
        { dataset_id: 'a', original_filename: 'a.sav' },
        { dataset_id: 'b', original_filename: 'b.sav' },
      ] as never)
    ).toEqual(['a.sav', 'b.sav']);
  });
});

describe('joinColumnSummary', () => {
  it('names the first labels and counts the rest, using labels not codes', () => {
    expect(
      joinColumnSummary([
        { name: 'q1', label: 'Respondent ID' },
        { name: 'q2', label: 'Age band' },
        { name: 'q3', label: 'Region' },
        { name: 'q4', label: 'Brand' },
        { name: 'q5', label: 'Spend' },
      ])
    ).toBe('Respondent ID, Age band, Region and 2 more');
  });

  it('reads short lists in plain words and falls back to the name with no label', () => {
    expect(joinColumnSummary([{ name: 'id' }])).toBe('id');
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'Region' },
      ])
    ).toBe('Age and Region');
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'Region' },
        { name: 'c', label: 'Brand' },
      ])
    ).toBe('Age, Region and Brand');
  });

  it('ignores repeated labels and handles an empty file', () => {
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'age' },
      ])
    ).toBe('Age');
    expect(joinColumnSummary([])).toBe('no columns');
  });
});

describe('noSharedColumnHint', () => {
  it('names both files and what each offers, then says how to pick one', () => {
    const hint = noSharedColumnHint(
      'Wave 1',
      'Wave 2 export',
      [
        { name: 'a', label: 'Respondent ID' },
        { name: 'b', label: 'Age' },
      ],
      [{ name: 'x', label: 'Response number' }]
    );
    expect(hint.title).toBe('No column is shared by both files');
    expect(hint.detail).toContain('Wave 1 has Respondent ID and Age.');
    expect(hint.detail).toContain('Wave 2 export has Response number.');
    expect(hint.action).toMatch(/Pick the column/);
    expect(hint.detail).not.toMatch(/\b[ab]\b,|\bx\b\./);
  });
});

describe('manualJoinKey', () => {
  const left = [
    { name: 'resp', label: 'Respondent ID' },
    { name: 'age', label: 'Age band' },
  ];
  const right = [
    { name: 'rid', label: 'Response number' },
    { name: 'age2', label: 'Age band' },
  ];

  it('pairs a column from each file and labels the pair', () => {
    expect(manualJoinKey(left, right, 'resp', 'rid')).toEqual({
      leftName: 'resp',
      rightName: 'rid',
      label: 'Respondent ID (resp) ↔ Response number (rid)',
    });
    expect(manualJoinKey(left, right, 'age', 'age2')?.label).toBe(
      'Age band (age) ↔ Age band (age2)'
    );
  });

  it('needs a real column on both sides', () => {
    expect(manualJoinKey(left, right, '', 'rid')).toBeNull();
    expect(manualJoinKey(left, right, 'resp', 'missing')).toBeNull();
    expect(manualJoinKey([], [], 'resp', 'rid')).toBeNull();
  });
});
