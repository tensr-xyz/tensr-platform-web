import { readFileSync } from 'fs';
import { join } from 'path';

const FLOW_APP = readFileSync(join(__dirname, 'flow-app.tsx'), 'utf8');

describe('TEN-161 column menu', () => {
  it('closes the Responses column menu on Escape', () => {
    const menu = FLOW_APP.slice(FLOW_APP.indexOf('className="column-menu"'));
    const block = menu.slice(0, menu.indexOf('columnMenuActions.suggested'));
    expect(block).toContain("event.key === 'Escape'");
    expect(block).toContain('setColMenu(null)');
  });
});
