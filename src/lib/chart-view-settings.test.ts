import {
  loadChartViewSettings,
  mergeChartViewSettings,
  saveChartViewSettings,
} from '@/lib/chart-view-settings';

describe('chart view settings persist', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it.each([
    [
      'run-alpha',
      {
        dataLabels: true,
        labelPosition: 'outside' as const,
        labelDecimals: 1 as const,
        annotation: 'North leads on awareness.',
      },
    ],
    [
      'table:spec-beta',
      {
        dataLabels: true,
        labelPosition: 'inside' as const,
        labelDecimals: 0 as const,
        annotation: 'Values are column %.',
      },
    ],
    [
      'run-gamma-weighted',
      {
        dataLabels: false,
        labelPosition: 'centre' as const,
        labelDecimals: 2 as const,
        annotation: 'Note for the board pack.',
        legend: false,
        sort: 'desc' as const,
        errorBars: 'ci' as const,
        trendLine: 'linear' as const,
      },
    ],
    [
      'run-delta-se',
      {
        errorBars: 'se' as const,
        trendLine: 'ma' as const,
        legend: true,
      },
    ],
    [
      'run-epsilon-off',
      {
        errorBars: 'none' as const,
        trendLine: 'none' as const,
      },
    ],
    [
      'run-zeta-axis',
      {
        secondaryY: true,
        endPointLabels: true,
        conditionalColour: 'above_mean' as const,
      },
    ],
    [
      'run-eta-traffic',
      {
        secondaryY: false,
        endPointLabels: false,
        conditionalColour: 'traffic' as const,
      },
    ],
    [
      'run-theta-axis-off',
      {
        secondaryY: false,
        endPointLabels: true,
        conditionalColour: 'none' as const,
      },
    ],
  ])('round-trips settings for key %s', (key, settings) => {
    saveChartViewSettings(key, settings);
    expect(loadChartViewSettings(key)).toEqual(settings);
    expect(loadChartViewSettings(`${key}-other`)).toBeNull();
  });

  it('lets live overrides beat stored values without dropping the rest', () => {
    const stored = {
      dataLabels: true,
      labelPosition: 'outside' as const,
      labelDecimals: 1 as const,
      annotation: 'Stored note',
      legend: true,
    };
    expect(
      mergeChartViewSettings(stored, {
        labelDecimals: 2,
        annotation: 'Live note',
      })
    ).toEqual({
      dataLabels: true,
      labelPosition: 'outside',
      labelDecimals: 2,
      annotation: 'Live note',
      legend: true,
    });
  });

  it('keys a saved table by spec id when the run id changes', async () => {
    const { chartViewSettingsKey } = await import('@/lib/chart-view-settings');
    expect(chartViewSettingsKey({ specId: 'spec-t4', runId: 'run-open-1' })).toBe('table:spec-t4');
    expect(chartViewSettingsKey({ specId: 'spec-t4', runId: 'run-save-2' })).toBe('table:spec-t4');
    expect(chartViewSettingsKey({ runId: 'run-preview-1' })).toBe('run-preview-1');
    expect(chartViewSettingsKey({})).toBeUndefined();
  });

  it('ignores empty keys and bad JSON', () => {
    expect(loadChartViewSettings('')).toBeNull();
    expect(loadChartViewSettings(null)).toBeNull();
    window.localStorage.setItem('tensr-chart-view:broken', '{not-json');
    expect(loadChartViewSettings('broken')).toBeNull();
  });
});
