import {
  currentVersionId,
  currentVersionRow,
  projectScopedVersionId,
  versionRowId,
  withCurrentVersion,
  waveEntries,
  type VersionRow,
} from './current-version';

const row = (id: string, extra: Partial<VersionRow> = {}): VersionRow => ({
  dataset_id: id,
  ...extra,
});

describe('currentVersionId', () => {
  it.each([
    ['the project active id when it is listed', 'b', [row('a'), row('b')], 'b'],
    ['the project active id before the list has it', 'new', [row('a'), row('b')], 'new'],
    ['the first file when the project names none', '', [row('a'), row('b')], 'a'],
    ['nothing when there is no file', undefined, [], ''],
  ])('reads %s', (_name, active, files, expected) => {
    expect(currentVersionId(active as string | undefined, files)).toBe(expected);
  });
});

describe('projectScopedVersionId (TEN-155 C1)', () => {
  it.each([
    {
      name: 'drops Coffee leftover chosen on FT file list',
      chosen: 'ds-coffee',
      files: [row('ds-ft-prepared'), row('ds-ft-upload')],
      active: 'ds-ft-prepared',
      expected: 'ds-ft-prepared',
    },
    {
      name: 'keeps a chosen id that belongs to this project',
      chosen: 'ds-ft-upload',
      files: [row('ds-ft-prepared'), row('ds-ft-upload')],
      active: 'ds-ft-prepared',
      expected: 'ds-ft-upload',
    },
    {
      name: 'keeps just-saved active before the list has it',
      chosen: 'ds-coffee',
      files: [row('ds-ft-upload')],
      active: 'ds-ft-just-saved',
      expected: 'ds-ft-just-saved',
    },
    {
      name: 'uses active when chosen is empty',
      chosen: '',
      files: [row('ds-a'), row('ds-b')],
      active: 'ds-b',
      expected: 'ds-b',
    },
    {
      name: 'first file when neither chosen nor active',
      chosen: 'ds-other-project',
      files: [row('ds-a'), row('ds-b')],
      active: '',
      expected: 'ds-a',
    },
  ])('$name', ({ chosen, files, active, expected }) => {
    expect(projectScopedVersionId(chosen, files, active)).toBe(expected);
  });
});

describe('currentVersionRow', () => {
  it('never falls back to another file while the new version is still loading', () => {
    const files = [row('old-weighted'), row('other')];
    const found = currentVersionRow('just-saved', files);
    expect(found && versionRowId(found)).toBe('just-saved');
  });

  it('returns the listed row when it is there', () => {
    const files = [row('a', { updated_at: '1' }), row('b', { updated_at: '2' })];
    expect(currentVersionRow('b', files)).toBe(files[1]);
  });

  it('is undefined with nothing to show', () => {
    expect(currentVersionRow('', [])).toBeUndefined();
  });
});

describe('waveEntries', () => {
  it('folds versions of one file into one wave, showing the current one', () => {
    const files = [
      row('up', { origin_dataset_id: 'up', updated_at: '2026-11-25' }),
      row('weighted', {
        origin_dataset_id: 'up',
        parent_dataset_id: 'up',
        updated_at: '2026-12-02',
      }),
      row('edited', {
        origin_dataset_id: 'up',
        parent_dataset_id: 'weighted',
        updated_at: '2026-12-03',
      }),
    ];
    // After Undo the project points back at the weighted version; the edit adds no wave.
    expect(waveEntries(files, 'weighted').map(versionRowId)).toEqual(['weighted']);
    expect(waveEntries(files, 'edited').map(versionRowId)).toEqual(['edited']);
  });

  it('shows the newest version of a wave that is not current', () => {
    const files = [
      row('w1', { origin_dataset_id: 'w1', updated_at: '1' }),
      row('w1b', { origin_dataset_id: 'w1', parent_dataset_id: 'w1', updated_at: '3' }),
      row('w2', { origin_dataset_id: 'w2', updated_at: '2' }),
    ];
    expect(waveEntries(files, 'w2').map(versionRowId)).toEqual(['w1b', 'w2']);
  });

  it('keeps a stack as its own wave and follows parents when a row has no origin', () => {
    const files = [
      row('a'),
      row('b'),
      row('stack', { origin_dataset_id: 'stack', parent_dataset_id: 'a' }),
      row('child-of-b', { parent_dataset_id: 'b', updated_at: '9' }),
    ];
    expect(waveEntries(files, '').map(versionRowId)).toEqual(['a', 'child-of-b', 'stack']);
  });

  it('handles an empty list', () => {
    expect(waveEntries([], 'x')).toEqual([]);
  });
});

describe('withCurrentVersion', () => {
  const projects = [
    { id: 'p1', active_dataset_id: 'raked' },
    { id: 'p2', active_dataset_id: 'other' },
    { id: 'p3' },
  ];

  it.each([
    ['moves the named project back to an earlier version', 'p1', 'before', 'before'],
    ['sets a version on a project that had none', 'p3', 'first', 'first'],
    ['trims the id it is given', 'p2', '  older  ', 'older'],
  ])('%s', (_name, projectId, datasetId, expected) => {
    const next = withCurrentVersion(projects, projectId, datasetId);
    expect(next.find(item => item.id === projectId)?.active_dataset_id).toBe(expected);
    // No other project moves.
    for (const item of projects.filter(item => item.id !== projectId)) {
      expect(next.find(entry => entry.id === item.id)).toBe(item);
    }
  });

  it.each([
    ['the version is already current', 'p1', 'raked'],
    ['the project is not in the list', 'nope', 'before'],
    ['no version is given', 'p1', '  '],
    ['no project is given', '', 'before'],
  ])('returns the same list when %s', (_name, projectId, datasetId) => {
    expect(withCurrentVersion(projects, projectId, datasetId)).toBe(projects);
  });
});
