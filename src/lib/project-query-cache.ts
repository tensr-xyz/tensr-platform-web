/**
 * Shared client cache keys for project tabs (Chat, Sources, Details, Responses,
 * Tables, Report) and the report presentation view. Auth/session tokens stay out.
 */
import type { QueryClient } from '@tanstack/react-query';

/** Stale-while-revalidate windows (ms). Live polling stays for running jobs only. */
export const PROJECT_STALE_MS = {
  meta: 60_000,
  columns: 60_000,
  tables: 60_000,
  sessions: 30_000,
  outputs: 30_000,
  report: 10_000,
  page: 60_000,
  details: 60_000,
  /** Session profile (/me): one fetch per browser session unless invalidated. */
  session: Number.POSITIVE_INFINITY,
} as const;

export const projectQueryKeys = {
  root: ['project-data'] as const,
  detail: (projectId: string) => [...projectQueryKeys.root, 'detail', projectId] as const,
  datasets: (projectId: string) => [...projectQueryKeys.root, 'datasets', projectId] as const,
  /** Workspace tips list (GET /datasets?scope=all) — not required on project tabs. */
  workspaceDatasets: () => [...projectQueryKeys.root, 'workspaceDatasets'] as const,
  columns: (datasetId: string) => [...projectQueryKeys.root, 'columns', datasetId] as const,
  overview: (projectId: string, fileKey: string) =>
    [...projectQueryKeys.root, 'overview', projectId, fileKey] as const,
  sessions: (projectId: string) => [...projectQueryKeys.root, 'sessions', projectId] as const,
  /** Outputs pane list; fileKey is the joined dataset ids for that project. */
  outputs: (projectId: string, fileKey = '') =>
    [...projectQueryKeys.root, 'outputs', projectId, fileKey] as const,
  reportDocument: (datasetId: string) =>
    [...projectQueryKeys.root, 'reportDocument', datasetId] as const,
  /** Chart/table payload for one report page object (keyed by page + table spec). */
  pageTable: (datasetId: string, pageId: string, specId: string) =>
    [...projectQueryKeys.root, 'pageTable', datasetId, pageId, specId] as const,
  tableBook: (datasetId: string, specId: string) =>
    [...projectQueryKeys.root, 'tableBook', datasetId, specId] as const,
  /**
   * Responses sheet grid page. pageKey encodes offset + filters + limit so
   * paging and filter changes stay separate cache entries.
   */
  sheetPage: (datasetId: string, pageKey: string) =>
    [...projectQueryKeys.root, 'sheetPage', datasetId, pageKey] as const,
  contextDocs: (projectId: string) => [...projectQueryKeys.root, 'contextDocs', projectId] as const,
  members: (projectId: string) => [...projectQueryKeys.root, 'members', projectId] as const,
  askerLog: (projectId: string) => [...projectQueryKeys.root, 'askerLog', projectId] as const,
  me: () => [...projectQueryKeys.root, 'me'] as const,
  orgMembers: (orgId: string) => [...projectQueryKeys.root, 'orgMembers', orgId] as const,
  orgDetail: (orgId: string) => [...projectQueryKeys.root, 'orgDetail', orgId] as const,
  preview: (datasetId: string) => [...projectQueryKeys.root, 'preview', datasetId] as const,
  audiences: (datasetId: string) => [...projectQueryKeys.root, 'audiences', datasetId] as const,
  /** Saved-table list for one file (GET /datasets/:id/tables). */
  tableList: (datasetId: string) => [...projectQueryKeys.root, 'tableList', datasetId] as const,
  /** Every saved table across a project's files (GET /api/projects/:id/tables). */
  projectTables: (projectId: string, fileKey = '') =>
    [...projectQueryKeys.root, 'projectTables', projectId, fileKey] as const,
  bannerBooks: (datasetId: string) => [...projectQueryKeys.root, 'bannerBooks', datasetId] as const,
  /** Distinct values of one column (the value picker, nets, filters). */
  columnValues: (datasetId: string, column: string) =>
    [...projectQueryKeys.root, 'columnValues', datasetId, column] as const,
  columnDependencies: (datasetId: string, column: string) =>
    [...projectQueryKeys.root, 'columnDependencies', datasetId, column] as const,
};

/** Reads that describe a file's rows or columns: any edit to the file drops them. */
const DATASET_KEYED_KINDS = new Set([
  'columns',
  'reportDocument',
  'tableBook',
  'tableList',
  'bannerBooks',
  'columnValues',
  'columnDependencies',
  'pageTable',
  'sheetPage',
  'preview',
  'audiences',
]);

/** Fresh cached data for a key, or undefined when absent, invalidated or older than staleMs. */
export function getFreshQueryData<T>(
  client: QueryClient,
  queryKey: readonly unknown[],
  staleMs: number,
  now = Date.now()
): T | undefined {
  const state = client.getQueryState<T>(queryKey);
  if (!state || state.data === undefined || state.isInvalidated) return undefined;
  if (now - state.dataUpdatedAt >= staleMs) return undefined;
  return state.data;
}

export function matchesProjectId(key: readonly unknown[], projectId: string): boolean {
  return key.includes(projectId);
}

/** Drop every cached read for one project (and its datasets when listed). */
export function invalidateProjectData(
  client: QueryClient,
  projectId: string,
  datasetIds: string[] = []
): Promise<void> {
  const datasetSet = new Set(datasetIds.filter(Boolean));
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      if (!Array.isArray(key) || key[0] !== projectQueryKeys.root[0]) return false;
      if (matchesProjectId(key, projectId)) return true;
      if (datasetSet.size === 0) return false;
      if (typeof key[1] === 'string' && DATASET_KEYED_KINDS.has(key[1])) {
        return typeof key[2] === 'string' && datasetSet.has(key[2]);
      }
      return false;
    },
  });
}

/** After saving a page or finishing a deck job: refresh that document / page only. */
export function invalidateReportDocument(client: QueryClient, datasetId: string): Promise<void> {
  return client.invalidateQueries({ queryKey: projectQueryKeys.reportDocument(datasetId) });
}

export function invalidateReportPage(
  client: QueryClient,
  datasetId: string,
  pageId: string
): Promise<void> {
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key[0] === projectQueryKeys.root[0] &&
        key[1] === 'pageTable' &&
        key[2] === datasetId &&
        key[3] === pageId
      );
    },
  });
}

export function invalidateProjectOverview(client: QueryClient, projectId: string): Promise<void> {
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key[0] === projectQueryKeys.root[0] &&
        key[1] === 'overview' &&
        key[2] === projectId
      );
    },
  });
}

export function invalidateProjectSessions(client: QueryClient, projectId: string): Promise<void> {
  return client.invalidateQueries({ queryKey: projectQueryKeys.sessions(projectId) });
}

export function invalidateDatasetColumns(client: QueryClient, datasetId: string): Promise<void> {
  return client.invalidateQueries({ queryKey: projectQueryKeys.columns(datasetId) });
}

/** After a Responses sheet edit (new version): drop every cached page for that file. */
export function invalidateDatasetSheetPages(client: QueryClient, datasetId: string): Promise<void> {
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key[0] === projectQueryKeys.root[0] &&
        key[1] === 'sheetPage' &&
        key[2] === datasetId
      );
    },
  });
}

/** After a new analysis run or pin change: refresh the Outputs list for one project. */
export function invalidateProjectOutputs(client: QueryClient, projectId: string): Promise<void> {
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key[0] === projectQueryKeys.root[0] &&
        key[1] === 'outputs' &&
        key[2] === projectId
      );
    },
  });
}

/**
 * After a table is saved, rebuilt, renamed, deleted or batch-edited: drop that file's
 * table list, the open table (or every table when specId is omitted), the project's table
 * lists, and the Report overview so the Report refetches once. Other files stay cached.
 */
export function invalidateDatasetTables(
  client: QueryClient,
  datasetId: string,
  options: { projectId?: string; specId?: string; listsOnly?: boolean } = {}
): Promise<void> {
  const { projectId, specId, listsOnly } = options;
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      if (!Array.isArray(key) || key[0] !== projectQueryKeys.root[0]) return false;
      const kind = key[1];
      if (kind === 'tableList') return key[2] === datasetId;
      if (kind === 'tableBook') {
        return !listsOnly && key[2] === datasetId && (!specId || key[3] === specId);
      }
      if (kind === 'pageTable') {
        return !listsOnly && key[2] === datasetId && (!specId || key[4] === specId);
      }
      if (kind === 'projectTables' || kind === 'overview') {
        return projectId ? key[2] === projectId : true;
      }
      return false;
    },
  });
}

/** After a dataset edit (new version, recode, weight change): drop its column reads. */
export function invalidateDatasetColumnReads(
  client: QueryClient,
  datasetId: string
): Promise<void> {
  return client.invalidateQueries({
    predicate: query => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key[0] === projectQueryKeys.root[0] &&
        (key[1] === 'columns' || key[1] === 'columnValues' || key[1] === 'columnDependencies') &&
        key[2] === datasetId
      );
    },
  });
}

/**
 * After an agent turn that ran tools (tables saved, pages added, decks built): drop that
 * file's table reads, its report document and the project overview. Text-only turns
 * change nothing, so they keep every cached read.
 */
export function invalidateAfterAgentTurn(
  client: QueryClient,
  args: { projectId?: string | null; datasetId?: string | null; toolsRan: boolean }
): Promise<unknown> {
  if (!args.toolsRan) return Promise.resolve();
  const jobs: Promise<unknown>[] = [];
  if (args.datasetId) {
    jobs.push(
      invalidateDatasetTables(client, args.datasetId, { projectId: args.projectId || undefined }),
      invalidateReportDocument(client, args.datasetId)
    );
  } else if (args.projectId) {
    jobs.push(invalidateProjectOverview(client, args.projectId));
  }
  return Promise.all(jobs);
}
