'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { LINEAGE_HIDDEN_COLUMNS, userFacingSchemaColumns } from '@/lib/adopt-derived-dataset';
import { columnOptions, type SchemaColumn } from '@/lib/dialog-columns';
import { loadedColumnsForDataset, resolveDialogDataset } from '@/lib/workspace-dataset';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import { useProjectStore } from '@/stores/project-store';
import { useTabsStore } from '@/stores/tabs-store';

const SCHEMA_TTL_MS = 30_000;
const schemaCache = new Map<string, { at: number; pending: Promise<SchemaColumn[]> }>();

/** One schema read per dataset at a time: every dialog on the page shares it. */
function schemaFor(datasetId: string): Promise<SchemaColumn[]> {
  const hit = schemaCache.get(datasetId);
  if (hit && Date.now() - hit.at < SCHEMA_TTL_MS) return hit.pending;
  const pending = Promise.resolve()
    .then(() => apiClient.datasets.getSchema(datasetId))
    .then(res => userFacingSchemaColumns(res.schema ?? []) as SchemaColumn[])
    .catch(() => {
      schemaCache.delete(datasetId);
      return [] as SchemaColumn[];
    });
  schemaCache.set(datasetId, { at: Date.now(), pending });
  return pending;
}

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
  const [fetched, setFetched] = useState<{
    datasetId: string;
    schema: SchemaColumn[];
  } | null>(null);

  useEffect(() => {
    if (!datasetId) return;
    let cancelled = false;
    schemaFor(datasetId).then(schema => {
      if (!cancelled) setFetched({ datasetId, schema });
    });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  const fetchedSchema = fetched && fetched.datasetId === datasetId ? fetched.schema : null;
  const columns = useMemo(
    () => (loadedColumns.length ? loadedColumns : (fetchedSchema ?? []).map(c => c.name)),
    [loadedColumns, fetchedSchema]
  );
  const options = useMemo(() => columnOptions(columns, fetchedSchema), [columns, fetchedSchema]);
  const loadingColumns = Boolean(datasetId) && fetchedSchema === null;
  return {
    datasetId,
    columns,
    options,
    schema: fetchedSchema,
    loadingColumns,
    tab,
    tabName: tab?.name,
  };
}
