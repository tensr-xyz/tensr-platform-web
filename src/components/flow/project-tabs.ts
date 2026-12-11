/** Project tabs. Details is where the study brief and saved audiences live.
 * Interviews sits between Responses and Tables (TEN-298 / TEN-301 C96). */
export const PROJECT_TABS = [
  ['chat', 'Chat'],
  ['sources', 'Sources'],
  ['details', 'Details'],
  ['responses', 'Responses'],
  ['interviews', 'Interviews'],
  ['tables', 'Tables'],
  ['report', 'Report'],
  ['apps', 'Apps'],
] as const;

export type ProjectTabKey = (typeof PROJECT_TABS)[number][0];

const TAB_KEYS = new Set<string>(PROJECT_TABS.map(([key]) => key));

/** Askers only see the ask workspace (Chat). */
export function tabsForRole(
  role: string | null | undefined
): readonly (typeof PROJECT_TABS)[number][] {
  if (role === 'asker') {
    return PROJECT_TABS.filter(([key]) => key === 'chat');
  }
  // Viewers can read a project but not build apps for it.
  if (role === 'viewer') {
    return PROJECT_TABS.filter(([key]) => key !== 'apps');
  }
  return PROJECT_TABS;
}

export function isProjectTabKey(section: string): section is ProjectTabKey {
  return TAB_KEYS.has(section);
}

/** Keep a visited tab mounted so switching back paints instantly (no remount spinner). */
export function markVisitedProjectTab(visited: ReadonlySet<string>, section: string): Set<string> {
  if (!isProjectTabKey(section)) return visited as Set<string>;
  if (visited.has(section)) return visited as Set<string>;
  return new Set(visited).add(section);
}

export function visibleProjectSection(section: string): string {
  return section;
}

export function projectSectionPath(projectId: string, section: string): string {
  return `/flow/p/${projectId}/${visibleProjectSection(section)}`;
}
