/** TEN-150 C3: Question settings offers Treat as wave in tests. */

import fs from 'node:fs';
import path from 'node:path';

describe('TEN-150 C3 treat as wave UI', () => {
  const drawer = fs.readFileSync(path.join(__dirname, 'question-settings-drawer.tsx'), 'utf8');

  it('wires Treat as wave in tests into Question settings', () => {
    expect(drawer).toContain('Treat as wave in tests');
    expect(drawer.replace(/\s+/g, ' ')).toContain(
      'Tables that banner by this question compare each wave to the previous one, with arrows for significant changes.'
    );
    expect(drawer).toContain('/treat-as-wave');
    expect(drawer).toContain("method: 'PUT'");
  });
});
