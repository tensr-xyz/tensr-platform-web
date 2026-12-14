/** TEN-150 C6: Settings → Schedules panel. */

import fs from 'node:fs';
import path from 'node:path';

describe('SettingsSchedules', () => {
  const source = fs.readFileSync(path.join(__dirname, 'schedules.tsx'), 'utf8');
  const screen = fs.readFileSync(path.join(__dirname, '../settings-screen.tsx'), 'utf8');

  it('offers cadence, republish, and mover threshold', () => {
    expect(source).toContain('SettingsSchedules');
    expect(source).toContain('/datasets/schedules');
    expect(source).toContain('/schedule');
    expect(source).toContain('On open');
    expect(source).toContain('Republish after a refresh');
    expect(source).toContain('mover_threshold_pts');
  });

  it('is wired into Settings tabs', () => {
    expect(screen).toContain("schedules: 'Schedules'");
    expect(screen).toContain('SettingsSchedules');
  });
});
