import { namedProjectFileKey, projectFileListReady } from './project-named-files';

describe('namedProjectFileKey (TEN-55)', () => {
  it.each([
    {
      name: 'one file while the project is still loading',
      ids: ['ds-a'],
      settled: false,
      key: 'ds-a',
    },
    {
      name: 'several files, unsorted and repeated',
      ids: ['z', 'a', 'z', 'm'],
      settled: false,
      key: 'a,m,z',
    },
    {
      name: 'empty ids before the project files settle',
      ids: [] as string[],
      settled: false,
      key: null,
    },
    {
      name: 'empty ids after the project files settle',
      ids: [] as string[],
      settled: true,
      key: '',
    },
    {
      name: 'blank and whitespace ids are dropped',
      ids: ['', '  ', 'keep'],
      settled: false,
      key: 'keep',
    },
    {
      name: 'workspace ready is not enough without files or a settled project',
      ids: [''],
      settled: false,
      key: null,
    },
  ])('$name', ({ ids, settled, key }) => {
    expect(namedProjectFileKey(ids, settled)).toBe(key);
    expect(projectFileListReady(ids, settled)).toBe(key !== null);
  });
});
