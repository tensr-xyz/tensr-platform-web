import { proportionPercent, sharePercentPoints, shareUnitOf } from './share-unit';

describe('share unit', () => {
  it('keeps percent points from 0 to 100, including values under 1', () => {
    const points = [0, 0.2, 0.6, 1, 1.5, 12.5, 50, 99.4, 100];
    for (const value of points) {
      expect(sharePercentPoints(String(value), '% of explained variance')).toBe(value);
      expect(sharePercentPoints(`${value}%`, 'Share')).toBe(value);
      expect(sharePercentPoints(String(value), '', 'percent_points')).toBe(value);
    }
  });

  it('scales a proportion only when the unit says proportion', () => {
    expect(shareUnitOf('0.6%')).toBe('percent_points');
    expect(shareUnitOf('0.6', '% of explained variance')).toBe('percent_points');
    expect(shareUnitOf('0.6', 'Share')).toBeNull();
    expect(sharePercentPoints('0.6', 'Share')).toBe(0.6);
    expect(sharePercentPoints('0.006', '', 'proportion')).toBeCloseTo(0.6);
    expect(sharePercentPoints('0.6', '', 'proportion')).toBeCloseTo(60);
    expect(proportionPercent(0.006)).toBe('0.6%');
    expect(proportionPercent(0.6)).toBe('60.0%');
    expect(proportionPercent(0.82)).toBe('82.0%');
  });
});
