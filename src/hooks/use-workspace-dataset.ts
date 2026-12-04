'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { LINEAGE_HIDDEN_COLUMNS, userFacingSchemaColumns } from '@/lib/adopt-derived-dataset';
import { loadedColumnsForDataset, resolveDialogDataset } from '@/lib/workspace-dataset';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import { useProjectStore } from '@/stores/project-store';
import { useTabsStore } from '@/stores/tabs-store';

/**
 * The dataset and column names a palette dialog works on. Same answer wherever the dialog was
 * opened from (Responses, Tables, Report, a sheet): the project's active dataset, with its
 * columns read from the loaded sheet or, when none is loaded, from the dataset schema.
 */
export function useWorkspaceDataset() {
  const tabs = useTabsStore(state => state.tabs);
  const activeTabId = useTabsStore(state => state.activeTabId);
  const activeDatasetId = useAnalysisSetupStore(state => state.workspaceDatasetId);
  const fileSystem = useProjectStore(state => state.fileSystem);
  const currentProject = useProjectStore(state => state.currentProject);
  const activeTab = useMemo(() => tabs.find(tab => tab.id === activeTabId), [tabs, activeTabId]);
  const { datasetId, tab } = useMemo(
    () =>
      resolveDialogDataset({
        tabs,
        activeTab,
        activeDatasetId,
        projectId: currentProject?.id,
        fileSystem,
      }),
    [tabs, activeTab, activeDatasetId, currentProject?.id, fileSystem]
  );
  const loadedColumns = useMemo(
    () => loadedColumnsForDataset(tabs, datasetId, LINEAGE_HIDDEN_COLUMNS),
    [tabs, datasetId]
  );
  const [fetched, setFetched] = useState<{ datasetId: string; columns: string[] } | null>(null);
  const needsSchema = Boolean(datasetId) && loadedColumns.length === 0;

  useEffect(() => {
    if (!needsSchema || !datasetId) return;
    let cancelled = false;
    apiClient.datasets
      .getSchema(datasetId)
      .then(res => {
        if (cancelled) return;
        const columns = userFacingSchemaColumns(res.schema ?? []).map(column => column.name);
        setFetched({ datasetId, columns });
      })
      .catch(() => {
        if (!cancelled) setFetched({ datasetId, columns: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [needsSchema, datasetId]);

  const fetchedForDataset = fetched && fetched.datasetId === datasetId ? fetched.columns : null;
  const columns = loadedColumns.length ? loadedColumns : (fetchedForDataset ?? []);
  const loadingColumns = needsSchema && fetchedForDataset === null;
  return { datasetId, columns, loadingColumns, tab, tabName: tab?.name };
}
