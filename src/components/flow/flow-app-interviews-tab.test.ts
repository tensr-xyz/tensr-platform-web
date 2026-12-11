/**
 * TEN-301 C96: Interviews is a real project tab (between Responses and Tables).
 * QA 11 Dec: /interviews highlighted Sources and was only reachable by URL.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PROJECT_TABS } from './project-tabs';

const FLOW_APP = readFileSync(join(__dirname, 'flow-app.tsx'), 'utf8');

describe('FlowApp Interviews tab wiring (TEN-301 C96)', () => {
  it('lists Interviews in PROJECT_TABS between Responses and Tables', () => {
    const keys = PROJECT_TABS.map(([key]) => key);
    expect(keys).toContain('interviews');
    expect(keys.indexOf('interviews')).toBe(keys.indexOf('responses') + 1);
    expect(keys.indexOf('tables')).toBe(keys.indexOf('interviews') + 1);
  });

  it('mounts Interviews as its own tab pane, not under Sources', () => {
    expect(FLOW_APP).toContain("visitedTabs.has('interviews')");
    expect(FLOW_APP).toContain('data-project-tab="interviews"');
    expect(FLOW_APP).toContain("hidden={page !== 'interviews'}");
    expect(FLOW_APP).not.toMatch(
      /data-active=\{page === key \|\| \(key === 'sources' && section === 'interviews'\)\}/
    );
    expect(FLOW_APP).toMatch(/data-active=\{page === key\}/);
  });
});
