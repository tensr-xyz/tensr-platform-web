'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalysisSetupModal } from '@/components/templates/analysis/analysis-setup-modal';
import type { AnalysisKey } from '@/lib/analysis-definitions';
import type { DatasetPreview, SchemaColumn } from '@/lib/analysis-report-types';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';
import { runDatasetAnalysis } from '@/lib/workspace-analysis';
import { getMenuItemComponent } from '@/configs/analysis-config/menu-registry';
import { recordTabSnapshot } from '@/lib/tab-history';
import {
  resolveDialogDataset,
  resolveSpreadsheetContextTab,
  WORKSPACE_DATASET_REQUIRED,
} from '@/lib/workspace-dataset';
import { apiClient } from '@/lib/api-client';
import { flowJson } from '@/lib/flow-api';
import { datasetPreviewFromPage } from '@/lib/analysis-definitions';
import { adoptMenuSavedVariables, adoptMenuSegmentVersion } from '@/lib/adopt-menu-segment-version';
import { projectIdFromLocation } from '@/lib/output-preferences';
import { useTabsStore, ViewType, type Tab } from '@/stores/tabs-store';
import { useProjectStore } from '@/stores/project-store';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/molecules/dialog';
import { Button } from '@/components/atoms/button';
import { isNumericDataType } from '@/components/molecules/column-type-badge';
import { LINEAGE_HIDDEN_COLUMNS, userFacingSchemaColumns } from '@/lib/adopt-derived-dataset';

function buildPreviewFromTab(tab: Tab | undefined): DatasetPreview | null {
  const cols = tab?.data?.initialColumns;
  const rows = tab?.data?.initialData;
  if (!cols?.length || !rows?.length) return null;
  const headers = cols.map(c => c.id);
  const previewRows = rows.slice(0, 500).map(row =>
    headers.map(h => {
      const v = row[h];
      if (v === undefined || v === null) return null;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
      return String(v);
    })
  );
  return { headers, rows: previewRows };
}

function columnsFromTab(tab: Tab | undefined): SchemaColumn[] {
  if (!tab?.data?.initialColumns?.length) return [];
  return tab.data.initialColumns
    .filter(col => !LINEAGE_HIDDEN_COLUMNS.has(col.id))
    .map(col => ({
      name: col.id,
      type: isNumericDataType(col.type) ? 'numeric' : 'categorical',
      missing_count: 0,
    }));
}

/**
 * Hidden host that mounts a menu-registered dialog component and auto-clicks
 * its trigger so any caller (palette / chat) can open it by name.
 */
function MenuDialogLauncher({
  name,
  nonce,
  activeTabId,
}: {
  name: string;
  nonce: number;
  activeTabId?: string;
}) {
  const Component = useMemo(() => getMenuItemComponent(name), [name]);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (activeTabId) recordTabSnapshot(activeTabId, name);
  }, [activeTabId, name]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => triggerRef.current?.click());
    return () => window.cancelAnimationFrame(id);
  }, [nonce, name]);

  return (
    <div key={nonce} className="sr-only" aria-hidden>
      <Component>
        <Button
          size="compact"
          ref={triggerRef}
          type="button"
          variant="ghost"
          tabIndex={-1}
          className="sr-only"
        />
      </Component>
    </div>
  );
}

/** Renders the workspace setup / dialog / unavailable surfaces (driven by analysis-setup-store). */
export function AnalysisSetupHost() {
  const setupOp = useAnalysisSetupStore(s => s.setupOp);
  const setupInitialBody = useAnalysisSetupStore(s => s.setupInitialBody);
  const dialogName = useAnalysisSetupStore(s => s.dialogName);
  const dialogNonce = useAnalysisSetupStore(s => s.dialogNonce);
  const unavailableName = useAnalysisSetupStore(s => s.unavailableName);
  const unavailableKind = useAnalysisSetupStore(s => s.unavailableKind);
  const closeSetup = useAnalysisSetupStore(s => s.closeSetup);
  const closeUnavailable = useAnalysisSetupStore(s => s.closeUnavailable);
  const returnToCommandPalette = useAnalysisSetupStore(s => s.returnToCommandPalette);

  const [busy, setBusy] = useState(false);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [schemaReady, setSchemaReady] = useState(false);
  // Only subscribe to the active tab's id so unrelated tabs being edited don't rerender the host.
  const activeTabId = useTabsStore(s => s.activeTabId);
  const tabs = useTabsStore(s => s.tabs);
  // Materialise the actual tab object lazily and only when one of the surfaces is open.
  const activeTab = useTabsStore(s => s.tabs.find(t => t.id === activeTabId));
  const contextTab = useMemo(
    () => resolveSpreadsheetContextTab(tabs, activeTab) ?? activeTab,
    [tabs, activeTab]
  );
  const fileSystem = useProjectStore(s => s.fileSystem);
  const currentProject = useProjectStore(s => s.currentProject);
  const workspaceDatasetId = useAnalysisSetupStore(s => s.workspaceDatasetId);
  const contextTabFingerprint = contextTab
    ? `${contextTab.id}:${contextTab.data?.initialColumns?.length ?? 0}`
    : '';
  const tabPreview = useMemo(() => buildPreviewFromTab(contextTab), [contextTab]);
  // Without a sheet tab (the Flow app) the pickers still need rows: group counts keep a
  // 4-group variable out of the t-test grouping slot. Fetched once per open.
  const [apiPreview, setApiPreview] = useState<{
    datasetId: string;
    preview: DatasetPreview | null;
  } | null>(null);
  const tabSchema = useMemo(() => columnsFromTab(contextTab), [contextTabFingerprint]);
  const effectiveSchema = schema.length ? schema : tabSchema;
  // Prefer the project's active file (Flow sets workspaceDatasetId) so Analyses → Run
  // uses the same version Sources / Tables are on.
  const datasetId = useMemo(
    () =>
      resolveDialogDataset({
        tabs,
        activeTab,
        activeDatasetId: workspaceDatasetId,
        projectId: currentProject?.id,
        fileSystem,
      }).datasetId,
    [tabs, activeTab, workspaceDatasetId, currentProject?.id, fileSystem]
  );

  const setupOpen = setupOp !== null;
  const unavailableOpen = unavailableName !== null;
  const needsApiPreview = setupOpen && !tabPreview && Boolean(datasetId);
  const preview =
    tabPreview ?? (apiPreview && apiPreview.datasetId === datasetId ? apiPreview.preview : null);
  const previewLoading = needsApiPreview && (!apiPreview || apiPreview.datasetId !== datasetId);

  useEffect(() => {
    if (!needsApiPreview || !datasetId) return;
    let cancelled = false;
    flowJson<unknown>(
      `/datasets/${encodeURIComponent(datasetId)}/preview?limit=5000&offset=0&slim=true&show_value_labels=false`
    )
      .then(page => {
        if (!cancelled) setApiPreview({ datasetId, preview: datasetPreviewFromPage(page) });
      })
      .catch(() => {
        if (!cancelled) setApiPreview({ datasetId, preview: null });
      });
    return () => {
      cancelled = true;
    };
  }, [needsApiPreview, datasetId]);

  useEffect(() => {
    const tab = useTabsStore.getState().tabs.find(item => item.id === activeTabId);
    if (!tab) return;
    if (tab.type !== ViewType.ANALYSIS_RESULT && tab.type !== ViewType.ANALYSIS_REPORT) return;
    const store = useAnalysisSetupStore.getState();
    if (store.dialogName) store.closeDialog();
    if (store.setupOp) store.closeSetup();
    if (store.unavailableName) store.closeUnavailable();
  }, [activeTabId]);

  useEffect(() => {
    if (!setupOpen && !unavailableOpen) return;
    const currentTabs = useTabsStore.getState().tabs;
    const currentActive = currentTabs.find(t => t.id === activeTabId);
    const currentTab = resolveSpreadsheetContextTab(currentTabs, currentActive) ?? currentActive;
    const fallback = columnsFromTab(currentTab);
    setSchema(fallback);
    if (!datasetId) {
      setSchemaReady(true);
      return;
    }
    // Sheet columns have no measure or weight kind. Wait for the API schema
    // so a scale such as NPS is numeric and the survey weight stays out.
    setSchemaReady(false);
    let cancelled = false;
    (async () => {
      try {
        const res = await apiClient.datasets.getSchema(datasetId);
        if (cancelled) return;
        const apiSchema = userFacingSchemaColumns((res.schema as SchemaColumn[]) || []);
        setSchema(apiSchema.length ? apiSchema : fallback);
      } catch {
        if (!cancelled) setSchema(fallback);
      } finally {
        if (!cancelled) setSchemaReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setupOpen, unavailableOpen, datasetId, contextTabFingerprint, activeTabId]);

  const onRun = useCallback(
    async (op: AnalysisKey, body: Record<string, unknown>) => {
      if (!datasetId) throw new Error(WORKSPACE_DATASET_REQUIRED);
      setBusy(true);
      try {
        const envelope = await runDatasetAnalysis(datasetId, op, body);
        const runId = String((envelope as { run_id?: unknown } | null)?.run_id || '');
        useAnalysisSetupStore.getState().noteRun({ op, runId, datasetId });
        openAnalysisResultTab({
          op,
          envelope: envelope as import('@/lib/analysis-report-types').AnalyzeResponse,
          parameters: body,
          sourceDatasetId: datasetId,
          sourceTabName: activeTab?.name,
        });
        // Menu segmentation saves membership on a new version. Put it in use with Undo,
        // the same way chat does after a segment save (TEN-95 C6).
        adoptMenuSegmentVersion({
          projectId: projectIdFromLocation() || currentProject?.id,
          previousDatasetId: datasetId,
          result: (envelope as { result?: Record<string, unknown> } | null)?.result,
        });
        adoptMenuSavedVariables({
          projectId: projectIdFromLocation() || currentProject?.id,
          previousDatasetId: datasetId,
          envelope: envelope as unknown as Record<string, unknown>,
        });
        closeSetup();
      } finally {
        setBusy(false);
      }
    },
    [datasetId, activeTab?.name, closeSetup, currentProject?.id]
  );

  return (
    <>
      {setupOp ? (
        <AnalysisSetupModal
          open={setupOpen}
          onOpenChange={open => {
            if (!open) closeSetup();
          }}
          initialOp={setupOp}
          initialBody={setupInitialBody}
          schema={effectiveSchema}
          preview={preview}
          datasetId={datasetId}
          busy={busy}
          onRun={onRun}
          onBackToPalette={returnToCommandPalette}
          contextLoading={previewLoading}
          schemaReady={schemaReady}
        />
      ) : null}
      {dialogName ? (
        <MenuDialogLauncher name={dialogName} nonce={dialogNonce} activeTabId={activeTab?.id} />
      ) : null}
      {unavailableName ? (
        <Dialog
          open={unavailableOpen}
          onOpenChange={open => {
            if (!open) closeUnavailable();
          }}
        >
          <DialogContent className="z-[200] sm:max-w-md" overlayClassName="z-[200]">
            <DialogHeader>
              <DialogTitle>{unavailableName}</DialogTitle>
              <DialogDescription>
                {unavailableKind === 'retired'
                  ? 'This analysis is no longer offered in the workspace. Saved reports still open; new runs cannot be started from the menu, search, or the agent.'
                  : 'This capability is on the launch roadmap. It needs more than a stats endpoint — for example dedicated charts, model builders, or pipeline UX — so we are shipping it after the core Analyze and Data tools are solid.'}
              </DialogDescription>
            </DialogHeader>
            <Button variant="outline" onClick={() => closeUnavailable()}>
              Close
            </Button>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

/** @deprecated Use AnalysisSetupHost — kept as alias for layout imports. */
export const AnalysisSetupProvider = AnalysisSetupHost;
