import {
  getPaletteColumnContext,
  paletteColumnKindFromColumn,
  paletteColumnKindFromType,
  setPaletteColumnContext,
  subscribePaletteColumnContext,
} from './palette-column-context';

describe('palette column context', () => {
  afterEach(() => {
    setPaletteColumnContext(null);
  });

  it('maps sheet types onto suggestion kinds', () => {
    expect(paletteColumnKindFromType('numeric')).toBe('numeric');
    expect(paletteColumnKindFromType('INTEGER')).toBe('numeric');
    expect(paletteColumnKindFromType('nominal')).toBe('categorical');
    expect(paletteColumnKindFromType('text')).toBe('text');
    expect(paletteColumnKindFromType('')).toBe('unknown');
  });

  describe('kind from the whole column', () => {
    it('reads a coded question stored as a number as categorical', () => {
      // Different shapes: labelled numbers, explicit nominal measure, multi-response set.
      expect(
        paletteColumnKindFromColumn({
          type: 'numeric',
          value_labels: { '1': 'North', '2': 'South', '3': 'East', '4': 'West', '5': 'Central' },
        })
      ).toBe('categorical');
      expect(paletteColumnKindFromColumn({ type: 'numeric', measure: 'nominal' })).toBe(
        'categorical'
      );
      expect(
        paletteColumnKindFromColumn({ type: 'numeric', value_labels: { '0': 'No', '1': 'Yes' } })
      ).toBe('categorical');
      expect(paletteColumnKindFromColumn({ type: 'string', multi_response: true })).toBe(
        'categorical'
      );
      expect(paletteColumnKindFromColumn({ type: 'numeric', coded_multi: true })).toBe(
        'categorical'
      );
    });

    it('reads ordered labels or an ordinal measure as a rating', () => {
      expect(
        paletteColumnKindFromColumn({
          type: 'numeric',
          value_labels: {
            '1': 'Very dissatisfied',
            '2': 'Dissatisfied',
            '3': 'Neither',
            '4': 'Satisfied',
            '5': 'Very satisfied',
          },
        })
      ).toBe('ordinal');
      expect(paletteColumnKindFromColumn({ type: 'numeric', measure: 'ordinal' })).toBe('ordinal');
      expect(
        paletteColumnKindFromColumn({
          type: 'numeric',
          value_labels: { '1': 'Never', '2': 'Sometimes', '3': 'Often', '4': 'Always' },
        })
      ).toBe('ordinal');
    });

    it('keeps true scales numeric and open ends as text', () => {
      expect(paletteColumnKindFromColumn({ type: 'numeric' })).toBe('numeric');
      expect(paletteColumnKindFromColumn({ type: 'float', measure: 'scale' })).toBe('numeric');
      expect(paletteColumnKindFromColumn({ type: 'text', measure: 'nominal' })).toBe('text');
      expect(paletteColumnKindFromColumn({ type: 'string', n_unique: 480, n_rows: 500 })).toBe(
        'text'
      );
      expect(paletteColumnKindFromColumn({ type: 'string' })).toBe('text');
    });

    it('reads a string with few distinct values as categories', () => {
      expect(paletteColumnKindFromColumn({ type: 'string', n_unique: 4, n_rows: 300 })).toBe(
        'categorical'
      );
      expect(paletteColumnKindFromColumn({ type: 'categorical' })).toBe('categorical');
    });

    it('is unknown with no column', () => {
      expect(paletteColumnKindFromColumn(null)).toBe('unknown');
      expect(paletteColumnKindFromColumn({})).toBe('unknown');
    });
  });

  it('notifies subscribers when the focused variable changes', () => {
    const seen: string[] = [];
    const stop = subscribePaletteColumnContext(() => {
      seen.push(getPaletteColumnContext()?.label || '');
    });
    setPaletteColumnContext({ label: 'Age', kind: 'numeric' });
    setPaletteColumnContext({ label: 'Age', kind: 'numeric' });
    setPaletteColumnContext({ label: 'Region', kind: 'categorical' });
    stop();
    expect(seen).toEqual(['Age', 'Region']);
  });
});
