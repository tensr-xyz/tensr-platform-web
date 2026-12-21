import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '../../..');

describe('TEN-100 C5 unused organisms', () => {
  it('deletes the old organisms and sends the collaborate link into the app', () => {
    for (const name of [
      'collaboration-panel',
      'provenance-inspector',
      'analysis-history',
      'analysis-panel',
    ]) {
      expect(fs.existsSync(path.join(root, 'src/components/organisms', name))).toBe(false);
    }
    const page = fs.readFileSync(path.join(root, 'src/app/workspace/collaborate/page.tsx'), 'utf8');
    expect(page).toContain("redirect('/flow')");
    expect(page).not.toContain('CollaborateJoin');
  });
});
