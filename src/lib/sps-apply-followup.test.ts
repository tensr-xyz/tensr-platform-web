/**
 * TEN-158 C3: after SPSS apply the project must switch to the new version,
 * the same way Create variables and Back code do. The shell currently closes
 * Import and only reloads, so Responses stays on the file that was open.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

describe('SPSS apply switches the project version', () => {
  it('adopts the new dataset and keeps the syntax summary open', () => {
    const source = readFileSync(join(__dirname, '../components/flow/flow-app.tsx'), 'utf8');
    const start = source.indexOf('<ProjectImportDialog');
    expect(start).toBeGreaterThan(-1);
    const block = source.slice(start, start + 1400);
    expect(block).toContain('adoptProjectFile');
    expect(block).toContain('showDatasetVersionUndoToast');
    const syntaxBranch = block.slice(
      block.indexOf('fromSyntax'),
      block.indexOf('setImportOpen(false)')
    );
    expect(syntaxBranch).toContain('adoptProjectFile');
    expect(syntaxBranch).toMatch(/return;/);
  });
});
