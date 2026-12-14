import {
  UNWEIGHTED_CHOICE,
  buildCombinedGroupControl,
  controlsFromSelection,
  emptyPickerSelection,
  exploreConfigFromSelection,
  filterSummary,
  normalizePickerOptions,
  pickedChoiceColumns,
  pickedCountLabel,
  selectionFromControls,
  weightingSummary,
  pickedChoiceColumns,
  type PickerSelection,
} from './share-viewer-picker';

function pick(partial: Partial<PickerSelection>): PickerSelection {
  return { ...emptyPickerSelection(), ...partial };
}

const options = normalizePickerOptions({
  dataset_id: 'd1',
  filters: [
    {
      column: 'col_a',
      label: 'Store format',
      type: 'dropdown',
      option_count: 3,
      options: [
        { value: '1', label: 'Kiosk' },
        { value: '2', label: 'Mall' },
        { value: '3', label: 'Online' },
      ],
    },
    {
      column: 'col_b',
      label: 'Tenure',
      type: 'listbox',
      option_count: 20,
      options: Array.from({ length: 5 }, (_, i) => ({ value: String(i), label: `Band ${i}` })),
    },
    { column: 'col_d', label: 'Visit date', type: 'date', options: [] },
  ],
  weights: [
    { column: 'w_main', label: 'Population weight' },
    { column: 'w_alt', label: 'Sales weight' },
  ],
});

describe('normalizePickerOptions', () => {
  it('keeps labels, drops rows without a column, and defaults the type', () => {
    const parsed = normalizePickerOptions({
      filters: [
        { column: 'x', label: '', options: [{ value: 'a' }, { label: 'no value' }] },
        {},
        null,
      ],
      weights: [{ column: '' }, { column: 'w' }],
    });
    expect(parsed.filters).toHaveLength(1);
    expect(parsed.filters[0]).toMatchObject({ label: 'x', type: 'dropdown', optionCount: 1 });
    expect(parsed.filters[0].options).toEqual([{ value: 'a', label: 'a' }]);
    expect(parsed.weights).toEqual([{ column: 'w', label: 'w' }]);
  });

  it('copes with an empty or malformed body', () => {
    for (const raw of [null, undefined, 'nope', {}, { filters: 'x', weights: 4 }]) {
      expect(normalizePickerOptions(raw)).toEqual({ datasetId: null, filters: [], weights: [] });
    }
  });
});

describe('filterSummary and weightingSummary', () => {
  it('lists the first answers and counts the rest', () => {
    expect(filterSummary(options.filters[0])).toBe('3 answers · Kiosk, Mall, Online');
    expect(filterSummary(options.filters[1])).toBe(
      '20 answers · Band 0, Band 1, Band 2 and 17 more'
    );
    expect(filterSummary(options.filters[2])).toBe('Date range');
  });

  it('names every weight and Unweighted, in any count', () => {
    expect(weightingSummary(options.weights)).toBe(
      'They choose between Population weight, Sales weight and Unweighted'
    );
    expect(weightingSummary([{ column: 'w', label: 'Design weight' }])).toBe(
      'They choose between Design weight and Unweighted'
    );
    expect(weightingSummary([])).toMatch(/no weight/);
  });
});

describe('controlsFromSelection', () => {
  it('saves only the ticked filters with labels for every answer', () => {
    const controls = controlsFromSelection(
      options,
      pick({ filters: { col_a: { column: 'col_a', type: 'dropdown' } } })
    );
    expect(controls).toHaveLength(1);
    expect(controls[0]).toMatchObject({
      type: 'dropdown',
      column: 'col_a',
      label: 'Store format',
      values: ['1', '2', '3'],
      value_labels: { '1': 'Kiosk', '2': 'Mall', '3': 'Online' },
      hide_from_viewers: false,
    });
  });

  it('honours the owner choice of list box over the suggestion and keeps dates as dates', () => {
    const controls = controlsFromSelection(
      options,
      pick({
        filters: {
          col_a: { column: 'col_a', type: 'listbox' },
          col_d: { column: 'col_d', type: 'dropdown' },
        },
      })
    );
    expect(controls.map(row => row.type)).toEqual(['listbox', 'date']);
    expect(controls[1].values).toBeUndefined();
  });

  it('adds one weighting switch listing each weight plus Unweighted', () => {
    const controls = controlsFromSelection(options, pick({ weighting: true }));
    expect(controls).toHaveLength(1);
    expect(controls[0]).toMatchObject({
      type: 'weight',
      values: ['w_main', 'w_alt', UNWEIGHTED_CHOICE],
      value_labels: { w_main: 'Population weight', w_alt: 'Sales weight' },
    });
  });

  it('skips weighting when the file has no weight', () => {
    const none = normalizePickerOptions({ filters: [], weights: [] });
    expect(controlsFromSelection(none, pick({ weighting: true }))).toEqual([]);
  });

  it('keeps the id of a control that was already on the share', () => {
    const controls = controlsFromSelection(
      options,
      pick({
        filters: { col_b: { column: 'col_b', type: 'listbox' } },
        weighting: true,
      }),
      [
        { id: 'keep-1', type: 'listbox', column: 'col_b' },
        { id: 'keep-w', type: 'weight' },
      ]
    );
    expect(controls.map(row => row.id)).toEqual(['keep-1', 'keep-w']);
  });

  it('never puts a field name where a label belongs', () => {
    const controls = controlsFromSelection(
      options,
      pick({
        filters: { col_a: { column: 'col_a', type: 'dropdown' } },
        weighting: true,
      })
    );
    const labels = controls.map(row => String(row.label));
    expect(labels).toEqual(['Store format', 'Weighting']);
  });

  it('writes a variable swap from the chosen base question', () => {
    const controls = controlsFromSelection(options, pick({ variableSwapColumn: 'col_a' }));
    expect(controls).toHaveLength(1);
    expect(controls[0]).toMatchObject({
      type: 'variable',
      column: 'col_a',
      values: ['col_a', 'col_b'],
      value_labels: { col_a: 'Store format', col_b: 'Tenure' },
    });
  });

  it('marks hide_from_viewers when the owner hid a filter in view mode', () => {
    const controls = controlsFromSelection(
      options,
      pick({
        filters: {
          col_a: { column: 'col_a', type: 'dropdown', hideFromViewers: true },
        },
      })
    );
    expect(controls[0].hide_from_viewers).toBe(true);
  });
});

describe('exploreConfigFromSelection', () => {
  it('only keeps hidden columns while explore mode is on', () => {
    expect(
      exploreConfigFromSelection(pick({ exploreMode: true, exploreHiddenColumns: ['col_b', ''] }))
    ).toEqual({ explore_mode: true, explore_hidden_columns: ['col_b'] });
    expect(
      exploreConfigFromSelection(pick({ exploreMode: false, exploreHiddenColumns: ['col_b'] }))
    ).toEqual({ explore_mode: false, explore_hidden_columns: [] });
  });
});

describe('selectionFromControls', () => {
  it('reads saved controls back into picks', () => {
    const selection = selectionFromControls(
      [
        { type: 'dropdown', column: 'col_a', hide_from_viewers: true },
        { type: 'date', column: 'col_d' },
        { type: 'weight' },
        { type: 'variable', column: 'col_a' },
        { type: 'text', column: 'ignored' },
        null,
      ],
      { exploreMode: true, exploreHiddenColumns: ['col_b'] }
    );
    expect(Object.keys(selection.filters)).toEqual(['col_a', 'col_d']);
    expect(selection.filters.col_a.hideFromViewers).toBe(true);
    expect(selection.weighting).toBe(true);
    expect(selection.exploreMode).toBe(true);
    expect(selection.exploreHiddenColumns).toEqual(['col_b']);
    expect(selection.variableSwapColumn).toBe('col_a');
  });

  it('handles no saved controls', () => {
    expect(selectionFromControls(undefined)).toEqual(emptyPickerSelection());
    expect(selectionFromControls([])).toEqual(emptyPickerSelection());
  });
});

describe('pickedCountLabel', () => {
  it('counts filters and weighting together', () => {
    expect(pickedCountLabel(options, pick({}))).toBe('No filters on the link.');
    expect(
      pickedCountLabel(options, pick({ filters: { col_a: { column: 'col_a', type: 'dropdown' } } }))
    ).toBe('1 filter on the link.');
    expect(
      pickedCountLabel(
        options,
        pick({
          filters: {
            col_a: { column: 'col_a', type: 'dropdown' },
            col_b: { column: 'col_b', type: 'listbox' },
          },
          weighting: true,
        })
      )
    ).toBe('3 filters on the link.');
  });
});

describe('combined Groups control (TEN-152 C2)', () => {
  it('pickedChoiceColumns lists non-date filters currently on', () => {
    expect(
      pickedChoiceColumns(
        options,
        pick({
          filters: {
            col_a: { column: 'col_a', type: 'dropdown' },
            col_b: { column: 'col_b', type: 'listbox' },
          },
        })
      )
    ).toEqual(['col_a', 'col_b']);
  });

  it('builds market × role style options with labels and AND clauses', () => {
    const control = buildCombinedGroupControl(options, ['col_a', 'col_b']);
    expect(control).not.toBeNull();
    expect(control?.label).toBe('Groups');
    const labels = Object.values((control?.value_labels as Record<string, string>) || {});
    expect(labels.some(label => label.includes('Kiosk') && label.includes('Band'))).toBe(true);
    const filters = control?.option_filters as Record<string, { column: string }[]>;
    const first = Object.values(filters || {})[0];
    expect(first?.map(clause => clause.column).sort()).toEqual(['col_a', 'col_b']);
  });

  it('controlsFromSelection emits one Groups control instead of separate chips', () => {
    const controls = controlsFromSelection(
      options,
      pick({
        filters: {
          col_a: { column: 'col_a', type: 'dropdown' },
          col_b: { column: 'col_b', type: 'listbox' },
        },
        groupColumns: ['col_a', 'col_b'],
      })
    );
    expect(controls).toHaveLength(1);
    expect(controls[0]).toMatchObject({ type: 'dropdown', label: 'Groups' });
    expect(controls[0].option_filters).toBeTruthy();
  });

  it('selectionFromControls restores groupColumns from option_filters', () => {
    const selection = selectionFromControls([
      {
        type: 'dropdown',
        label: 'Groups',
        values: ['1|0'],
        value_labels: { '1|0': 'Kiosk Band 0' },
        option_filters: {
          '1|0': [
            { column: 'col_a', op: 'equals', value: '1' },
            { column: 'col_b', op: 'equals', value: '0' },
          ],
        },
      },
    ]);
    expect(selection.groupColumns.sort()).toEqual(['col_a', 'col_b']);
  });

  it('pickedChoiceColumns follows the options order and skips dates', () => {
    const selection = pick({
      filters: {
        col_b: { column: 'col_b', type: 'listbox' },
        col_a: { column: 'col_a', type: 'dropdown' },
        col_d: { column: 'col_d', type: 'date' },
      },
    });
    expect(pickedChoiceColumns(options, selection)).toEqual(['col_a', 'col_b']);
  });
});
