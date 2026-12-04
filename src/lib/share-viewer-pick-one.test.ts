import {
  filterClausesFromSelections,
  filterRefFromSelections,
  isInlinePickControl,
  normalizeControl,
  normalizeControls,
  publicControl,
  sliderIndexForPick,
  sliderStops,
  viewerControlChipText,
} from './share-viewer-controls';
import {
  choiceStyleOf,
  controlsFromSelection,
  normalizePickerOptions,
  selectionFromControls,
} from './share-viewer-picker';

describe('buttons, tabs and slider controls', () => {
  it.each([
    ['buttons', 'buttons'],
    ['Button-Group', 'buttons'],
    ['radio', 'buttons'],
    ['tabs', 'tabs'],
    ['tab_bar', 'tabs'],
    ['slider', 'slider'],
    ['step_slider', 'slider'],
  ])('reads %s as %s and keeps it single-pick', (kind, expected) => {
    const control = normalizeControl({ type: kind, column: 'wave', values: ['1', '2', '3'] });
    expect(control?.type).toBe(expected);
    expect(control?.multi).toBe(false);
    expect(control?.values).toEqual(['1', '2', '3']);
    expect(isInlinePickControl(control!.type)).toBe(true);
  });

  it('drops a pick-one control that has no column', () => {
    expect(normalizeControl({ type: 'tabs', values: ['a'] })).toBeNull();
  });

  it.each([
    ['buttons', 'north', 'region'],
    ['tabs', '2023', 'year'],
    ['slider', 'mid', 'band'],
  ])('%s filter on the one answer picked', (type, pick, column) => {
    const controls = normalizeControls([
      { id: 'c', type, column, values: [pick, 'other', 'more'] },
    ]);
    expect(filterRefFromSelections(controls, { c: pick })).toEqual({
      combine: 'and',
      filters: [{ column, op: 'equals', value: pick }],
    });
    expect(filterClausesFromSelections(controls, { c: ['other', pick] })).toEqual([
      { column, op: 'equals', value: 'other' },
    ]);
  });

  it.each(['buttons', 'tabs', 'slider'])('%s on All, empty or unlisted adds no filter', type => {
    const controls = normalizeControls([{ id: 'c', type, column: 'g', values: ['a', 'b'] }]);
    for (const pick of ['(All)', '', undefined, [], 'zzz']) {
      expect(filterRefFromSelections(controls, { c: pick })).toBeNull();
    }
  });

  it('slider stops start at All and keep the author order', () => {
    const control = publicControl(
      normalizeControl({
        type: 'slider',
        column: 'yr',
        all_label: '(Every year)',
        values: ['2024', '2022', '2023'],
        value_labels: { '2024': 'Latest' },
      })!
    );
    const stops = sliderStops(control);
    expect(stops.map(stop => stop.label)).toEqual(['Every year', 'Latest', '2022', '2023']);
    expect(sliderIndexForPick(control, undefined)).toBe(0);
    expect(sliderIndexForPick(control, '2022')).toBe(2);
    expect(sliderIndexForPick(control, ['2023'])).toBe(3);
    expect(sliderIndexForPick(control, 'nope')).toBe(0);
  });

  it('reads the chip text from the answer label', () => {
    const control = publicControl(
      normalizeControl({
        type: 'tabs',
        column: 'm',
        label: 'Market',
        values: ['uk', 'fr'],
        value_labels: { uk: 'United Kingdom' },
      })!
    );
    expect(viewerControlChipText(control, 'uk')).toEqual({
      text: 'Market: United Kingdom',
      active: true,
    });
    expect(viewerControlChipText(control, undefined).active).toBe(false);
  });
});

describe('author picks a style for each filter', () => {
  const options = normalizePickerOptions({
    filters: [
      {
        column: 'region',
        label: 'Region',
        type: 'dropdown',
        options: [
          { value: 'N', label: 'North' },
          { value: 'S', label: 'South' },
        ],
      },
      {
        column: 'wave',
        label: 'Wave',
        type: 'tabs',
        options: [{ value: '1', label: 'W1' }],
      },
    ],
  });

  it.each(['dropdown', 'listbox', 'buttons', 'tabs', 'slider'] as const)(
    'saves the %s style on the control and reads it back',
    style => {
      const controls = controlsFromSelection(options, {
        filters: { region: { column: 'region', type: style } },
        weighting: false,
      });
      expect(controls).toHaveLength(1);
      expect(controls[0].type).toBe(style);
      expect(controls[0].values).toEqual(['N', 'S']);
      expect(selectionFromControls(controls).filters.region.type).toBe(style);
    }
  );

  it('falls back to a drop-down for a style it does not know', () => {
    expect(choiceStyleOf('carousel')).toBe('dropdown');
    expect(choiceStyleOf(undefined)).toBe('dropdown');
    expect(options.filters[1].type).toBe('tabs');
  });
});
