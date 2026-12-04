import type { Tab } from '@/stores/tabs-store';
import { ViewType } from '@/stores/tabs-store';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isDatasetId(value: string | undefined | null): value is string {
  return !!value && UUID_RE.test(value);
}

type TabDatasetFields = {
  datasetId?: string;
  fileId?: string;
  filePath?: string;
  sourceDatasetId?: string;
};

/** Resolve tensr-api dataset id from a workspace tab or path string. */
export function getDatasetIdFromTab(tab: Tab | undefined): string | null {
  if (!tab) return null;
  const data = tab.data as TabDatasetFields | undefined;
  if (data?.datasetId && isDatasetId(data.datasetId)) return data.datasetId;
  if (data?.sourceDatasetId && isDatasetId(data.sourceDatasetId)) return data.sourceDatasetId;
  if (data?.fileId && isDatasetId(data.fileId)) return data.fileId;
  return getDatasetIdFromPath(data?.filePath) ?? getDatasetIdFromPath(tab.path) ?? null;
}

/**
 * When filePath is a project id (not the dataset), pick fileId from the project file list.
 */
export function resolveWorkspaceDatasetId(options: {
  tab?: Tab;
  projectId?: string | null;
  fileSystem?: Array<{ fileId?: string }>;
}): string | null {
  const fromTab = getDatasetIdFromTab(options.tab);
  if (fromTab) return fromTab;

  const projectId = options.projectId?.trim();
  if (!projectId || !isDatasetId(projectId)) return null;

  const fileEntry = options.fileSystem?.find(f => f.fileId && isDatasetId(f.fileId));
  if (fileEntry?.fileId) return fileEntry.fileId;

  // Single-dataset projects often use the same UUID for project and dataset.
  return projectId;
}

export function getDatasetIdFromPath(filePath: string | undefined): string | null {
  if (!filePath) return null;
  const trimmed: string = String(filePath).trim();
  if (isDatasetId(trimmed)) return trimmed;
  const match = (trimmed as any).match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i
  );
  return match ? match[0] : null;
}

export const WORKSPACE_DATASET_REQUIRED =
  'Open a dataset in the workspace (from Home → open dataset) before running this action.';

/** Spreadsheet tab whose columns/filters power side panels (including when an analysis result tab is active). */
export function resolveSpreadsheetContextTab(
  tabs: Tab[],
  activeTab: Tab | undefined
): Tab | undefined {
  if (!activeTab) return undefined;

  if (activeTab.type === ViewType.SPREADSHEET && activeTab.data) {
    return activeTab;
  }

  if (activeTab.type === ViewType.ANALYSIS_RESULT) {
    const sourceId = activeTab.data?.sourceDatasetId ?? getDatasetIdFromTab(activeTab);
    if (sourceId) {
      const matched = tabs.find(
        t => t.type === ViewType.SPREADSHEET && getDatasetIdFromTab(t) === sourceId && t.data
      );
      if (matched) return matched;
    }
  }

  return tabs.find(
    t =>
      t.type === ViewType.SPREADSHEET &&
      t.data &&
      Boolean(t.data.filePath || t.data.datasetId || (t.data.initialColumns?.length ?? 0) > 0)
  );
}

/**
 * The dataset a palette dialog runs on, wherever it was opened from. The project's active
 * dataset (what the palette footer names) wins; without one the open sheet, a result's source
 * sheet, or the project's own file decides. Never depends on which tab happens to be active.
 */
export function resolveDialogDataset(options: {
  tabs: Tab[];
  activeTab?: Tab;
  activeDatasetId?: string | null;
  projectId?: string | null;
  fileSystem?: Array<{ fileId?: string }>;
}): { datasetId: string | null; tab: Tab | undefined } {
  const tab = resolveSpreadsheetContextTab(options.tabs, options.activeTab) ?? options.activeTab;
  const explicit = options.activeDatasetId?.trim();
  const datasetId =
    explicit && isDatasetId(explicit)
      ? explicit
      : resolveWorkspaceDatasetId({
          tab,
          projectId: options.projectId,
          fileSystem: options.fileSystem,
        });
  return { datasetId, tab };
}

/** Column names a loaded sheet already holds for this dataset (none until a sheet has loaded). */
export function loadedColumnsForDataset(
  tabs: Tab[],
  datasetId: string | null,
  hidden: ReadonlySet<string> = new Set()
): string[] {
  if (!datasetId) return [];
  for (const tab of tabs) {
    const columns = tab.data?.initialColumns;
    if (!columns?.length) continue;
    const tabDataset = tab.data?.sourceDatasetId ?? getDatasetIdFromTab(tab);
    if (tabDataset !== datasetId) continue;
    return columns.map(column => column.id).filter(id => !hidden.has(id));
  }
  return [];
}
