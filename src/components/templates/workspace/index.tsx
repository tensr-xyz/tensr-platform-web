'use client';
import { getIdToken } from '@/utils/auth';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useProjectStore, ViewType } from '@/stores/project-store';
import { useTabsStore } from '@/stores/tabs-store';
import TabManager from '@/components/organisms/tab-manager';
import { FileSelector, ProjectFile } from '@/components/molecules/file-selector';
import { cleanValue } from '@/utils/project';
import ProjectLayout from '@/components/templates/project-layout';
import useAuth from '@/hooks/api/use-auth';
import { Tab } from '@/stores/tabs-store';
import PluginsLayout from '@/components/templates/plugins-layout';
import { tensrApiUrl } from '@/lib/tensr-api-url';
import { FIRST_OPEN_ROWS, noteServerTiming, previewPageUrl } from '@/lib/dataset-open';
import { gridRowsForColumns, gridRowsFromPreview } from '@/lib/sheet-grid-align';
import { fetchWithColdStartRetry, subscribeDatasetColdStart } from '@/lib/cold-start-fetch';
import { fetchDatasetSchema } from '@/lib/dataset-schema-fetch';
import { formatApiErrorMessage } from '@/lib/api-error';
import { buildDefaultImportSettings, type ImportSettings } from '@/lib/import-settings';
import { MULTI_FILE_PROJECTS_ENABLED } from '@/lib/feature-flags';
import { Button } from '@/components/atoms/button';
import { warmAssistantBackend } from '@/lib/warm-assistant';
import { captureProductException } from '@/lib/product-analytics';
import { SpssWorkspaceWalkthrough } from '@/components/templates/auth/spss-switcher-flow';

export interface WorkspaceResource {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'project';
}

interface WorkspaceProps {
  resource: WorkspaceResource;
}

const UUID_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function importRowLimit(totalRows?: number): number {
  const n = totalRows ?? FIRST_OPEN_ROWS;
  return Math.min(Math.max(n, 1), FIRST_OPEN_ROWS);
}

/** Column-major grid payload (`data[col][row]`) for spreadsheet import */
async function fetchDatasetImportGrid(
  datasetId: string,
  token: string,
  rowLimit: number
): Promise<{ data: unknown[][]; variableNames: string[]; rows: unknown[][] }> {
  const headers = { Authorization: `Bearer ${token}` };
  const previewRes = await fetchWithColdStartRetry(
    tensrApiUrl(previewPageUrl(datasetId, 0, rowLimit)),
    { headers }
  );
  noteServerTiming('preview', previewRes.headers.get('Server-Timing'));
  if (!previewRes.ok) {
    const text = await previewRes.text();
    throw new Error(
      formatApiErrorMessage(new Error(text || `Dataset preview failed (${previewRes.status})`))
    );
  }
  const preview = (await previewRes.json()) as {
    headers?: string[];
    variable_names?: string[];
    rows?: unknown[][];
  };
  const names = preview.variable_names?.length ? preview.variable_names : preview.headers || [];
  const rows = preview.rows || [];
  const processedData = names.map((_, colIdx) => rows.map(row => (row as unknown[])[colIdx]));
  return { data: processedData, variableNames: names, rows };
}

/** If `filePath` is a tensr-api dataset id, return grid data; if not found (404), return null */
async function tryDatasetImportGridFromUuidPath(
  filePath: string,
  token: string,
  rowLimit: number
): Promise<{ data: unknown[][]; variableNames: string[]; rows: unknown[][] } | null> {
  if (!UUID_PATH_REGEX.test(filePath)) return null;
  const schemaRes = await fetchDatasetSchema(filePath, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (schemaRes.status === 404) return null;
  if (!schemaRes.ok) {
    const text = await schemaRes.text();
    throw new Error(
      formatApiErrorMessage(new Error(text || `Dataset error (${schemaRes.status})`))
    );
  }
  return fetchDatasetImportGrid(filePath, token, rowLimit);
}

export default function Workspace({ resource }: WorkspaceProps) {
  // State
  const [showFileSelector, setShowFileSelector] = useState(false);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [projectName, setProjectName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [startingUp, setStartingUp] = useState(false);
  const [importSlow, setImportSlow] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [currentResource, setCurrentResource] = useState<WorkspaceResource>(resource);

  // Refs
  const projectRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const loadGeneration = useRef(0);

  // Hooks and context
  const {
    setProject,
    importData: projectImportData,
    clearImportData,
    fetchProjectData,
    getProjectDetails,
    isProjectLoaded,
    cacheProject,
    isLoading: storeLoading,
    error: storeError,
    leftSidebarOpen,
    toggleLeftSidebar,
    activeView,
  } = useProjectStore();
  const { tabs, activeTabId, addTab, closeTab, setActiveTab } = useTabsStore();

  useEffect(() => {
    if (activeView === ViewType.NOTEBOOK) {
      setRightPanelOpen(true);
    }
  }, [activeView]);
  const { user, isAuthReady } = useAuth();

  // Make sure we have a valid resource.id before using it
  const resourceId = resource?.id || '';
  const userId = user?.userId;

  // Clear tabs / project state from a previous dataset when this workspace mounts.
  // (Workspace is remounted via key={datasetId} on the page; stores are global.)
  useEffect(() => {
    if (!resourceId) return;
    useTabsStore.getState().closeAllTabs();
    useProjectStore.getState().clearProject();
    useProjectStore.getState().clearImportData();
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(`tensr:autoImport:${resourceId}`);
    }
    setCurrentResource(resource);
    setIsLoading(true);
    setError(null);
    setImportSlow(false);
    hasLoadedRef.current = false;
    // Only re-run when the dataset id changes; `resource` object identity is unstable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resourceId]);

  // Add a null check for activeTab
  const activeTab = tabs.find(tab => tab?.id === activeTabId);

  // Ensure activeTab is preserved when navigating from home page
  // If activeTabId is set but activeTab is not found, it might be a timing issue
  // This ensures the activeTab is properly set when the workspace loads
  useEffect(() => {
    if (activeTabId && !activeTab && tabs.length > 0) {
      // If we have an activeTabId but no matching tab, try to find it again
      const foundTab = tabs.find(tab => tab.id === activeTabId);
      if (foundTab) {
        // Tab exists, ensure it's set as active
        setActiveTab(activeTabId);
      }
    }
  }, [activeTabId, activeTab, tabs, setActiveTab]);

  // Handle navigation events to cache project data
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (resourceId) {
        cacheProject(resourceId);
      }
    };

    // Cache project data when navigating away
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [resourceId, cacheProject]);

  // Wake the Docker-backed assistant Lambda while the sheet loads so the first
  // chat turn is less likely to cold-start 503.
  useEffect(() => {
    if (!isAuthReady) return;
    warmAssistantBackend();
  }, [isAuthReady, resourceId]);

  // Load workspace data only after Stytch + AuthProvider have finished bootstrapping.
  useEffect(() => subscribeDatasetColdStart(() => setStartingUp(true)), []);

  useEffect(() => {
    mountedRef.current = true;

    if (!isAuthReady) return;

    if (!hasLoadedRef.current && getIdToken() && userId && resourceId) {
      hasLoadedRef.current = true;

      const loadData = async () => {
        const generation = ++loadGeneration.current;
        const current = () => mountedRef.current && generation === loadGeneration.current;
        try {
          // Check if project is already loaded before making API call
          if (isProjectLoaded(resourceId)) {
            if (current()) setIsLoading(false);
            return;
          }

          // For projects, first get the project details to check for multiple files
          if (resource.type === 'project') {
            const token = getIdToken();
            if (!token) {
              throw new Error('No authentication token available');
            }
            const projectDetails = await getProjectDetails(resourceId, token, userId);

            if (projectDetails.totalFiles > 1) {
              if (MULTI_FILE_PROJECTS_ENABLED) {
                setProjectFiles(projectDetails.files);
                setProjectName(projectDetails.projectName);
                setShowFileSelector(true);
                if (current()) setIsLoading(false);
                return;
              }
              // Launch: import the first file only (multi-file picker descoped).
              const fetchTokenMulti = getIdToken();
              if (!fetchTokenMulti) {
                throw new Error('No authentication token available');
              }
              await fetchProjectData(resourceId, fetchTokenMulti, userId, 0);
              if (current()) {
                setIsLoading(false);
              }
              return;
            }
            // For single file projects, proceed with normal processing
            const fetchToken2 = getIdToken();
            if (!fetchToken2) {
              throw new Error('No authentication token available');
            }
            await fetchProjectData(resourceId, fetchToken2, userId, 0);
          } else {
            const fetchToken = getIdToken();
            if (!fetchToken) {
              throw new Error('No authentication token available');
            }
            await fetchProjectData(resourceId, fetchToken, userId, 0);
          }
          if (current()) {
            setIsLoading(false);
          }
        } catch (err) {
          if (current()) {
            setError(formatApiErrorMessage(err));
            setIsLoading(false);
          }
        }
      };

      loadData();
    }
  }, [
    isAuthReady,
    userId,
    resourceId,
    resource.name,
    fetchProjectData,
    getProjectDetails,
    isProjectLoaded,
    resource.type,
    loadAttempt,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      // Cache the current project data when unmounting
      if (resourceId) {
        cacheProject(resourceId);
      }
    };
  }, [resourceId, cacheProject]);

  // Handle import completion
  const handleImport = useCallback(
    async (settings: ImportSettings) => {
      const dataToImport = projectImportData;
      if (!dataToImport) return;

      const alreadyOpen = useTabsStore
        .getState()
        .tabs.some(
          t =>
            t.type === ViewType.SPREADSHEET &&
            (t.data?.filePath === dataToImport.filePath || t.data?.filePath === dataToImport.fileId)
        );
      if (alreadyOpen) {
        clearImportData();
        return;
      }

      try {
        const columns = settings.columnNames.map(name => ({
          id: name,
          accessor: name,
          header: name,
          width: 150,
          type: settings.columnTypes[name] || 'string',
        }));

        // Get the auth token
        const token = getIdToken();
        if (!token) {
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem(`tensr:autoImport:${dataToImport.fileId}`);
          }
          clearImportData();
          setError('Authentication required. Please log in again.');
          return;
        }

        const rowLimit = importRowLimit(dataToImport.totalRows);
        const datasetId = [dataToImport.filePath, dataToImport.fileId].find(
          id => typeof id === 'string' && UUID_PATH_REGEX.test(id)
        );
        if (!datasetId) {
          throw new Error(`Not a dataset id: ${dataToImport.filePath}`);
        }

        // First paint is the first page. The sheet loads the next page on scroll.
        const data = await tryDatasetImportGridFromUuidPath(datasetId, token, rowLimit);
        if (!data) {
          throw new Error(`Dataset not found: ${datasetId}`);
        }

        const sourceIds = data.variableNames?.length
          ? data.variableNames
          : columns.map(column => column.id);

        const rowsForColumns = (previewRows: unknown[][], startRow = 0): Record<string, any>[] =>
          gridRowsFromPreview(sourceIds, previewRows, columns, startRow).map(row => ({
            ...row,
          }));

        if (!data?.rows || !Array.isArray(data.rows)) {
          throw new Error('No tabular data returned for import');
        }

        const fullData = rowsForColumns(data.rows);

        // Add a fallback/default ID for the tab
        const tabId = dataToImport.fileId || resourceId || `tab-${Date.now()}`;

        // Use the file path from import data (which is now correctly formatted with leading /)
        const filePath = dataToImport.filePath;

        // Create a new tab with the correct type
        const newTab: Omit<Tab, 'id'> = {
          name: dataToImport.fileName || 'Untitled',
          type: ViewType.SPREADSHEET, // Use enum value instead of string
          content: '',
          isDirty: false,
          data: {
            filePath,
            datasetId: dataToImport.fileId,
            initialData: fullData,
            initialColumns: columns,
            totalRows: dataToImport.totalRows,
            totalColumns: dataToImport.totalColumns,
            columnStats: dataToImport.columnSummaries || {},
            importSettings: settings,
            isInitialized: true,
            // isProjectFile - removed as it's not in TabData type: false, // Always allow fetchMoreRows to be called
            cleanValue: (value: any) => cleanValue(value, 'string'), // Create wrapper function
            // Pass the custom processing function for future data chunks
            processDataChunk: (columnData: unknown[][], startRow: number) =>
              gridRowsForColumns(columnData, sourceIds, columns, startRow).map(row => ({
                ...row,
              })),
          },
        };

        addTab({ ...newTab });
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(`tensr:autoImport:${dataToImport.fileId}`);
        }
        clearImportData();
      } catch (err) {
        console.error('Import failed:', err);
        captureProductException(err, { where: 'dataset_import', dataset_id: dataToImport.fileId });
        if (typeof window !== 'undefined' && dataToImport.fileId) {
          sessionStorage.removeItem(`tensr:autoImport:${dataToImport.fileId}`);
        }
        clearImportData();
        setError(formatApiErrorMessage(err));
      }
    },
    [projectImportData, resourceId, addTab, clearImportData]
  );

  // Auto-open dataset when import payload is ready (no confirmation dialog).
  useEffect(() => {
    if (!projectImportData) return;

    const alreadyOpen = useTabsStore
      .getState()
      .tabs.some(
        t =>
          t.type === ViewType.SPREADSHEET &&
          (t.data?.filePath === projectImportData.filePath ||
            t.data?.filePath === projectImportData.fileId)
      );
    if (alreadyOpen) {
      clearImportData();
      return;
    }

    const fid = projectImportData.fileId;
    if (typeof window !== 'undefined') {
      const sessionKey = `tensr:autoImport:${fid}`;
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    }

    const settings = buildDefaultImportSettings(
      projectImportData.columnNames,
      ',',
      projectImportData.columnSummaries
    );
    void handleImport(settings);
  }, [projectImportData, handleImport, clearImportData]);

  // Handle file selection from file selector
  const handleFileSelect = useCallback(
    async (fileIndex: number) => {
      try {
        setShowFileSelector(false);
        setIsLoading(true);

        // Get the selected file info
        const selectedFile = projectFiles[fileIndex];
        if (!selectedFile) {
          throw new Error('Selected file not found');
        }

        // Update the resource to treat it as a file, not a project
        // Note: We use the project ID as the path since that's what the Rust API expects
        // But we mark it as type 'file' so the Spreadsheet knows to fetch more data
        const fileResource: WorkspaceResource = {
          id: resourceId, // Use project ID as ID
          name: (selectedFile as any).name || selectedFile.path || 'Unknown',
          path: resourceId, // Use project ID as path (Rust API expects this)
          type: 'file', // Change to file type so Spreadsheet fetches more data
        };

        // Update the current resource state
        setCurrentResource(fileResource);

        // Process the selected file using the project API (since it's still a project file)
        const fetchToken3 = getIdToken();
        if (!fetchToken3) {
          throw new Error('No authentication token available');
        }
        if (!userId) {
          throw new Error('User ID not available');
        }
        await fetchProjectData(resourceId, fetchToken3, userId, fileIndex || 0);

        if (mountedRef.current) {
          setIsLoading(false);
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(formatApiErrorMessage(err));
          setIsLoading(false);
        }
      }
    },
    [projectFiles, resourceId, resource.name, getIdToken(), userId, fetchProjectData]
  );

  // Handle file selector close
  const handleFileSelectorClose = useCallback(() => {
    setShowFileSelector(false);
    // Navigate back or show an error
    setError('No file selected for import');
  }, []);

  const awaitingDatasetTab = useMemo(() => {
    if (!projectImportData) return false;
    return !tabs.some(
      t =>
        t.type === ViewType.SPREADSHEET &&
        (t.data?.filePath === projectImportData.filePath ||
          t.data?.filePath === projectImportData.fileId ||
          t.data?.datasetId === projectImportData.fileId)
    );
  }, [projectImportData, tabs]);

  useEffect(() => {
    if (!isLoading && !awaitingDatasetTab) {
      setImportSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setImportSlow(true), 15000);
    return () => window.clearTimeout(timer);
  }, [isLoading, awaitingDatasetTab]);

  const retryOpen = () => {
    if (typeof window !== 'undefined' && resourceId) {
      sessionStorage.removeItem(`tensr:autoImport:${resourceId}`);
    }
    useProjectStore.getState().clearImportData();
    hasLoadedRef.current = false;
    setImportSlow(false);
    setError(null);
    setIsLoading(true);
    setLoadAttempt(attempt => attempt + 1);
  };

  const opening = isLoading || awaitingDatasetTab;

  if (error && !opening) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="p-6 bg-red-50 border border-red-200 rounded-lg max-w-md">
          <h3 className="text-lg font-semibold text-red-800 mb-2">Error</h3>
          <p className="text-red-700">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <ProjectLayout
        activeTab={activeTab}
        rightPanelOpen={rightPanelOpen}
        onToggleSidebar={() => setRightPanelOpen(!rightPanelOpen)}
      >
        <div ref={projectRef} className="relative h-full w-full">
          <div className="absolute left-3 right-3 top-2 z-20 pointer-events-none [&>*]:pointer-events-auto">
            <SpssWorkspaceWalkthrough />
          </div>
          {opening ? (
            <div className="flex h-full flex-col gap-4 p-6" aria-busy="true">
              {importSlow ? (
                <div className="max-w-md space-y-3">
                  <p className="text-sm text-foreground">
                    This dataset is taking longer than usual to open. You can wait, or try again.
                  </p>
                  <Button
                    size="compact"
                    type="button"
                    variant="outline"
                    className="h-auto px-3 py-1.5 text-sm hover:border-primary"
                    onClick={retryOpen}
                  >
                    Try again
                  </Button>
                </div>
              ) : (
                <>
                  <div className="h-8 w-48 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-full animate-pulse rounded bg-muted" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
                  <span className="sr-only">
                    {startingUp ? 'Starting up' : 'Preparing dataset'}
                  </span>
                </>
              )}
            </div>
          ) : (
            <TabManager
              activeTab={activeTab}
              tabs={tabs}
              onTabClose={tabId => tabId && closeTab(tabId)}
              onToggleSidebar={() => setRightPanelOpen(!rightPanelOpen)}
              rightPanelOpen={rightPanelOpen}
            />
          )}
        </div>
      </ProjectLayout>

      {MULTI_FILE_PROJECTS_ENABLED && showFileSelector && (
        <FileSelector
          isOpen={showFileSelector}
          onClose={handleFileSelectorClose}
          onFileSelect={handleFileSelect}
          projectName={projectName}
          files={projectFiles}
        />
      )}
    </>
  );
}
