import { QueryClient } from '@tanstack/react-query';
import {
  getFreshQueryData,
  invalidateAfterAgentTurn,
  invalidateDatasetColumnReads,
  invalidateDatasetColumns,
  invalidateDatasetTables,
  invalidateDatasetSheetPages,
  invalidateProjectData,
  invalidateProjectOutputs,
  invalidateProjectOverview,
  invalidateProjectSessions,
  invalidateReportDocument,
  invalidateReportPage,
  matchesProjectId,
  PROJECT_STALE_MS,
  projectQueryKeys,
} from './project-query-cache';

describe('projectQueryKeys', () => {
  it('nests every key under the shared root', () => {
    expect(projectQueryKeys.detail('p1')[0]).toBe('project-data');
    expect(projectQueryKeys.columns('d1')).toEqual(['project-data', 'columns', 'd1']);
    expect(projectQueryKeys.overview('p1', 'a,b')).toEqual([
      'project-data',
      'overview',
      'p1',
      'a,b',
    ]);
    expect(projectQueryKeys.pageTable('d1', 'page-2', 'spec-9')).toEqual([
      'project-data',
      'pageTable',
      'd1',
      'page-2',
      'spec-9',
    ]);
  });

  it('uses the stale windows from the ticket', () => {
    expect(PROJECT_STALE_MS.meta).toBe(60_000);
    expect(PROJECT_STALE_MS.columns).toBe(60_000);
    expect(PROJECT_STALE_MS.tables).toBe(60_000);
    expect(PROJECT_STALE_MS.report).toBe(10_000);
    expect(PROJECT_STALE_MS.page).toBe(60_000);
    expect(PROJECT_STALE_MS.details).toBe(60_000);
    expect(PROJECT_STALE_MS.outputs).toBe(30_000);
    expect(PROJECT_STALE_MS.session).toBe(Number.POSITIVE_INFINITY);
  });

  it('keys Details tab reads under the shared root', () => {
    expect(projectQueryKeys.contextDocs('p1')).toEqual(['project-data', 'contextDocs', 'p1']);
    expect(projectQueryKeys.members('p1')).toEqual(['project-data', 'members', 'p1']);
    expect(projectQueryKeys.askerLog('p1')).toEqual(['project-data', 'askerLog', 'p1']);
    expect(projectQueryKeys.me()).toEqual(['project-data', 'me']);
    expect(projectQueryKeys.preview('d1')).toEqual(['project-data', 'preview', 'd1']);
    expect(projectQueryKeys.audiences('d1')).toEqual(['project-data', 'audiences', 'd1']);
    expect(projectQueryKeys.detail('p1')).toEqual(['project-data', 'detail', 'p1']);
    expect(projectQueryKeys.datasets('p1')).toEqual(['project-data', 'datasets', 'p1']);
    expect(projectQueryKeys.workspaceDatasets()).toEqual(['project-data', 'workspaceDatasets']);
  });

  it('keys Outputs and Responses sheet pages under the shared root', () => {
    expect(projectQueryKeys.outputs('study-a')).toEqual(['project-data', 'outputs', 'study-a', '']);
    expect(projectQueryKeys.outputs('study-b', 'ds-1,ds-2')).toEqual([
      'project-data',
      'outputs',
      'study-b',
      'ds-1,ds-2',
    ]);
    expect(projectQueryKeys.sheetPage('wave-1', '0:50:[]')).toEqual([
      'project-data',
      'sheetPage',
      'wave-1',
      '0:50:[]',
    ]);
    expect(projectQueryKeys.sheetPage('wave-2', '100:50:[{"op":"eq"}]')).toEqual([
      'project-data',
      'sheetPage',
      'wave-2',
      '100:50:[{"op":"eq"}]',
    ]);
  });

  it('matches a project id anywhere in the key', () => {
    expect(matchesProjectId(projectQueryKeys.sessions('study'), 'study')).toBe(true);
    expect(matchesProjectId(projectQueryKeys.columns('ds'), 'study')).toBe(false);
    expect(matchesProjectId(projectQueryKeys.outputs('study', 'a,b'), 'study')).toBe(true);
  });
});

describe('project query invalidation', () => {
  function seed(client: QueryClient) {
    client.setQueryData(projectQueryKeys.detail('p1'), { id: 'p1' });
    client.setQueryData(projectQueryKeys.sessions('p1'), [{ session_id: 's1' }]);
    client.setQueryData(projectQueryKeys.overview('p1', 'd1'), { ok: true });
    client.setQueryData(projectQueryKeys.overview('p2', 'd9'), { ok: true });
    client.setQueryData(projectQueryKeys.columns('d1'), { columns: [] });
    client.setQueryData(projectQueryKeys.reportDocument('d1'), { document: null });
    client.setQueryData(projectQueryKeys.pageTable('d1', 'page-a', 'spec-1'), { rows: [] });
    client.setQueryData(projectQueryKeys.pageTable('d1', 'page-b', 'spec-2'), { rows: [] });
    client.setQueryData(projectQueryKeys.tableBook('d1', 'spec-1'), { ok: true });
    client.setQueryData(projectQueryKeys.outputs('p1', 'd1'), { runs: [] });
    client.setQueryData(projectQueryKeys.outputs('p1', 'd1,d2'), { runs: [] });
    client.setQueryData(projectQueryKeys.outputs('p2', 'd9'), { runs: [] });
    client.setQueryData(projectQueryKeys.sheetPage('d1', '0:50:[]'), { rows: [] });
    client.setQueryData(projectQueryKeys.sheetPage('d1', '50:50:[]'), { rows: [] });
    client.setQueryData(projectQueryKeys.sheetPage('d2', '0:50:[]'), { rows: [] });
  }

  it('invalidates one project and its listed datasets only', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateProjectData(client, 'p1', ['d1']);
    expect(client.getQueryState(projectQueryKeys.detail('p1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.sessions('p1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.columns('d1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.reportDocument('d1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.sheetPage('d1', '0:50:[]'))?.isInvalidated).toBe(
      true
    );
    expect(
      client.getQueryState(projectQueryKeys.sheetPage('d2', '0:50:[]'))?.isInvalidated
    ).toBeFalsy();
    expect(client.getQueryState(projectQueryKeys.overview('p2', 'd9'))?.isInvalidated).toBeFalsy();
  });

  it('invalidates a report document without touching other projects', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateReportDocument(client, 'd1');
    expect(client.getQueryState(projectQueryKeys.reportDocument('d1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.sessions('p1'))?.isInvalidated).toBeFalsy();
  });

  it('invalidates one presentation page only', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateReportPage(client, 'd1', 'page-a');
    expect(
      client.getQueryState(projectQueryKeys.pageTable('d1', 'page-a', 'spec-1'))?.isInvalidated
    ).toBe(true);
    expect(
      client.getQueryState(projectQueryKeys.pageTable('d1', 'page-b', 'spec-2'))?.isInvalidated
    ).toBeFalsy();
  });

  it('invalidates overview and sessions by project id', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateProjectOverview(client, 'p1');
    await invalidateProjectSessions(client, 'p1');
    await invalidateDatasetColumns(client, 'd1');
    expect(client.getQueryState(projectQueryKeys.overview('p1', 'd1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.overview('p2', 'd9'))?.isInvalidated).toBeFalsy();
    expect(client.getQueryState(projectQueryKeys.sessions('p1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.columns('d1'))?.isInvalidated).toBe(true);
  });

  it('invalidates every Outputs fileKey for one project only', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateProjectOutputs(client, 'p1');
    expect(client.getQueryState(projectQueryKeys.outputs('p1', 'd1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.outputs('p1', 'd1,d2'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.outputs('p2', 'd9'))?.isInvalidated).toBeFalsy();
    expect(client.getQueryState(projectQueryKeys.sessions('p1'))?.isInvalidated).toBeFalsy();
  });

  it('invalidates every Responses sheet page for one dataset only', async () => {
    const client = new QueryClient();
    seed(client);
    await invalidateDatasetSheetPages(client, 'd1');
    expect(client.getQueryState(projectQueryKeys.sheetPage('d1', '0:50:[]'))?.isInvalidated).toBe(
      true
    );
    expect(client.getQueryState(projectQueryKeys.sheetPage('d1', '50:50:[]'))?.isInvalidated).toBe(
      true
    );
    expect(
      client.getQueryState(projectQueryKeys.sheetPage('d2', '0:50:[]'))?.isInvalidated
    ).toBeFalsy();
    expect(client.getQueryState(projectQueryKeys.columns('d1'))?.isInvalidated).toBeFalsy();
  });
});

describe('Tables and Report cache keys', () => {
  it('nests the new reads under the shared root, keyed by file or project', () => {
    expect(projectQueryKeys.tableList('d1')).toEqual(['project-data', 'tableList', 'd1']);
    expect(projectQueryKeys.projectTables('p1', 'a,b')).toEqual([
      'project-data',
      'projectTables',
      'p1',
      'a,b',
    ]);
    expect(projectQueryKeys.columnValues('d1', 'q 1')).toEqual([
      'project-data',
      'columnValues',
      'd1',
      'q 1',
    ]);
    expect(projectQueryKeys.columnDependencies('d1', 'q')[1]).toBe('columnDependencies');
    expect(projectQueryKeys.bannerBooks('d1')[1]).toBe('bannerBooks');
  });

  it.each([
    ['one file', ['dA'], ['dB']],
    ['another file', ['dZ'], ['dA', 'dB']],
    ['three files', ['d1', 'd2', 'd3'], ['d4']],
  ])('invalidateProjectData drops the new dataset reads for %s only', async (_n, hit, keep) => {
    const client = new QueryClient();
    const kinds = (id: string) => [
      projectQueryKeys.tableList(id),
      projectQueryKeys.bannerBooks(id),
      projectQueryKeys.columnValues(id, 'c'),
      projectQueryKeys.columnDependencies(id, 'c'),
      projectQueryKeys.tableBook(id, 's'),
    ];
    for (const id of [...hit, ...keep]) for (const key of kinds(id)) client.setQueryData(key, {});
    await invalidateProjectData(client, 'pX', hit);
    for (const id of hit)
      for (const key of kinds(id)) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    for (const id of keep)
      for (const key of kinds(id)) expect(client.getQueryState(key)?.isInvalidated).toBe(false);
  });
});

describe('invalidateDatasetTables', () => {
  function seed(client: QueryClient) {
    const keys = {
      listA: projectQueryKeys.tableList('dA'),
      listB: projectQueryKeys.tableList('dB'),
      bookA1: projectQueryKeys.tableBook('dA', 's1'),
      bookA2: projectQueryKeys.tableBook('dA', 's2'),
      bookB1: projectQueryKeys.tableBook('dB', 's1'),
      pageA1: projectQueryKeys.pageTable('dA', 'pg', 's1'),
      pageA2: projectQueryKeys.pageTable('dA', 'pg', 's2'),
      projectOne: projectQueryKeys.projectTables('p1', 'dA,dB'),
      projectTwo: projectQueryKeys.projectTables('p2', 'dC'),
      overviewOne: projectQueryKeys.overview('p1', 'dA,dB'),
      overviewTwo: projectQueryKeys.overview('p2', 'dC'),
      columnsA: projectQueryKeys.columns('dA'),
      values: projectQueryKeys.columnValues('dA', 'c'),
    };
    for (const key of Object.values(keys)) client.setQueryData(key, { ok: true });
    return keys;
  }
  const dirty = (client: QueryClient, key: readonly unknown[]) =>
    client.getQueryState(key)?.isInvalidated;

  it('drops one spec for one file, its lists and its project, and nothing else', async () => {
    const client = new QueryClient();
    const keys = seed(client);
    await invalidateDatasetTables(client, 'dA', { projectId: 'p1', specId: 's1' });
    expect(
      [keys.listA, keys.bookA1, keys.pageA1, keys.projectOne, keys.overviewOne].map(k =>
        dirty(client, k)
      )
    ).toEqual([true, true, true, true, true]);
    expect(
      [
        keys.listB,
        keys.bookA2,
        keys.bookB1,
        keys.pageA2,
        keys.projectTwo,
        keys.overviewTwo,
        keys.columnsA,
        keys.values,
      ].map(k => dirty(client, k))
    ).toEqual([false, false, false, false, false, false, false, false]);
  });

  it('drops every book for the file when no spec is named', async () => {
    const client = new QueryClient();
    const keys = seed(client);
    await invalidateDatasetTables(client, 'dA', { projectId: 'p1' });
    expect([keys.bookA1, keys.bookA2, keys.pageA1, keys.pageA2].map(k => dirty(client, k))).toEqual(
      [true, true, true, true]
    );
    expect(dirty(client, keys.bookB1)).toBe(false);
  });

  it('listsOnly keeps the opened books fresh', async () => {
    const client = new QueryClient();
    const keys = seed(client);
    await invalidateDatasetTables(client, 'dB', { projectId: 'p1', listsOnly: true });
    expect(dirty(client, keys.listB)).toBe(true);
    expect(dirty(client, keys.projectOne)).toBe(true);
    expect(dirty(client, keys.bookB1)).toBe(false);
  });

  it('without a project id every overview refetches, other files stay cached', async () => {
    const client = new QueryClient();
    const keys = seed(client);
    await invalidateDatasetTables(client, 'dC');
    expect(dirty(client, keys.overviewOne)).toBe(true);
    expect(dirty(client, keys.overviewTwo)).toBe(true);
    expect(dirty(client, keys.listA)).toBe(false);
  });

  it('invalidateDatasetColumnReads drops columns, values and dependencies for one file', async () => {
    const client = new QueryClient();
    const keys = seed(client);
    client.setQueryData(projectQueryKeys.columnDependencies('dA', 'c'), {});
    await invalidateDatasetColumnReads(client, 'dA');
    expect(dirty(client, keys.columnsA)).toBe(true);
    expect(dirty(client, keys.values)).toBe(true);
    expect(dirty(client, projectQueryKeys.columnDependencies('dA', 'c'))).toBe(true);
    expect(dirty(client, keys.bookA1)).toBe(false);
  });
});

describe('invalidateAfterAgentTurn', () => {
  it('does nothing for a text-only turn', async () => {
    const client = new QueryClient();
    client.setQueryData(projectQueryKeys.tableList('dA'), {});
    await invalidateAfterAgentTurn(client, { projectId: 'p', datasetId: 'dA', toolsRan: false });
    expect(client.getQueryState(projectQueryKeys.tableList('dA'))?.isInvalidated).toBe(false);
  });

  it.each([
    ['dA', 'p1'],
    ['dB', undefined],
    ['dC', 'p9'],
  ])('drops the file tables and its report document after a tool turn (%s)', async (id, pid) => {
    const client = new QueryClient();
    client.setQueryData(projectQueryKeys.tableList(id), {});
    client.setQueryData(projectQueryKeys.reportDocument(id), {});
    client.setQueryData(projectQueryKeys.tableList('other'), {});
    await invalidateAfterAgentTurn(client, { projectId: pid, datasetId: id, toolsRan: true });
    expect(client.getQueryState(projectQueryKeys.tableList(id))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.reportDocument(id))?.isInvalidated).toBe(true);
    expect(client.getQueryState(projectQueryKeys.tableList('other'))?.isInvalidated).toBe(false);
  });
});

describe('getFreshQueryData', () => {
  it('returns data inside the window, nothing once old, absent or invalidated', async () => {
    const client = new QueryClient();
    const key = projectQueryKeys.tableBook('d', 's');
    expect(getFreshQueryData(client, key, 60_000)).toBeUndefined();
    client.setQueryData(key, { rows: 1 });
    expect(getFreshQueryData(client, key, 60_000)).toEqual({ rows: 1 });
    expect(getFreshQueryData(client, key, 60_000, Date.now() + 61_000)).toBeUndefined();
    expect(getFreshQueryData(client, key, 120_000, Date.now() + 61_000)).toEqual({ rows: 1 });
    await client.invalidateQueries({ queryKey: key });
    expect(getFreshQueryData(client, key, 60_000)).toBeUndefined();
  });
});

describe('label changes reach every tab that caches labels', () => {
  it.each([
    ['one file', 'dA', ['dA']],
    ['a file with an older version open elsewhere', 'dB', ['dB']],
    ['another project', 'dC', ['dC']],
  ])('drops reads for %s and leaves other files', async (_name, datasetId, ids) => {
    const client = new QueryClient();
    const keys = [
      projectQueryKeys.columns(datasetId),
      projectQueryKeys.sheetPage(datasetId, '0:50:[]'),
      projectQueryKeys.tableBook(datasetId, 'spec-1'),
      projectQueryKeys.tableList(datasetId),
      projectQueryKeys.pageTable(datasetId, 'page-1', 'spec-1'),
    ];
    const other = projectQueryKeys.columns('other-file');
    for (const key of [...keys, other]) client.setQueryData(key, { ok: true });
    await invalidateProjectData(client, 'p-labels', ids);
    for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(other)?.isInvalidated).toBeFalsy();
  });
});
