import {
  PROJECT_TABS,
  isProjectTabKey,
  markVisitedProjectTab,
  projectSectionPath,
  tabsForRole,
  visibleProjectSection,
} from './project-tabs';

describe('project tabs', () => {
  it('shows Chat, Sources, Details, Responses, Interviews, Tables, Report and Apps', () => {
    expect(PROJECT_TABS.map(([, label]) => label)).toEqual([
      'Chat',
      'Sources',
      'Details',
      'Responses',
      'Interviews',
      'Tables',
      'Report',
      'Apps',
    ]);
  });

  it('places Interviews between Responses and Tables (TEN-301 C96 / TEN-298)', () => {
    const keys = PROJECT_TABS.map(([key]) => key);
    expect(keys.indexOf('interviews')).toBe(keys.indexOf('responses') + 1);
    expect(keys.indexOf('tables')).toBe(keys.indexOf('interviews') + 1);
    expect(projectSectionPath('study-1', 'interviews')).toBe('/flow/p/study-1/interviews');
  });

  it('opens Details on the details page', () => {
    expect(visibleProjectSection('details')).toBe('details');
    expect(projectSectionPath('study-1', 'details')).toBe('/flow/p/study-1/details');
    expect(projectSectionPath('study-1', 'tables')).toBe('/flow/p/study-1/tables');
  });

  it('limits an Asker to Chat only', () => {
    expect(tabsForRole('asker').map(([key]) => key)).toEqual(['chat']);
    for (const role of ['owner', 'editor', 'viewer', null, undefined, 'asker']) {
      const labels = tabsForRole(role).map(([, label]) => label.toLowerCase());
      expect(labels.some(label => label.includes('asker'))).toBe(false);
    }
  });

  it('tracks visited tabs without remounting on a repeat visit', () => {
    expect(isProjectTabKey('report')).toBe(true);
    expect(isProjectTabKey('asker-questions')).toBe(false);
    expect(isProjectTabKey('interviews')).toBe(true);
    const first = markVisitedProjectTab(new Set(), 'chat');
    expect([...first]).toEqual(['chat']);
    const second = markVisitedProjectTab(first, 'report');
    expect([...second].sort()).toEqual(['chat', 'report']);
    // Chat → Report mounts Report on that same visit, not after a blank paint (TEN-287).
    expect(markVisitedProjectTab(first, 'report').has('report')).toBe(true);
    expect(markVisitedProjectTab(second, 'report')).toBe(second);
    const withInterviews = markVisitedProjectTab(second, 'interviews');
    expect([...withInterviews].sort()).toEqual(['chat', 'interviews', 'report']);
  });
});
