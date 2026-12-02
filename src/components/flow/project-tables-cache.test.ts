import { QueryClient } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { invalidateDatasetTables } from '@/lib/project-query-cache';
import { loadProjectTables } from './project-tables';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
const mockFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const answer = (path: string) => {
  if (path.startsWith('/api/projects/')) {
    const id = path.includes('p2') ? 'p-table' : 'proj-table';
    return Promise.resolve({ specs: [{ spec_id: id, label: id, dataset_id: 'dA' }] });
  }
  return Promise.resolve({ specs: [{ id: `file-${path.split('/')[2]}`, label: 'File table' }] });
};

describe('loadProjectTables on the shared cache', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockFlowJson.mockImplementation(((path: string) => answer(path)) as never);
  });

  it.each([
    ['p1', 'dA', ['dA']],
    ['p2', 'dB', ['dA', 'dB']],
    ['p3', 'dC', []],
  ])('lists %s tables once however often the tab remounts', async (project, file, ids) => {
    const client = new QueryClient();
    const first = await loadProjectTables(project, file, { fileIds: ids, client });
    const second = await loadProjectTables(project, file, { fileIds: ids, client });
    expect(second).toEqual(first);
    // one project list + one file list, not two of each
    expect(mockFlowJson).toHaveBeenCalledTimes(2);
  });

  it('refetches both lists after a table write, and only for that file/project', async () => {
    const client = new QueryClient();
    await loadProjectTables('p1', 'dA', { fileIds: ['dA'], client });
    await loadProjectTables('p9', 'dZ', { fileIds: ['dZ'], client });
    mockFlowJson.mockClear();
    await invalidateDatasetTables(client, 'dA', { projectId: 'p1', listsOnly: true });
    await loadProjectTables('p1', 'dA', { fileIds: ['dA'], client });
    await loadProjectTables('p9', 'dZ', { fileIds: ['dZ'], client });
    expect(mockFlowJson).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      ['a', 'b'],
      ['b', 'a'],
    ],
    [
      ['x', 'y', 'z'],
      ['z', 'x', 'y', 'x'],
    ],
    [['only'], ['only']],
  ])('screens that race on %j and %j share one project request', async (first, second) => {
    const client = new QueryClient();
    const [one, two] = await Promise.all([
      loadProjectTables('p1', first[0], { fileIds: first, client }),
      loadProjectTables('p1', first[0], { fileIds: second, client }),
    ]);
    expect(two).toEqual(one);
    const projectReads = mockFlowJson.mock.calls.filter(call =>
      String(call[0]).startsWith('/api/projects/')
    );
    expect(projectReads).toHaveLength(1);
  });

  it('keeps the old uncached behaviour without a client', async () => {
    await loadProjectTables('p1', 'dA', { fileIds: ['dA'] });
    await loadProjectTables('p1', 'dA', { fileIds: ['dA'] });
    expect(mockFlowJson).toHaveBeenCalledTimes(4);
  });
});
