import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * QA 21 Dec TEN-169: the Responses grid toolbar clips and runs into the
 * Variable panel. The sheet toolbar stays on one line and hides overflow, so
 * Check data, Missing data, New variable, and the weight picker leave the bar.
 */
describe('responses sheet toolbar', () => {
  const css = readFileSync(join(process.cwd(), 'src/app/flow/flow.css'), 'utf8');

  it('wraps the Responses toolbar instead of clipping the later actions', () => {
    const block = css.match(/\.responses-sheet > \.sheet-toolbar \{[\s\S]*?\n\}/)?.[0] || '';
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(block).toMatch(/min-width:\s*0/);
    expect(block).not.toMatch(/overflow:\s*hidden/);
    const weight =
      css.match(/\.responses-sheet > \.sheet-toolbar \.tables-weight \{[\s\S]*?\n\}/)?.[0] || '';
    expect(weight).toMatch(/width:\s*auto/);
    expect(weight).toMatch(/max-width:\s*220px/);
  });

  it('wraps the Themes tools so later actions stay inside the sheet', () => {
    const block = css.match(/\.themes-tools \{[\s\S]*?\n\}/)?.[0] || '';
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(block).toMatch(/min-width:\s*0/);
  });
});
