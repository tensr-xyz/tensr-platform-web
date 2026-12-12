import {
  digitsFromTableSettings,
  keepListNamesC1Settings,
  normalizeProjectTableSettings,
  significanceFromTableSettings,
  tableSettingsPatchFromDigits,
  tableSettingsPatchFromSignificance,
  TABLE_SETTINGS_KEEP_LABELS,
} from './project-table-settings';

describe('project table settings (TEN-196 C1)', () => {
  it.each([
    [{ testing: { confidence: 90, show_as: 'arrows' }, decimals: { decimal_places: 0 } }, 90, 0],
    [{ testing: { confidence: 99, show_as: 'letters' }, decimals: 2 }, 99, 2],
    [{ testing: { showAs: 'off', confidence: 95 }, decimals: { decimalPlaces: 1 } }, 95, 1],
  ])('normalises varied payloads %#', (raw, confidence, places) => {
    const out = normalizeProjectTableSettings(raw);
    expect(out.testing?.confidence).toBe(confidence);
    expect(digitsFromTableSettings(out)).toBe(places);
  });

  it('maps testing into Tables significance state', () => {
    const sig = significanceFromTableSettings({
      testing: {
        show_as: 'arrows',
        confidence: 99,
        multiple_comparison: 'fdr',
        means_post_hoc: 'dunnett',
        post_hoc_control: 'Total',
      },
    });
    expect(sig).toMatchObject({
      showAs: 'arrows',
      confidence: 99,
      multipleComparison: 'fdr',
      meansPostHoc: 'dunnett',
      dunnettControl: 'Total',
      asProjectDefault: true,
    });
    expect(significanceFromTableSettings({})).toBeNull();
  });

  it('builds PATCH bodies from Tables toolbar changes', () => {
    expect(tableSettingsPatchFromDigits(2).table_settings.decimals?.decimal_places).toBe(2);
    expect(
      tableSettingsPatchFromSignificance({
        showAs: 'letters',
        confidence: 90,
        multipleComparison: 'none',
        meansPostHoc: 'tukey',
        dunnettControl: '',
        asProjectDefault: true,
      }).table_settings.testing?.confidence
    ).toBe(90);
  });

  it('requires every C1 Keep label on the save dialog list', () => {
    const parts = TABLE_SETTINGS_KEEP_LABELS.map(label => ({ label }));
    expect(keepListNamesC1Settings(parts)).toBe(true);
    expect(keepListNamesC1Settings(parts.slice(0, 3))).toBe(false);
    expect(
      keepListNamesC1Settings([
        { label: 'Study brief' },
        { label: 'Testing settings' },
        { label: 'Decimals' },
        { label: 'Table styles' },
        { label: 'Label text' },
        { label: 'Rules' },
        { label: 'Highlighted answer' },
      ])
    ).toBe(true);
  });
});
