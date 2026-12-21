import {
  columnDisplay,
  defaultJoinKey,
  joinColumnSummary,
  joinDuplicateGate,
  joinKeyOptions,
  joinKeyValue,
  joinFileTitles,
  joinPreviewSummary,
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
    expect(columnDisplay({ name: 'region', label: 'Region' })).toBe('Region (region)');
    expect(columnDisplay({ name: 'Region', label: 'Region' })).toBe('Region');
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

describe('joinKeyOptions', () => {
  const left = [
    { name: 'id', label: 'Respondent ID' },
    { name: 'region', label: 'Region' },
  ];
  const right = [
    { name: 'resp_no', label: 'Response number' },
    { name: 'region', label: 'Region' },
  ];

  it('adds suggested pairs whose names differ, best first, and keeps shared names', () => {
    const options = joinKeyOptions(left, right, [
      { left: 'id', right: 'resp_no', matched: 10, share: 0.9, same_name: false },
    ]);
    expect(options.map(option => option.label)).toEqual([
      'Respondent ID (id) ↔ Response number (resp_no)',
      'Region (region)',
    ]);
  });

  it('never repeats a shared pair the server also suggested, and ignores unknown columns', () => {
    const options = joinKeyOptions(left, right, [
      { left: 'region', right: 'region', matched: 3, share: 1, same_name: true },
      { left: 'ghost', right: 'resp_no', matched: 3, share: 1, same_name: false },
    ]);
    expect(options).toHaveLength(1);
    expect(options[0].leftName).toBe('region');
  });

  it('offers the pair for other names and sizes of file', () => {
    const options = joinKeyOptions(
      [{ name: 'CaseRef' }, { name: 'age' }],
      [{ name: 'pid', label: 'Participant' }, { name: 'age' }],
      [{ left: 'CaseRef', right: 'pid', matched: 400, share: 0.5, same_name: false }]
    );
    expect(options[0]).toEqual({
      leftName: 'CaseRef',
      rightName: 'pid',
      label: 'CaseRef ↔ Participant (pid)',
    });
    expect(options.map(joinKeyValue)).toHaveLength(2);
  });
});

describe('defaultJoinKey', () => {
  const options = [
    { leftName: 'region', rightName: 'region', label: 'Region (region)' },
    { leftName: 'sat', rightName: 'sat', label: 'Overall satisfaction (sat)' },
    { leftName: 'id', rightName: 'resp_no', label: 'id ↔ resp_no' },
  ];

  it('is the best suggestion, not the first column in the list', () => {
    expect(
      defaultJoinKey(options, [
        { left: 'id', right: 'resp_no', matched: 9, share: 1, same_name: false },
      ])?.leftName
    ).toBe('id');
  });

  it('is nothing when no shared column is different on every row', () => {
    expect(defaultJoinKey(options.slice(0, 2), [])).toBeNull();
    expect(defaultJoinKey([], [])).toBeNull();
  });

  it('falls back to a column the API record marks as an id when the check could not run', () => {
    expect(defaultJoinKey(options.slice(0, 2), null)).toBeNull();
    expect(
      defaultJoinKey(
        [
          { leftName: 'region', rightName: 'region', label: 'region' },
          { leftName: 'case_key', rightName: 'case_key', label: 'case_key' },
        ],
        null,
        [
          { name: 'region', column_kind: 'raw_question' },
          { name: 'case_key', column_kind: 'id' },
        ]
      )?.leftName
    ).toBe('case_key');
    expect(
      defaultJoinKey(
        [
          { leftName: 'region', rightName: 'region', label: 'region' },
          { leftName: 'respondent_id', rightName: 'respondent_id', label: 'respondent_id' },
        ],
        null,
        [{ name: 'region' }, { name: 'respondent_id' }]
      )
    ).toBeNull();
  });
});

describe('joinDuplicateGate', () => {
  it('needs a say-so only when repeated IDs would multiply rows', () => {
    expect(joinDuplicateGate(null)).toBe('none');
    expect(joinDuplicateGate({ how: 'left' })).toBe('none');
    expect(joinDuplicateGate({ how: 'left', duplicate_key_count_right: 3 })).toBe('multiplies');
    expect(
      joinDuplicateGate({ how: 'inner', duplicate_key_count_left: 3, duplicate_key_count_right: 3 })
    ).toBe('multiplies');
  });

  it('lets repeats only in the first file through as many-to-one', () => {
    expect(joinDuplicateGate({ how: 'left', duplicate_key_count_left: 5 })).toBe('many_to_one');
    expect(joinDuplicateGate({ how: 'inner', duplicate_key_count_left: 1 })).toBe('many_to_one');
  });

  it('counts a repeat on either side when the join type is not known', () => {
    expect(joinDuplicateGate({ duplicate_key_count_left: 1 })).toBe('multiplies');
  });
});

describe('joinPreviewSummary', () => {
  it('builds a count table with muted example IDs for a wave-style left join', () => {
    const summary = joinPreviewSummary({
      how: 'left',
      row_count: 200,
      unmatched_left_count: 100,
      unmatched_right_count: 100,
      unmatched_left_keys: ['1', '2', '3', '4', '5'],
      unmatched_right_keys: ['201', '202', '203', '204', '205'],
      key_map: [{ left: 'id', right: 'resp_no' }],
      columns_only_right: ['nps'],
    });
    expect(summary.headline).toMatch(/200/);
    expect(summary.rows.map(row => row.label)).toEqual([
      'Rows in the result',
      'Unmatched on this file',
      'Unmatched on the other file',
    ]);
    expect(summary.rows.map(row => row.count)).toEqual([200, 100, 100]);
    expect(summary.rows[1].examples).toEqual(['1', '2', '3', '4', '5']);
    expect(summary.rows[2].examples).toEqual(['201', '202', '203', '204', '205']);
    expect(summary.notes.some(note => /nps/i.test(note))).toBe(true);
    expect(summary.subhead).toMatch(/id matched resp_no/i);
  });

  it('handles an inner join with no unmatched IDs and duplicate warnings', () => {
    const summary = joinPreviewSummary({
      how: 'inner',
      row_count: 40,
      unmatched_left_count: 0,
      unmatched_right_count: 0,
      duplicate_key_count_left: 2,
      duplicate_key_count_right: 3,
    });
    expect(summary.rows[0].count).toBe(40);
    expect(summary.rows.every(row => !row.examples?.length)).toBe(true);
    expect(summary.notes.some(note => /Duplicate keys/i.test(note))).toBe(true);
  });

  it('caps long example lists and keeps notes for columns only on this file', () => {
    const keys = Array.from({ length: 12 }, (_, i) => String(i + 1));
    const summary = joinPreviewSummary({
      how: 'outer',
      row_count: 500,
      unmatched_left_count: 12,
      unmatched_right_count: 0,
      unmatched_left_keys: keys,
      columns_only_left: ['trust_a', 'trust_b'],
    });
    expect(summary.rows[1].examples!.length).toBeLessThanOrEqual(6);
    expect(summary.notes.some(note => /Only on this file/i.test(note))).toBe(true);
  });
});
