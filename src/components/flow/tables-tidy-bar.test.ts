import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * QA 21 Dec TEN-147: the Tables toolbar clips when the agent panel is open.
 * `.tables-tidy-bar` is end-aligned and does not wrap, so "Build from a spec"
 * leaves the bar on the left. `.flow-split` then hides it.
 */
describe('tables tidy bar', () => {
  const css = readFileSync(join(process.cwd(), 'src/app/flow/flow.css'), 'utf8');

  it('wraps the Tables toolbar instead of clipping the first actions', () => {
    const block = css.match(/\.tables-tidy-bar \{[\s\S]*?\n\}/)?.[0] || '';
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(block).toMatch(/min-width:\s*0/);
  });
});
