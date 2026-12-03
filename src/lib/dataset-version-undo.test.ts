import {
  announceProjectVersionRestored,
  DATASET_VERSION_RESTORED_NOTE,
  PROJECT_VERSION_RESTORED_EVENT,
  type ProjectVersionRestoredDetail,
} from './dataset-version-undo';

describe('DATASET_VERSION_RESTORED_NOTE', () => {
  it('replaces the delete/save footer copy after Undo restores a version', () => {
    expect(DATASET_VERSION_RESTORED_NOTE).toBe('Restored the previous version.');
    expect(DATASET_VERSION_RESTORED_NOTE.toLowerCase()).not.toContain('deleted');
    expect(DATASET_VERSION_RESTORED_NOTE.toLowerCase()).not.toContain('saved as a new version');
  });
});

describe('announceProjectVersionRestored', () => {
  it.each([
    ['proj-a', 'v1'],
    ['p', 'ds_0001'],
    ['a-long-project-id', 'older-version'],
  ])('tells the shell that %s is back on %s', (projectId, datasetId) => {
    const seen: ProjectVersionRestoredDetail[] = [];
    const listener = (event: Event) =>
      seen.push((event as CustomEvent<ProjectVersionRestoredDetail>).detail);
    window.addEventListener(PROJECT_VERSION_RESTORED_EVENT, listener);
    announceProjectVersionRestored(projectId, datasetId);
    window.removeEventListener(PROJECT_VERSION_RESTORED_EVENT, listener);
    expect(seen).toEqual([{ projectId, datasetId }]);
  });

  it.each([
    ['', 'v1'],
    ['proj', ''],
  ])('says nothing without a project or a version (%p, %p)', (projectId, datasetId) => {
    const listener = jest.fn();
    window.addEventListener(PROJECT_VERSION_RESTORED_EVENT, listener);
    announceProjectVersionRestored(projectId, datasetId);
    window.removeEventListener(PROJECT_VERSION_RESTORED_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });
});
