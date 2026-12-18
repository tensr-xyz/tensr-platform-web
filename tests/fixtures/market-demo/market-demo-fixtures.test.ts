import fs from 'fs';
import path from 'path';

/** TEN-257 C5/C6: QA 17 Dec could not find the looped file or the EN/FR pair. */
describe('market demo fixtures for TEN-257 C5 and C6', () => {
  const dir = path.join(__dirname);

  it('ships the looped cars_EN file and the French pair file', () => {
    const en = path.join(dir, 'cars_EN.sav');
    const fr = path.join(dir, 'cars_FR.sav');
    expect(fs.existsSync(en)).toBe(true);
    expect(fs.existsSync(fr)).toBe(true);
    expect(fs.statSync(en).size).toBeGreaterThan(1000);
    expect(fs.statSync(fr).size).toBeGreaterThan(1000);
    expect(fs.readFileSync(en).equals(fs.readFileSync(fr))).toBe(false);
  });
});
