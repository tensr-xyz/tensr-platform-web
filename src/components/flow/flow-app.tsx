'use client';

import { useOutputStyle } from '@/hooks/use-output-style';
import { OUTPUT_STYLES } from '@/lib/output-styles';
import Link from 'next/link';
import { useProjectHighlightAnswer } from '@/lib/project-highlight';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/atoms/empty';
import { clearSigningIn } from '@/lib/signing-in';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SubscriptionGate } from '@/components/templates/subscription-gate';
import { useAuth } from '@/hooks/api/use-auth';
import { AgentThread, AgentThreadColumn, useAgentThread } from '@/components/flow/agent-thread';
import { TemporaryStudyBanner } from '@/components/flow/temporary-study-banner';
import {
  chatCheckNote,
  recentChatSessions,
  sortSessionsByRecency,
} from '@/components/flow/chat-sessions';
import { ChatRowLabel } from '@/components/flow/chat-check-note';
import { AskerEmptyLanding } from '@/components/flow/asker-empty-landing';
import { AskerRail } from '@/components/flow/asker-rail';
import {
  MarketDecksPanel,
  OverviewDeck,
  OVERVIEW_SLIDES,
  WaveRefresh,
  overviewDeckPayload,
  refreshDecksBatchPayload,
  type MarketDeckRow,
  type OverviewBuildRequest,
  type OverviewSlide,
  type WaveRefreshBuildRequest,
  type WaveRefreshBuildResult,
} from '@/components/flow/overview-deck';
import { ReportTemplateEntry } from '@/components/flow/report-template-entry';
import { flowFetch, flowJson, type FlowProject } from '@/lib/flow-api';
import { normalizeProjectTableSettings } from '@/lib/project-table-settings';
import { isAcceptedUploadExtension } from '@/lib/accepted-upload-types';
import {
  rememberedDatasetId,
  uploadDatasetFile,
  type RememberedUpload,
} from '@/lib/upload-dataset';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import type { WaveColumn, WaveDifference } from '@/lib/wave-match';
import type { WaveMover } from '@/lib/wave-movers';
import { waveRefreshCanBuild, waveRefreshSpecIds } from '@/lib/wave-refresh-build';
import { runWaveDeckRefresh } from '@/lib/wave-refresh-job';
import { efficiencyPercent } from '@/lib/flow-survey';
import { ResponsesColumnPrompt } from '@/components/flow/responses-column-prompt';
import { OutdatedOutputBadge } from '@/components/flow/outdated-output-badge';
import {
  reportTableCountLabel,
  loadProjectTables,
  savedTableTotal,
  tableFileNote,
  uniqueStale,
} from '@/components/flow/project-tables';
import { namedProjectFileKey } from '@/lib/project-named-files';
import { columnKind } from '@/lib/column-kind';
import { loadTablesSettled, type StaleTable } from '@/components/flow/stale-table';
import { PaletteNoMatch } from '@/components/flow/palette-no-match';
import { SurveyAnalysisChat, SurveyAnalysisDialog } from '@/components/flow/survey-analysis';
import { columnMenuBox } from '@/lib/column-menu';
import {
  isCodedOpenEndColumn,
  isInternalColumn,
  sourceTextColumnFor,
  type FlowColumn,
} from '@/lib/flow-columns';
import { columnValuesRequestPath, resolveDatasetColumnName } from '@/lib/dataset-column-name';
import {
  formatSheetCellDisplay,
  responsesColumnTitle,
  sheetColumnHint,
  variablePanelKind,
} from '@/lib/sheet-cell-format';
import { openSignedDownload } from '@/lib/excel-download';
import { runAgentLoop, type AgentLoopAttachment } from '@/lib/run-agent-loop';
import { FlowComposer } from '@/components/flow/chat-composer';
import { SidePanel as FlowSidePanel } from '@/components/flow/side-panel';
import { datasetFileLabel } from '@/components/flow/survey-screens';
import { chatLead } from '@/lib/chat-file-lead';
import {
  analysisReportHref,
  analysisSlideHref,
  baseCount,
  outputOpenHref,
  outputTableTabLabel,
} from '@/components/flow/chat-output';
import { AnalysisResult } from '@/components/flow/analysis-result';
import { ExplainThisPanel } from '@/components/flow/explain-this-panel';
import { DetailsScreen } from '@/components/flow/details-screen';
import { StudyBriefSummary } from '@/components/flow/study-brief';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { resultViewFromToolResults, weightChipName } from '@/components/flow/result-tables';
import { FlowMarkdown } from '@/components/flow/flow-markdown';
import {
  PROJECT_TABS,
  markVisitedProjectTab,
  tabsForRole,
  visibleProjectSection,
} from '@/components/flow/project-tabs';
import {
  ensureMe,
  ensureProjectDetail,
  refreshProjectDetail,
  ensureProjectMembers,
  ensureWorkspaceDatasets,
  fetchColumnDependencies,
  fetchColumnValues,
  fetchDatasetMetadata,
  fetchProjectSessions,
  useDatasetAudiences,
  fetchTableBook,
  seedProjectOutputs,
  splitCachedTableBooks,
  useDatasetColumns,
  useMe,
  usePrefetchProjectTab,
  useProjectOverview,
  useReportDocument,
  useResponsesSheetPage,
} from '@/hooks/api/use-project-data';
import {
  invalidateDatasetColumnReads,
  invalidateDatasetSheetPages,
  invalidateDatasetTables,
  invalidateProjectData,
  invalidateProjectOverview,
  invalidateReportDocument,
  projectQueryKeys,
} from '@/lib/project-query-cache';
import {
  SURVEY_PASS_LIVE_REFETCH_MS,
  isSurveyPassLive,
  subscribeSurveyPassLive,
} from '@/lib/survey-pass-live';
import { useQueryClient } from '@tanstack/react-query';
import {
  currentExportDatasetId,
  exportPinFileIds,
  shouldMountExportDialog,
  inUseExportCandidates,
} from '@/lib/report-export-source';
import {
  rememberedFileName,
  sourceVersionTitle,
  SourcesScreen,
} from '@/components/flow/sources-screen';
import {
  DATASET_VERSION_RESTORED_NOTE,
  PROJECT_VERSION_RESTORED_EVENT,
  announceProjectVersionRestored,
  showDatasetVersionUndoToast,
  type ProjectVersionRestoredDetail,
} from '@/lib/dataset-version-undo';
import {
  currentVersionId,
  projectScopedVersionId,
  withCurrentVersion,
} from '@/lib/current-version';
import {
  codingDerivedDatasetIdFromToolResults,
  editedVersionFromToolResults,
  segmentVersionFromToolResults,
  toolResultsSavedWorkingVersion,
  weightingDerivedDatasetIdFromToolResults,
} from '@/lib/adopt-derived-dataset';
import { adoptProjectFile, tablesAdoptFile } from '@/lib/adopt-project-file';
import { InterviewsScreen } from '@/components/flow/interviews-screen';
import { FlowNotebook } from '@/components/flow/notebook-panel';
import { AnovaModal } from '@/components/flow/anova-modal';
import { MergeSmallAnswersDialog } from '@/components/flow/merge-small-answers-dialog';
import { BackCodeDialog } from '@/components/flow/back-code-dialog';
import { TranslateOpenEndDialog } from '@/components/flow/translate-open-end-dialog';
import {
  columnOrderAfterDrag,
  hideQuestionsBody,
  hideQuestionsPath,
  isUserHiddenColumn,
  reorderOrderBody,
  unhideAllBody,
} from '@/lib/responses-hide-reorder';
import '@/components/flow/responses-hide-reorder.css';
import '@/components/flow/survey-pass-overview-story.css';
import {
  RESPONSES_PREP_OPS,
  RESPONSES_REORDER_MOVES,
  parseFilterAnswerLabels,
  parseGeographyGroups,
  parseRandomSubset,
  responsesPrepOpBody,
  responsesPrepOpNote,
  responsesPrepOpPath,
} from '@/lib/responses-prep-ops';
import { DataChecksDialog } from '@/components/flow/data-checks-dialog';
import { MissingDataDialog } from '@/components/flow/missing-data-dialog';
import { NewVariableDialog } from '@/components/flow/new-variable-dialog';
import { ReportEditor } from '@/components/flow/report-editor';
import { AnalysisHistoryScreen } from '@/components/flow/analysis-history-screen';
import { ReportOutputs, ReportPaneSwitch } from '@/components/flow/report-outputs';
import { ConceptScorecardHost } from '@/components/flow/concept-scorecard-host';
import {
  initialReportView,
  readStoredReportView,
  REPORT_OVERVIEW_BOOT,
  reportViewFromPaneParam,
  writeStoredReportView,
  type ReportView,
} from '@/components/flow/report-view';
import { AppsScreen } from '@/components/flow/apps-screen';
import { ShareDialog } from '@/components/flow/share-dialog';
import { bannerBookCardView } from '@/lib/banner-book-card';
import {
  bannerBookMembershipIds,
  ExportDialog,
  type TableDefinition,
} from '@/components/flow/export-dialog';
import { ProjectImportDialog } from '@/components/flow/project-import-dialog';
import { FindReplaceDialog } from '@/components/flow/find-replace-dialog';
import { VersionHistoryDialog } from '@/components/flow/version-history-dialog';
import { RecipeEditorDialog } from '@/components/flow/recipe-editor-dialog';
import {
  composerRecipeOptions,
  recipeOpsFromRuns,
  recipeRunMessage,
  recipeSentLabels,
  starterKeyFromPickId,
} from '@/lib/recipe-instructions';
import { resolveComposerRecipePick } from '@/lib/composer-recipe-pick';
import { ProjectPresenceAvatars, useProjectPresence } from '@/components/flow/project-presence';
import { MentionNoticeHost } from '@/components/flow/mention-notice';
import {
  documentStyled,
  enrichPinFromRunDocument,
  pinIsThin,
  pinStory,
  placePins,
  runDocument,
  type ReportPin,
  type RunTable,
} from '@/components/flow/run-document';
import {
  applyServerPins,
  deliverableOutputs,
  pinsFromRuns,
  rememberReportRuns,
  savePin,
  useProjectPins,
} from '@/components/flow/report-pins';
import { documentFromPins, reportDocumentForApi } from '@/lib/report-document';
import { keyFindingsStoryFromDocument } from '@/lib/survey-pass-overview-story';
import { SettingsScreen } from '@/components/flow/settings-screen';
import { FiltersPanel, type FlowFilter } from '@/components/flow/filters-panel';
import { ReportFilterBanner, ReportFilterControl } from '@/components/flow/report-filter-control';
import { ReportSegmentsControl } from '@/components/flow/report-segments-control';
import { reportFilterErrorText, reportFilterKey, tableBookPath } from '@/lib/report-filter';
import { useReportFilter } from '@/stores/report-filter-store';
import { SourceStrip } from '@/components/flow/source-strip';
import { ChatSourcePicker } from '@/components/flow/chat-source-picker';
import {
  EMPTY_CHAT_SOURCE,
  chatSourceScopePayload,
  type ChatSourceSelection,
} from '@/components/flow/chat-source-logic';
import { TableLevelPicker } from '@/components/flow/table-level-picker';
import { fetchLoopMetadata } from '@/lib/custom-tables/api';
import type { LoopDefinition } from '@/lib/custom-tables/loops';
import { findSourceColumn } from '@/components/flow/source-strip-logic';
import { describeFilters } from '@/components/flow/filters-panel-logic';
import { CodingReview } from '@/components/flow/coding-review';
import { shouldAdoptCodingVersion } from '@/components/flow/coding-versions';
import { FlowNotFound } from '@/components/flow/flow-not-found';
import { DatasetsScreen, uploadTotal } from '@/components/flow/datasets-screen';
import { FolderView } from '@/components/flow/folder-view';
import { ArchivedProjects } from '@/components/flow/archived-projects';
import {
  clientColumnLabel,
  primaryFieldColumnName,
  ProjectFieldsFilterBar,
  ProjectsFieldsHomeControls,
  useFilteredProjects,
  useProjectFieldDefinitions,
  type FieldFilter,
} from '@/components/flow/project-fields-panel';
import { TeamTemplatesScreen } from '@/components/flow/team-templates-screen';
import { PluginDetail } from '@/components/flow/plugin-detail';
import { MyPlugins } from '@/components/flow/my-plugins';
import { AdminPluginReview } from '@/components/flow/admin-plugin-review';
import {
  FlowSidebar,
  LogoMark,
  memberInitials,
  NavIcon,
  NewProjectDialog,
  ProjectSwitcher,
  SearchIcon,
} from '@/components/flow/flow-shell';
import { AnalysisSetupHost } from '@/components/templates/analysis/analysis-setup-provider';
import {
  getAnalysisOpForMenuName,
  getDialogInitialBody,
  isDialogMenuItem,
} from '@/configs/analysis-config/menu-registry';
import {
  filterAnalysisItems,
  getAllAnalysisItems,
  getPaletteTabContent,
  groupAnalysisItems,
  rankAnalysisItems,
  PALETTE_TAB_LABELS,
  PALETTE_TAB_ORDER,
  PLUGINS_TAB_VALUE,
  type AnalysisItem,
} from '@/configs/analysis-config/utils';
import {
  getPaletteColumnContext,
  setPaletteColumnContext,
  paletteColumnKindFromColumn,
  subscribePaletteColumnContext,
} from '@/lib/palette-column-context';
import {
  readRecentPaletteActions,
  recentPaletteItemsFromCatalog,
  recordRecentPaletteAction,
} from '@/lib/palette-recent';
import {
  PALETTE_ASK_CHAT_HINT,
  RECENT_PALETTE_SECTION,
  SUGGESTED_PALETTE_SECTION,
  suggestPaletteActionsForKind,
  suggestedPaletteResultsLabel,
  type PaletteSuggestion,
} from '@/lib/palette-suggestions';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';
import { useTabsStore, ViewType } from '@/stores/tabs-store';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Command, CommandInput } from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { Table } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  Skeleton,
} from '@/components/ui/rest';
import {
  distinctTables,
  findingFromOverview,
  findingFromStale,
  findingFromTable,
  outOfDateLine,
  partitionLiveAndStale,
  reportTableFromBook,
  shownPercent,
  titledWithQuestions,
  segmentChoices,
  type ReportFinding,
  type ReportTable,
  type RowCut,
} from '@/lib/flow-report';
import {
  installCount,
  installErrorMessage,
  isEditorsPick,
  languageAccepted,
  PLUGIN_CATEGORIES,
  PLUGIN_CURRENCY,
  pluginByline,
  pluginLanguageChoices,
  pluginMatches,
  reviewLines,
  type FlowPlugin,
  type PluginCategory,
} from '@/lib/flow-plugins';
import { CodeFrameRail } from '@/components/flow/code-frame-rail';
import { VariableLineagePanel } from '@/components/flow/variable-lineage-panel';
import {
  clearResponsesFocus,
  readResponsesFocus,
  type ColumnDependencies,
  type RemovedCase,
} from '@/components/flow/variable-lineage';
import { ColumnSpark, valueCounts } from '@/components/flow/column-spark';
import {
  fileWideBaseN,
  fileWideMissingCount,
  isFileWideColumnPage,
  missingRowsCaption,
  percentOfBase,
  rowsFromFileWideCounts,
  fileWideCodeCount,
  shouldAcceptColumnValuesPage,
  variableShareCaption,
  type FileWideColumnPage,
} from '@/lib/file-wide-column-shares';
import {
  appendNewWeightOption,
  datasetRowId,
  downloadExport,
  EvidencePanel,
  fileToBase64,
  isNewWeightChoice,
  isTableWeightColumn,
  setSurveyCell,
  tableWeightChoices,
  useEvidenceSheet,
  TablesBuilder,
  ThemesPanel,
  useSurveyCell,
  weightOptionLabel,
  WeightPanel,
} from '@/components/flow/survey-screens';
import { setActiveWeight } from '@/lib/dataset-data-ops';
import { Spinner } from '@/components/atoms/spinner';
type FlowRecipe = {
  name?: string;
  recipe_id?: string;
  version?: number;
  ops?: unknown[];
  created_from?: string;
  description?: string;
  when_to_use?: string;
  instructions?: string;
  reference_files?: { label: string; filename?: string; dataset_id?: string; note?: string }[];
  applies_as_house_style?: boolean;
  table_defaults?: { decimal_places?: number; show_bases?: boolean };
};

type DatasetRow = {
  dataset_id?: string;
  id?: string;
  original_filename?: string;
  n_rows?: number;
  n_cols?: number;
  project_id?: string;
  updated_at?: string;
  created_at?: string;
  source_filenames?: string[];
  parent_dataset_id?: string | null;
  origin_dataset_id?: string | null;
  lineage_label?: string | null;
  producing_operation?: string | null;
  temporary_idle_minutes?: number | null;
  temporary_last_used_at?: string | null;
};

function editedAgo(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Edited just now';
  if (minutes < 60) return `Edited ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return hours < 24 ? `Edited ${hours}h ago` : 'Edited yesterday';
  const days = Math.round(hours / 24);
  if (days < 14) return `Edited ${days} days ago`;
  return `Edited ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** A sheet row meets every applied filter. Cells show labels, filters hold codes, so both are checked. */
export function rowPassesFilters(
  row: unknown[],
  names: string[],
  filters: FlowFilter[],
  columns: { name: string; label?: string | null; value_labels?: Record<string, string> | null }[]
): boolean {
  return filters.every(filter => {
    const meta = columns.find(column => column.name === filter.column);
    const index = names.findIndex(
      name => name === filter.column || (meta?.label && name === meta.label)
    );
    if (index < 0) return true;
    const cell = row[index] == null || row[index] === 'null' ? '' : String(row[index]).trim();
    const accepted = filter.values.flatMap(value => [
      value,
      value.replace(/\.0$/, ''),
      meta?.value_labels?.[value] || '',
      meta?.value_labels?.[value.replace(/\.0$/, '')] || '',
    ]);
    const hit =
      (cell !== '' && accepted.includes(cell.replace(/\.0$/, ''))) || accepted.includes(cell);
    return filter.op === 'is_none_of' ? !hit : hit;
  });
}

/** The same conditions as a table filter, so Tables runs on the filtered rows. */
export function tableFilterRef(filters: FlowFilter[]): {
  filters: { column: string; op: string; value: string | string[] }[];
} {
  return {
    filters: filters.flatMap(
      (filter): { column: string; op: string; value: string | string[] }[] =>
        filter.op === 'is_any_of'
          ? [{ column: filter.column, op: 'in', value: filter.values }]
          : filter.values.map(value => ({ column: filter.column, op: '!=', value }))
    ),
  };
}

function isNumberValue(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim());
}

function isNumericColumn(column?: FlowColumn): boolean {
  const type = String(column?.type || '').toLowerCase();
  return ['numeric', 'number', 'float', 'integer', 'double'].includes(type);
}

function shortAgo(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 5) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  if (hours < 24 * 6) return date.toLocaleDateString('en-GB', { weekday: 'short' });
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function editedWhen(value?: string | null): string {
  const label = editedAgo(value).replace(/^Edited /, '');
  return label || '—';
}

function projectFiles(projectId: string, datasets: DatasetRow[]): DatasetRow[] {
  return datasets.filter(row => row.project_id === projectId);
}

function responseLabel(files: DatasetRow[]): string {
  if (!files.length) return 'Not fielded';
  const rows = files.reduce((sum, row) => sum + (row.n_rows || 0), 0);
  if (rows > 0) return `${rows.toLocaleString('en-GB')} rows`;
  return `${files.length} file${files.length === 1 ? '' : 's'}`;
}

function editedLabel(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const PROJECT_PAGE = 24;

/** ⌘K entry that opens the one-click survey job form (Paper 11c). */
const FULL_SURVEY_ANALYSIS = 'Full survey analysis';

export function FlowApp({ slug }: { slug: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthReady, isAuthenticated } = useAuth();
  const projectQueryClient = useQueryClient();
  const [palette, setPalette] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [projectCursor, setProjectCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [email, setEmail] = useState('');
  const [membersReady, setMembersReady] = useState(false);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const [projects, setProjects] = useState<FlowProject[]>([]);
  const [folders, setFolders] = useState<{ id: string; name: string; ai_enabled?: boolean }[]>([]);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [datasets, setDatasets] = useState<DatasetRow[]>([]);
  const [members, setMembers] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState('');
  const [orgName, setOrgName] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findReplaceTick, setFindReplaceTick] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [workspacePhase, setWorkspacePhase] = useState<'loading' | 'ready' | 'error'>('loading');
  // Bumped by reload so the open project re-reads its files after a version is saved or undone.
  const [detailTick, setDetailTick] = useState(0);
  // The shell has drawn, so a sign-in that led here has landed.
  useEffect(() => clearSigningIn(), []);
  const routeProjectId = slug[0] === 'p' ? slug[1] || '' : '';
  const routeProject = projects.find(item => item.id === routeProjectId);
  const routeFallbackFile = datasets.find(
    row => row.project_id === routeProjectId && datasetRowId(row)
  );
  const routeOpenDatasetId =
    routeProject?.active_dataset_id || (routeFallbackFile ? datasetRowId(routeFallbackFile) : '');
  // Header Export pins: in-use file only while open (TEN-158 C5) — never every version.
  const exportPins = useProjectPins(
    routeProjectId,
    exportPinFileIds(exportOpen, routeOpenDatasetId)
  );

  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated) {
      router.replace(`/login?returnTo=${encodeURIComponent(pathname || '/flow')}`);
    }
  }, [isAuthReady, isAuthenticated, pathname, router]);

  const membersFor = useCallback(async (listed: FlowProject[]) => {
    if (!listed.length) return {} as Record<string, string[]>;
    const page = await flowJson<{
      members?: Record<string, { user_id?: string; name?: string; email?: string }[]>;
    }>(`/api/projects/batch/members?ids=${listed.map(project => project.id).join(',')}`, {
      signal: AbortSignal.timeout(10000),
    }).catch(() => ({
      members: {} as Record<string, { user_id?: string; name?: string; email?: string }[]>,
    }));
    return Object.fromEntries(
      listed.map(project => [
        project.id,
        (page.members?.[project.id] || [])
          .map(item => item.name || item.email || item.user_id || '')
          .filter(Boolean),
      ])
    ) as Record<string, string[]>;
  }, []);

  const mergeWorkspaceDatasets = useCallback((incoming: DatasetRow[]) => {
    // A project page may already have loaded every version. The workspace list
    // keeps one file per origin, so a refresh must not drop the rest.
    setDatasets(current => {
      const incomingIds = new Set(incoming.map(row => datasetRowId(row)));
      const kept = current.filter(row => !incomingIds.has(datasetRowId(row)));
      return [...incoming, ...kept];
    });
  }, []);

  const reload = useCallback(async () => {
    try {
      // Projects and folders paint first; the workspace file list can arrive after.
      const [projectPage, folderPage] = await Promise.all([
        flowJson<{ projects?: FlowProject[]; next_cursor?: string | null }>(
          `/api/projects?limit=${PROJECT_PAGE}`
        ),
        flowJson<{ folders?: { id: string; name: string; ai_enabled?: boolean }[] }>(
          '/api/project-folders'
        ),
      ]);
      const listed = projectPage.projects || [];
      void membersFor(listed).then(memberMap => {
        setMembers(current => ({ ...current, ...memberMap }));
        setMembersReady(true);
      });
      setProjects(current => [
        ...listed,
        ...current.filter(item => !listed.some(row => row.id === item.id)),
      ]);
      setProjectCursor(projectPage.next_cursor || null);
      setFolders(folderPage.folders || []);
      setError(null);
      setWorkspacePhase('ready');
      // A saved or undone version changes the project's files and its current file. Read the
      // project again so every tab sees the same current version.
      if (routeProjectId) setDetailTick(tick => tick + 1);
      // Drop a stale tips list so home / Datasets re-reads after uploads.
      // Project tabs keep using /api/projects/:id and never wait on this.
      void projectQueryClient.invalidateQueries({
        queryKey: projectQueryKeys.workspaceDatasets(),
      });
      if (!routeProjectId) {
        void ensureWorkspaceDatasets(projectQueryClient)
          .then(rows => mergeWorkspaceDatasets(rows as DatasetRow[]))
          .catch(() => undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the workspace');
      setWorkspacePhase('error');
    }
  }, [membersFor, projectQueryClient, routeProjectId, mergeWorkspaceDatasets]);

  // Undo on a chat change puts an earlier version back in use. Chat, Tables and Responses all
  // read the current version from here, so move it now and read the project again.
  useEffect(() => {
    const onRestored = (event: Event) => {
      const detail = (event as CustomEvent<ProjectVersionRestoredDetail>).detail;
      if (!detail?.projectId || !detail.datasetId) return;
      setProjects(current => withCurrentVersion(current, detail.projectId, detail.datasetId));
      void invalidateDatasetSheetPages(projectQueryClient, detail.datasetId);
      void reload();
    };
    window.addEventListener(PROJECT_VERSION_RESTORED_EVENT, onRestored);
    return () => window.removeEventListener(PROJECT_VERSION_RESTORED_EVENT, onRestored);
  }, [projectQueryClient, reload]);

  const loadMoreProjects = useCallback(async () => {
    if (!projectCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await flowJson<{ projects?: FlowProject[]; next_cursor?: string | null }>(
        `/api/projects?limit=${PROJECT_PAGE}&cursor=${encodeURIComponent(projectCursor)}`
      );
      const listed = page.projects || [];
      const memberMap = await membersFor(listed);
      setMembers(current => ({ ...current, ...memberMap }));
      setProjects(current => [
        ...current,
        ...listed.filter(item => !current.some(row => row.id === item.id)),
      ]);
      setProjectCursor(page.next_cursor || null);
    } finally {
      setLoadingMore(false);
    }
  }, [projectCursor, loadingMore, membersFor]);

  useEffect(() => {
    if (isAuthenticated) void reload();
  }, [isAuthenticated, reload]);

  const meQuery = useMe(isAuthenticated);
  useEffect(() => {
    if (!meQuery.data) return;
    const page = meQuery.data;
    setEmail(page.user?.email || page.email || '');
    setAccount(page.user?.name || page.user?.email || page.email || '');
    setOrgName(page.active_organization?.name || '');
  }, [meQuery.data]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === '1') {
      setNewOpen(true);
      router.replace('/flow');
    }
    // Only on first load: /project/new redirects here with ?new=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.removeItem('tensr-classic');
      setSideCollapsed(window.localStorage.getItem('tensr-side-collapsed') === '1');
    } catch {
      // Storage can be unavailable; the sidebar starts expanded.
    }
  }, []);

  const collapseSide = (value: boolean) => {
    setSideCollapsed(value);
    try {
      window.localStorage.setItem('tensr-side-collapsed', value ? '1' : '0');
    } catch {
      // The choice lasts for this visit only.
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette(open => !open);
      }
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setNewOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const section = slug[0] === 'p' ? slug[2] || 'chat' : slug[0] || 'projects';
  const projectId = slug[0] === 'p' ? slug[1] : '';
  useEffect(() => {
    if (!projectId) return;
    const take = (prompt: string) => {
      const text = prompt.trim();
      if (!text) return;
      setPendingAsk(text);
      router.push(`/flow/p/${projectId}/chat`);
    };
    const onSend = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string; prompt?: string }>).detail;
      if (!detail || detail.projectId !== projectId || !detail.prompt) return;
      try {
        window.sessionStorage.removeItem(`tensr-chat-send:${projectId}`);
      } catch {
        // The pending ask still carries the prompt.
      }
      take(detail.prompt);
    };
    window.addEventListener('tensr-chat-send', onSend);
    try {
      const stored = window.sessionStorage.getItem(`tensr-chat-send:${projectId}`) || '';
      if (stored) {
        window.sessionStorage.removeItem(`tensr-chat-send:${projectId}`);
        take(stored);
      }
    } catch {
      // No stored explain prompt.
    }
    return () => window.removeEventListener('tensr-chat-send', onSend);
  }, [projectId, router]);
  const project = projects.find(item => item.id === projectId);
  const [projectReady, setProjectReady] = useState('');
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set(['chat']));
  const [myRole, setMyRole] = useState<string | null>(null);
  const prefetchTab = usePrefetchProjectTab();
  // Home / Datasets need the workspace tips list. Project tabs use project detail.
  useEffect(() => {
    if (!isAuthenticated || projectId) return;
    if (workspacePhase !== 'ready') return;
    void ensureWorkspaceDatasets(projectQueryClient)
      .then(rows => mergeWorkspaceDatasets(rows as DatasetRow[]))
      .catch(() => undefined);
  }, [isAuthenticated, projectId, workspacePhase, projectQueryClient, mergeWorkspaceDatasets]);
  const projectFileKey = datasets
    .filter(row => row.project_id === projectId)
    .map(row => datasetRowId(row))
    .filter(Boolean)
    .join(',');
  const activeDatasetId =
    project?.active_dataset_id ||
    datasets.find(row => row.project_id === projectId)?.dataset_id ||
    '';

  useEffect(() => {
    if (!isAuthenticated || !projectId) return;
    let cancelled = false;
    const read =
      detailTick > 0
        ? refreshProjectDetail(projectQueryClient, projectId)
        : ensureProjectDetail(projectQueryClient, projectId);
    void read
      .then(page => {
        if (cancelled) return;
        const found = page.project as FlowProject | undefined;
        if (found) {
          setProjects(current =>
            current.some(item => item.id === found.id)
              ? current.map(item => (item.id === found.id ? { ...item, ...found } : item))
              : [...current, found]
          );
          try {
            window.localStorage.setItem(`tensr-project-name:${found.id}`, found.name);
          } catch {
            // The cached name only saves a flash of the placeholder.
          }
        }
        const rows = ((page.datasets || []) as DatasetRow[]).map(row => ({
          ...row,
          dataset_id: row.dataset_id || row.id,
          project_id: row.project_id || projectId,
        }));
        // Seed the project datasets key so Details paints from cache on revisit.
        projectQueryClient.setQueryData(projectQueryKeys.datasets(projectId), rows);
        setDatasets(current => {
          const previous = new Map(current.map(row => [datasetRowId(row), row]));
          const merged = rows.map(row => {
            const prior = previous.get(datasetRowId(row));
            const incomingName = (row.original_filename || '').trim();
            const priorName = (prior?.original_filename || '').trim();
            return {
              ...prior,
              ...row,
              original_filename: incomingName || priorName,
              source_filenames: row.source_filenames?.length
                ? row.source_filenames
                : prior?.source_filenames,
            };
          });
          return [
            ...current.filter(
              row => !merged.some(item => datasetRowId(item) === datasetRowId(row))
            ),
            ...merged,
          ];
        });
        setProjectReady(projectId);
      })
      .catch(() => {
        if (!cancelled) setProjectReady(projectId);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, projectId, projectQueryClient, detailTick]);
  const tabReady = workspacePhase === 'ready' || projectReady === projectId;
  const finishedRun = useAnalysisSetupStore(s => s.lastRun);
  const handledRun = useRef(finishedRun?.nonce || 0);
  useEffect(() => {
    if (!finishedRun || finishedRun.nonce === handledRun.current) return;
    handledRun.current = finishedRun.nonce;
    if (projectId && section !== 'report') {
      router.push(analysisReportHref(`/flow/p/${projectId}`, finishedRun.runId));
    }
  }, [finishedRun, projectId, section, router]);
  const page = visibleProjectSection(section);
  // Mount the tab on the same render as the click. Waiting for the visit effect
  // hid Chat and left Report blank, with no loading state (TEN-287).
  const mountedTabs = markVisitedProjectTab(visitedTabs, page);
  const presenceView = useProjectPresence(projectId || null, page);
  const [cachedName, setCachedName] = useState('');
  useEffect(() => {
    try {
      setCachedName(
        projectId ? window.localStorage.getItem(`tensr-project-name:${projectId}`) || '' : ''
      );
    } catch {
      setCachedName('');
    }
  }, [projectId]);
  useEffect(() => {
    // Fresh project: only the landing tab stays mounted until the rest are visited.
    setVisitedTabs(new Set([PROJECT_TABS.some(([key]) => key === page) ? page : 'chat']));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the project changes
  }, [projectId]);
  useEffect(() => {
    if (!projectId) return;
    setVisitedTabs(current => markVisitedProjectTab(current, page));
  }, [projectId, page]);
  useEffect(() => {
    if (!projectId) return;
    // Askers only get Chat. The retired Asker questions address lands on Chat for everyone.
    if (myRole !== 'asker' && page !== 'asker-questions') return;
    if (page === 'chat') return;
    router.replace(`/flow/p/${projectId}/chat`);
  }, [projectId, myRole, page, router]);

  useEffect(() => {
    if (!projectId || !isAuthenticated) {
      setMyRole(null);
      return;
    }
    let live = true;
    void ensureMe(projectQueryClient)
      .then(me => {
        const userId = me.user_id || me.user?.id || '';
        return ensureProjectMembers(projectQueryClient, projectId).then(members => {
          if (!live) return;
          const mine = members.find(member => member.user_id === userId);
          const role = mine?.role || (project?.created_by === userId ? 'owner' : null);
          setMyRole(role);
        });
      })
      .catch(() => {
        if (live) setMyRole(null);
      });
    return () => {
      live = false;
    };
  }, [projectId, isAuthenticated, project?.created_by, projectQueryClient]);

  useEffect(() => {
    if (!projectId || workspacePhase !== 'ready' || projects.some(item => item.id === projectId)) {
      return;
    }
    void ensureProjectDetail(projectQueryClient, projectId)
      .then(page => {
        const found = page.project as FlowProject | undefined;
        if (found)
          setProjects(current =>
            current.some(item => item.id === found.id) ? current : [...current, found]
          );
      })
      .catch(() => undefined);
  }, [projectId, projects, workspacePhase, projectQueryClient]);
  const openDataset =
    datasets.find(
      row => row.project_id === project?.id && datasetRowId(row) === project?.active_dataset_id
    ) ||
    datasets.find(row => row.project_id === project?.id) ||
    datasets[0];
  const openDatasetId =
    project?.active_dataset_id || (openDataset ? datasetRowId(openDataset) : '');
  // Export reads the Report from the file that holds its pages, which is not always the
  // project's active file (a cleaned copy, an earlier wave). null = still looking.
  const [exportSource, setExportSource] = useState<{ key: string; id: string } | null>(null);
  // In-use file only — never scan every working version for a Report (TEN-158 C6).
  useEffect(() => {
    if (!exportOpen) {
      setExportSource(null);
      return;
    }
    const candidates = inUseExportCandidates(openDatasetId);
    const key = candidates.join(',');
    // One candidate: the file in use. No fan-out across versions.
    setExportSource({ key, id: candidates[0] || '' });
  }, [exportOpen, openDatasetId]);
  const findReplaceAllowed =
    Boolean(projectId && openDatasetId) &&
    (page === 'report' || page === 'tables' || page === 'sources' || page === 'responses');

  useEffect(() => {
    if (!findReplaceAllowed) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'f') return;
      event.preventDefault();
      setFindReplaceOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [findReplaceAllowed]);

  useEffect(() => {
    useAnalysisSetupStore.getState().setWorkspaceDatasetId(openDatasetId || null);
    return () => useAnalysisSetupStore.getState().setWorkspaceDatasetId(null);
  }, [openDatasetId]);

  useEffect(() => {
    if (!openDatasetId) return;
    const store = useTabsStore.getState();
    const existing = store.tabs.find(
      tab => tab.type === ViewType.SPREADSHEET && tab.data?.datasetId === openDatasetId
    );
    if (existing) {
      if (store.activeTabId !== existing.id) store.setActiveTab(existing.id);
      return;
    }
    store.addTab({
      name: openDataset?.original_filename || 'Dataset',
      content: '',
      isDirty: false,
      type: ViewType.SPREADSHEET,
      path: openDatasetId,
      data: { datasetId: openDatasetId, initialColumns: [], initialData: [] },
    });
  }, [openDatasetId, openDataset?.original_filename]);

  const workspaceLabel =
    orgName && account && orgName.startsWith(account)
      ? orgName.slice(account.length).trim() || 'Workspace'
      : orgName || '';

  // A project that is not there gets the plain 404, without its header, tabs, Share or Export.
  const missingProject = Boolean(projectId) && projectReady === projectId && !project;
  const projectChrome = Boolean(projectId) && !missingProject;

  return (
    <SubscriptionGate>
      <div className={projectChrome ? 'flow flow-project' : 'flow flow-home'}>
        {projectChrome ? null : (
          <FlowSidebar
            collapsed={sideCollapsed}
            onCollapse={collapseSide}
            section={section}
            datasetCount={uploadTotal(datasets)}
            folders={folders}
            folderName={folderName}
            account={account}
            email={email}
            workspace={workspaceLabel}
            onFolder={setFolderName}
            onNewProject={() => setNewOpen(true)}
            onSearch={() => setPalette(true)}
            onFoldersChanged={reload}
          />
        )}
        <div className="flow-main">
          {projectChrome ? (
            <>
              <header className="proj-bar">
                <div className="proj-brand">
                  <Link href="/flow" aria-label="Projects">
                    <LogoMark />
                  </Link>
                  <span className="proj-slash">/</span>
                  <div className="proj-name">
                    <i />
                    <ProjectSwitcher
                      current={project}
                      fallbackName={cachedName}
                      projects={projects}
                      section={page}
                      hasMore={Boolean(projectCursor)}
                      onLoadMore={loadMoreProjects}
                    />
                  </div>
                </div>
                <Button className="proj-search" type="button" onClick={() => setPalette(true)}>
                  <SearchIcon />
                  <span className="proj-search-label">Search analyses</span>
                  <span className="flow-k">⌘K</span>
                </Button>
                <div className="proj-actions">
                  <MentionNoticeHost />
                  <ProjectPresenceAvatars view={presenceView} />
                  {myRole === 'asker' ? <span className="output-badge">Can ask</span> : null}
                  {findReplaceAllowed && myRole !== 'asker' ? (
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => setFindReplaceOpen(true)}
                    >
                      Find &amp; replace
                    </Button>
                  ) : null}
                  {page === 'report' && openDatasetId && myRole !== 'asker' ? (
                    <Button className="flow-btn" type="button" onClick={() => setHistoryOpen(true)}>
                      Version history
                    </Button>
                  ) : null}
                  {myRole === 'asker' ? null : (
                    <>
                      <Button className="flow-btn" type="button" onClick={() => setShareOpen(true)}>
                        Share
                      </Button>
                      <Button
                        className="flow-btn"
                        type="button"
                        onClick={() => setImportOpen(true)}
                      >
                        Import
                      </Button>
                      <Button
                        className="flow-btn primary"
                        type="button"
                        onClick={() => setExportOpen(true)}
                      >
                        Export
                      </Button>
                    </>
                  )}
                </div>
              </header>
              <nav className="proj-tabs">
                {tabsForRole(myRole).map(([key, label]) => (
                  <Link
                    key={key}
                    href={`/flow/p/${projectId}/${key}`}
                    data-active={page === key}
                    onMouseEnter={() =>
                      prefetchTab(key, {
                        projectId,
                        datasetId: activeDatasetId || undefined,
                        fileKey: projectFileKey,
                      })
                    }
                    onFocus={() =>
                      prefetchTab(key, {
                        projectId,
                        datasetId: activeDatasetId || undefined,
                        fileKey: projectFileKey,
                      })
                    }
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <TemporaryStudyBanner
                datasetId={openDatasetId}
                idleMinutes={openDataset?.temporary_idle_minutes}
                lastUsedAt={openDataset?.temporary_last_used_at}
                onKept={id =>
                  setDatasets(current =>
                    current.map(row =>
                      datasetRowId(row) === id
                        ? { ...row, temporary_idle_minutes: null, temporary_last_used_at: null }
                        : row
                    )
                  )
                }
              />
            </>
          ) : null}
          <div className="flow-body">
            {workspacePhase === 'error' && section !== 'projects' && projectId ? (
              <p className="flow-error">{error}</p>
            ) : null}
            {missingProject ? (
              <FlowNotFound />
            ) : section === 'plugins' && slug[1] === 'publish' ? (
              <PublishScreen />
            ) : section === 'plugins' && slug[1] === 'mine' ? (
              <MyPlugins />
            ) : section === 'plugins' && slug[1] ? (
              <PluginDetail pluginId={slug[1]} />
            ) : section === 'plugins' ? (
              <PluginsScreen />
            ) : section === 'admin' && slug[1] === 'plugins' && !projectId ? (
              <AdminPluginReview />
            ) : section === 'settings' && !projectId ? (
              <SettingsScreen section={slug[1]} />
            ) : section === 'datasets' && !projectId ? (
              <DatasetsScreen
                phase={workspacePhase}
                datasets={datasets}
                projects={projects}
                onChanged={reload}
              />
            ) : (section === 'projects' || !projectId) &&
              folderName &&
              folders.some(item => item.name === folderName) ? (
              <FolderView
                folder={
                  folders.find(item => item.name === folderName) as {
                    id: string;
                    name: string;
                    ai_enabled?: boolean;
                  }
                }
                projects={projects}
                members={members}
                datasets={datasets}
                onNewProject={() => setNewOpen(true)}
                onChanged={reload}
              />
            ) : section === 'projects' || !projectId ? (
              <ProjectsScreen
                phase={workspacePhase === 'ready' && !membersReady ? 'loading' : workspacePhase}
                error={error}
                projects={projects}
                members={members}
                datasets={datasets}
                folders={folders}
                folderName={folderName}
                workspace={orgName}
                onFolder={name => setFolderName(name)}
                onCreated={reload}
                hasMore={Boolean(projectCursor)}
                loadingMore={loadingMore}
                onLoadMore={loadMoreProjects}
                onCreate={() => setNewOpen(true)}
              />
            ) : projectId ? (
              <>
                {mountedTabs.has('chat') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'chat'}
                    data-project-tab="chat"
                  >
                    <ChatScreen
                      project={project}
                      datasets={datasets}
                      ready={tabReady}
                      asker={myRole === 'asker'}
                      pendingAsk={pendingAsk}
                      onAsked={() => setPendingAsk(null)}
                      onChanged={reload}
                      onReportUpdated={() => setFindReplaceTick(tick => tick + 1)}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('details') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'details'}
                    data-project-tab="details"
                  >
                    <DetailsScreen project={project} datasets={datasets} onChanged={reload} />
                  </div>
                ) : null}
                {mountedTabs.has('sources') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'sources'}
                    data-project-tab="sources"
                  >
                    <SourcesScreen
                      project={project}
                      datasets={datasets}
                      onChanged={reload}
                      projectNames={Object.fromEntries(projects.map(item => [item.id, item.name]))}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('responses') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'responses'}
                    data-project-tab="responses"
                  >
                    <ResponsesScreen
                      project={project}
                      datasets={datasets}
                      ready={projectReady === projectId}
                      onChanged={reload}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('interviews') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'interviews'}
                    data-project-tab="interviews"
                  >
                    <InterviewsScreen
                      projectId={projectId}
                      datasetId={openDatasetId || activeDatasetId}
                      canEdit={myRole === 'owner' || myRole === 'editor'}
                      onAskInChat={prompt => {
                        setPendingAsk(prompt);
                        if (projectId) router.push(`/flow/p/${projectId}/chat`);
                      }}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('tables') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'tables'}
                    data-project-tab="tables"
                  >
                    <TablesScreen
                      key={projectId}
                      project={project}
                      datasets={datasets}
                      ready={projectReady === projectId}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('report') ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'report'}
                    data-project-tab="report"
                  >
                    <ReportScreen
                      projectId={projectId}
                      project={project}
                      datasets={datasets}
                      ready={projectReady === projectId}
                      labelsRevision={findReplaceTick}
                    />
                  </div>
                ) : null}
                {mountedTabs.has('apps') && myRole !== 'asker' && myRole !== 'viewer' ? (
                  <div
                    className="project-tab-pane"
                    hidden={page !== 'apps'}
                    data-project-tab="apps"
                  >
                    <AppsScreen
                      projectId={projectId}
                      projectName={project?.name || ''}
                      files={datasets
                        .filter(row => row.project_id === projectId)
                        .map(row => ({
                          id: datasetRowId(row),
                          name: row.original_filename || 'Dataset',
                        }))}
                    />
                  </div>
                ) : null}
                {section === 'clips' ? (
                  <section className="flow-panel">
                    <h2>Clips</h2>
                    <p className="flow-soon">Coming soon</p>
                    <p className="flow-muted">
                      Interview audio and clip reels are not available. Transcripts are on
                      Interviews.
                    </p>
                    <Link href={`/flow/p/${projectId}/interviews`}>Open interviews</Link>
                  </section>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {palette ? (
          <Palette
            datasetId={openDatasetId}
            datasets={datasets}
            onClose={() => setPalette(false)}
            onSurvey={() => setSurveyOpen(true)}
            onAsk={name => {
              setPalette(false);
              setPendingAsk(name);
              if (projectId) router.push(`/flow/p/${projectId}/chat`);
            }}
          />
        ) : null}
        <SurveyAnalysisDialog
          datasetId={openDatasetId || undefined}
          fileName={datasets.find(row => datasetRowId(row) === openDatasetId)?.original_filename}
          nRows={datasets.find(row => datasetRowId(row) === openDatasetId)?.n_rows}
          projectHref={projectId ? `/flow/p/${projectId}` : undefined}
          open={surveyOpen && Boolean(openDatasetId)}
          onOpenChange={setSurveyOpen}
          onAsk={prompt => {
            setPendingAsk(prompt);
            if (projectId) router.push(`/flow/p/${projectId}/chat`);
          }}
        />
        <NewProjectDialog
          open={newOpen}
          onOpenChange={setNewOpen}
          folders={folders}
          datasets={datasets}
          defaultFolder={folderName}
          onCreated={reload}
        />
        {shareOpen && projectId ? (
          <ShareDialog
            projectId={projectId}
            projectName={project?.name || 'Project'}
            datasetId={openDatasetId || undefined}
            onClose={() => setShareOpen(false)}
          />
        ) : null}
        {importOpen && projectId ? (
          <ProjectImportDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            datasetId={openDatasetId || undefined}
            onImported={async result => {
              const nextId = String(result?.dataset_id || '');
              const fromSyntax = String(result?.name || '') === 'From SPSS syntax';
              if (fromSyntax && nextId && projectId) {
                const previousId = openDatasetId || '';
                if (nextId !== previousId) {
                  await adoptProjectFile(projectId, nextId);
                  showDatasetVersionUndoToast({
                    projectId,
                    previousDatasetId: previousId,
                    currentDatasetId: nextId,
                    title: 'Applied SPSS syntax as a new version',
                  });
                }
                setDetailTick(tick => tick + 1);
                void reload();
                return;
              }
              setImportOpen(false);
              if (nextId) {
                setDetailTick(tick => tick + 1);
                void reload();
              }
            }}
            onChooseFile={() => {
              // Drop onto Sources — same Add data path as the Sources upload control.
              if (typeof window !== 'undefined' && projectId) {
                window.location.assign(`/flow/p/${projectId}/sources`);
              }
            }}
          />
        ) : null}
        {shouldMountExportDialog(exportOpen, projectId) ? (
          <ExportDialog
            kind="report"
            title={project?.name || 'Report'}
            document={runDocument({
              title: project?.name || 'Report',
              op: 'report',
              report: {
                summary: exportPins.map(pin => pin.headline).join(' '),
                tables: exportPins.map(pin => ({
                  title: pin.citation || 'Finding',
                  columns: ['Finding', 'Detail'],
                  rows: [[pin.headline, pin.support]],
                })),
              },
            })}
            runIds={exportPins.map(pin => pin.runId)}
            datasetId={exportSource ? exportSource.id || openDatasetId : undefined}
            datasetPending={!exportSource}
            projectId={projectId || undefined}
            onClose={() => setExportOpen(false)}
          />
        ) : null}
        <FindReplaceDialog
          datasetId={openDatasetId || undefined}
          open={findReplaceOpen && Boolean(openDatasetId)}
          onOpenChange={setFindReplaceOpen}
          onApplied={() => {
            setFindReplaceTick(tick => tick + 1);
            // Question and answer labels are cached by every tab (Responses, Details,
            // Tables), so drop those reads, not only the Report.
            void invalidateProjectData(
              projectQueryClient,
              projectId || '',
              openDatasetId ? [openDatasetId] : []
            );
            void reload();
          }}
        />
        <VersionHistoryDialog
          datasetId={openDatasetId || undefined}
          open={historyOpen && Boolean(openDatasetId)}
          onOpenChange={setHistoryOpen}
          onRestored={() => {
            setFindReplaceTick(tick => tick + 1);
            void invalidateProjectData(
              projectQueryClient,
              projectId || '',
              openDatasetId ? [openDatasetId] : []
            );
          }}
        />
        <AnalysisSetupHost />
      </div>
    </SubscriptionGate>
  );
}

function ProjectsScreen({
  phase,
  error,
  projects,
  members,
  datasets,
  folders,
  folderName,
  workspace,
  onFolder,
  onCreated,
  onCreate,
  hasMore,
  loadingMore,
  onLoadMore,
}: {
  phase: 'loading' | 'ready' | 'error';
  error: string | null;
  projects: FlowProject[];
  members: Record<string, string[]>;
  datasets: DatasetRow[];
  folders: { id: string; name: string }[];
  folderName: string | null;
  workspace: string;
  onFolder: (name: string | null) => void;
  onCreated: () => Promise<void>;
  onCreate: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => Promise<void>;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || phase !== 'ready') return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) void onLoadMore();
      },
      { rootMargin: '320px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, phase, onLoadMore]);
  const moveToFolder = (projectId: string, folder: string) => {
    void flowJson(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ folder: folder || null }),
    }).then(() => onCreated());
  };
  const [mode, setMode] = useState<'cards' | 'table'>('cards');
  const [filter, setFilter] = useState<'active' | 'mine' | 'archived' | 'templates'>('active');
  const { definitions, setDefinitions } = useProjectFieldDefinitions();
  const [fieldFilters, setFieldFilters] = useState<FieldFilter[]>([]);
  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get('view');
    if (view === 'archived') setFilter('archived');
    if (view === 'templates') setFilter('templates');
  }, []);
  const [query, setQuery] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [interviewsOnly, setInterviewsOnly] = useState(false);
  const scoped = projects.filter(project => {
    const status = project.status || 'active';
    if (folderName && (project.folder || '') !== folderName) return false;
    if (filter === 'templates') return false;
    if (filter === 'archived') return status === 'archived';
    if (status === 'archived') return false;
    if (interviewsOnly && !(Number(project.interview_count) > 0)) return false;
    return true;
  });
  const shown = useFilteredProjects(scoped, definitions, fieldFilters, query).sort(
    (left, right) => {
      const a = new Date(left.updated_at || 0).getTime();
      const b = new Date(right.updated_at || 0).getTime();
      return newestFirst ? b - a : a - b;
    }
  );
  const fieldColumn = primaryFieldColumnName(definitions);
  return (
    <div className="home-page">
      <div className="home-head">
        <div>
          <div className="flow-muted">{workspace ? `${workspace} workspace` : 'Workspace'}</div>
          <h1 className="flow-page-title">{folderName || 'Projects'}</h1>
        </div>
        <div className="home-head-actions">
          {filter === 'templates' ? null : (
            <label className="home-search">
              <SearchIcon />
              <Input
                value={query}
                placeholder="Search projects"
                aria-label="Search projects"
                onChange={event => setQuery(event.target.value)}
              />
            </label>
          )}
          <ProjectsFieldsHomeControls onDefinitionsChange={setDefinitions} />
          <Button className="home-new" type="button" onClick={onCreate}>
            + New project
          </Button>
        </div>
      </div>
      <div className="home-filters">
        <Segmented
          className="home-segment"
          aria-label="Project layout"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'cards', label: 'Cards' },
            { value: 'table', label: 'Table' },
          ]}
        />
        <ChoiceSelect
          className="home-folder"
          aria-label="Folder"
          value={folderName || ''}
          onValueChange={value => onFolder(value || null)}
          options={[
            { value: '', label: 'All folders' },
            ...folders.map(folder => ({ value: folder.name, label: folder.name })),
          ]}
        />
        <span className="home-filters-gap" />
        {(['active', 'mine', 'archived', 'templates'] as const).map(item => (
          <Button
            key={item}
            className="home-filter"
            type="button"
            data-active={filter === item}
            onClick={() => setFilter(item)}
          >
            {item[0].toUpperCase() + item.slice(1)}
          </Button>
        ))}
        <Button
          className="home-filter"
          type="button"
          data-active={interviewsOnly}
          aria-pressed={interviewsOnly}
          onClick={() => setInterviewsOnly(current => !current)}
          title="Show projects that have interviews"
        >
          With interviews
        </Button>
      </div>
      {filter === 'templates' || filter === 'archived' ? null : (
        <ProjectFieldsFilterBar
          definitions={definitions}
          filters={fieldFilters}
          onChange={setFieldFilters}
        />
      )}
      {filter === 'templates' ? (
        <TeamTemplatesScreen />
      ) : filter === 'archived' ? (
        <ArchivedProjects onChanged={onCreated} />
      ) : phase === 'loading' ? (
        mode === 'table' ? (
          <div className="project-table" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <div className="flow-grid" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="flow-card-skeleton" />
            ))}
          </div>
        )
      ) : phase === 'error' ? (
        <p className="flow-error">{error || 'Could not load projects.'}</p>
      ) : mode === 'cards' ? (
        <div className="flow-grid">
          {shown.map(project => (
            <ProjectCard
              key={project.id}
              project={project}
              datasets={datasets}
              memberIds={members[project.id] || []}
              folders={folders}
              onMove={folder => moveToFolder(project.id, folder)}
            />
          ))}
          {loadingMore
            ? Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={`more-${index}`} className="flow-card-skeleton" />
              ))
            : null}
          <Button className="flow-card flow-card-new" type="button" onClick={onCreate}>
            <span className="home-plus">+</span>
            <strong>New project</strong>
            <span className="flow-muted">
              Name it, then upload a survey file or use one you have
            </span>
          </Button>
        </div>
      ) : (
        <div className="project-table">
          {shown.length === 0 ? (
            <p className="report-empty">No projects in this view.</p>
          ) : (
            <Table className="flow-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Folder</th>
                  {definitions.length ? <th>{fieldColumn}</th> : null}
                  <th>Status</th>
                  <th>Responses</th>
                  <th>People</th>
                  <th className="edited">
                    <Button
                      className="table-sort"
                      type="button"
                      onClick={() => setNewestFirst(current => !current)}
                    >
                      Edited {newestFirst ? '↓' : '↑'}
                    </Button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(project => {
                  const files = projectFiles(project.id, datasets);
                  const status = project.status || 'active';
                  const draft = files.length === 0;
                  return (
                    <tr key={project.id}>
                      <td>
                        <Link className="project-name" href={`/flow/p/${project.id}/chat`}>
                          {project.name}
                        </Link>
                        <div className="project-sub">
                          {files.length} file{files.length === 1 ? '' : 's'}
                          {files[0]?.original_filename ? ` · ${files[0].original_filename}` : ''}
                        </div>
                      </td>
                      <td>
                        <ChoiceSelect
                          className="row-folder"
                          aria-label={`Folder for ${project.name}`}
                          value={project.folder || ''}
                          onValueChange={value => moveToFolder(project.id, value)}
                          options={[
                            { value: '', label: 'No folder' },
                            ...folders.map(folder => ({ value: folder.name, label: folder.name })),
                          ]}
                        />
                      </td>
                      {definitions.length ? (
                        <td className="project-fields-col">
                          {clientColumnLabel(project, definitions)}
                        </td>
                      ) : null}
                      <td>
                        <Badge tone={status === 'archived' || draft ? 'draft' : 'active'}>
                          {status === 'archived' ? 'Archived' : draft ? 'Draft' : 'Active'}
                        </Badge>
                        <Button
                          className="flow-btn row-archive"
                          type="button"
                          onClick={() => {
                            void flowJson(`/api/projects/${project.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: status === 'archived' ? 'active' : 'archived',
                              }),
                            }).then(() => onCreated());
                          }}
                        >
                          {status === 'archived' ? 'Restore' : 'Archive'}
                        </Button>
                      </td>
                      <td>{responseLabel(files)}</td>
                      <td className="flow-muted">
                        {(members[project.id] || []).map(memberMark).join(', ') || '—'}
                      </td>
                      <td className="edited">{editedWhen(project.updated_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
      )}
      {phase === 'ready' && hasMore ? (
        <div ref={sentinel} className="home-more">
          {mode === 'table' && loadingMore ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <Button
              className="flow-btn"
              type="button"
              disabled={loadingMore}
              onClick={() => void onLoadMore()}
            >
              {loadingMore ? (
                <>
                  <Spinner className="mr-1" /> Fetching…
                </>
              ) : (
                'Load more projects'
              )}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ProjectCard({
  project,
  datasets,
  memberIds,
  folders,
  onMove,
}: {
  project: FlowProject;
  datasets: DatasetRow[];
  memberIds: string[];
  folders: { id: string; name: string }[];
  onMove: (folder: string) => void;
}) {
  const count = datasets.filter(row => row.project_id === project.id).length;
  const status = project.status || 'active';
  const draft = count === 0;
  return (
    <Card asChild>
      <Link href={`/flow/p/${project.id}/chat`} className="flow-card">
        <div className="card-top">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                className="card-folder"
                type="button"
                aria-label={`Move ${project.name} to a folder`}
                onClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
              >
                <i />
                {project.folder || 'No folder'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" onClick={event => event.stopPropagation()}>
              <DropdownMenuItem disabled className="card-folder-label">
                Move to folder
              </DropdownMenuItem>
              {[{ id: '', name: '' }, ...folders].map(folder => (
                <DropdownMenuItem
                  key={folder.id || 'none'}
                  onSelect={() => onMove(folder.name)}
                  data-active={(project.folder || '') === folder.name}
                >
                  {folder.name || 'No folder'}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Badge tone={status === 'archived' || draft ? 'draft' : 'active'}>
            {status === 'archived' ? 'Archived' : draft ? 'Draft' : 'Active'}
          </Badge>
        </div>
        <div>
          <h2>{project.name}</h2>
          <div className="flow-muted">
            {count} dataset{count === 1 ? '' : 's'}
            {typeof project.interview_count === 'number' && project.interview_count > 0
              ? ` · ${project.interview_count} interview${project.interview_count === 1 ? '' : 's'}`
              : ''}
          </div>
        </div>
        <div className="card-chips">
          <Badge>{count === 0 ? 'Not fielded' : `${count} file${count === 1 ? '' : 's'}`}</Badge>
          {typeof project.interview_count === 'number' && project.interview_count > 0 ? (
            <Badge>{project.interview_count} interviews</Badge>
          ) : null}
        </div>
        <div className="card-foot">
          <Members ids={memberIds} />
          <span className="flow-muted">{editedAgo(project.updated_at)}</span>
        </div>
      </Link>
    </Card>
  );
}

function memberMark(label: string): string {
  return memberInitials(label);
}

function Members({ ids }: { ids: string[] }) {
  if (!ids.length) return <span />;
  return (
    <span className="avatars">
      {ids.slice(0, 3).map(id => (
        <Avatar key={id} className="size-6">
          <AvatarFallback className="bg-accent text-[10px] font-medium text-accent-foreground">
            {memberMark(id)}
          </AvatarFallback>
        </Avatar>
      ))}
    </span>
  );
}

function PluginsScreen() {
  const { user } = useAuth();
  const userIds = [user?.userId, user?.id].filter((id): id is string => Boolean(id));
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [plugins, setPlugins] = useState<FlowPlugin[]>([]);
  const [installed, setInstalled] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PluginCategory>('All');
  const [mine, setMine] = useState(false);
  const router = useRouter();
  // A plugin opens its own page (Paper 1g), not a dialog.
  const openPlugin = (plugin: FlowPlugin) =>
    router.push(`/flow/plugins/${encodeURIComponent(plugin.pluginId)}`);
  const [installing, setInstalling] = useState<string | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      flowJson<{ items?: FlowPlugin[] }>('/plugins?limit=100'),
      flowJson<{ items?: { pluginId?: string }[] }>('/plugins/installed').catch(() => ({
        items: [],
      })),
    ])
      .then(([catalog, installs]) => {
        if (cancelled) return;
        setPlugins(catalog.items || []);
        setInstalled(
          new Set(
            (installs.items || [])
              .map(row => row.pluginId)
              .filter((id): id is string => Boolean(id))
          )
        );
        setPhase('ready');
      })
      .catch(reason => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : 'Could not load plugins.');
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = plugins.filter(plugin =>
    pluginMatches(plugin, { category, query, mine, installed, userIds })
  );
  const featured = category === 'All' && !query && !mine ? shown.slice(0, 2) : [];
  const rest = category === 'All' && !query && !mine ? shown.slice(2) : shown;

  const install = (plugin: FlowPlugin) => {
    setInstalling(plugin.pluginId);
    setInstallError(null);
    void flowJson(`/plugins/${plugin.pluginId}/install`, { method: 'POST' })
      .then(() => {
        setInstalled(current => new Set(current).add(plugin.pluginId));
      })
      .catch(reason => setInstallError(installErrorMessage(reason)))
      .finally(() => setInstalling(null));
  };

  return (
    <div className="plugins-page">
      <div className="plugins-head">
        <div>
          <div className="plugins-eyebrow">Plugin marketplace</div>
          <h1 className="plugins-title">Plugins</h1>
          <p className="flow-muted plugins-lead">
            Add methods and checks your team uses. They show up in ⌘K, the agent can call them, and
            every run stays traceable.
          </p>
        </div>
        <div className="plugins-actions">
          <Button
            className="flow-btn"
            type="button"
            data-active={mine}
            onClick={() => setMine(current => !current)}
          >
            My plugins{phase === 'ready' ? ` · ${installed.size}` : ''}
          </Button>
          <Link className="home-new" href="/flow/plugins/publish">
            + Publish
          </Link>
        </div>
      </div>
      <div className="plugins-tools">
        <label className="home-search plugin-search">
          <SearchIcon />
          <Input
            value={query}
            placeholder="Search plugins"
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        {PLUGIN_CATEGORIES.map(item => (
          <Button
            key={item}
            className="plugin-pill"
            type="button"
            data-active={category === item}
            onClick={() => setCategory(item)}
          >
            {item}
          </Button>
        ))}
      </div>
      {phase === 'loading' ? (
        <div className="plugin-features" aria-busy="true">
          <Skeleton className="plugin-skeleton" />
          <Skeleton className="plugin-skeleton" />
        </div>
      ) : phase === 'error' ? (
        <p className="flow-error">{error || 'Could not load plugins.'}</p>
      ) : shown.length === 0 ? (
        <p className="report-empty">No plugins in this view.</p>
      ) : (
        <>
          {featured.length > 0 ? (
            <div className="plugin-features">
              {featured.map(plugin => (
                <PluginFeature
                  key={plugin.pluginId}
                  plugin={plugin}
                  installed={installed.has(plugin.pluginId)}
                  team={Boolean(plugin.authorId && userIds.includes(plugin.authorId))}
                  busy={installing === plugin.pluginId}
                  onOpen={() => openPlugin(plugin)}
                  onInstall={() => install(plugin)}
                />
              ))}
            </div>
          ) : null}
          {rest.length > 0 ? (
            <div className="plugin-grid">
              {rest.map(plugin => (
                <PluginTile
                  key={plugin.pluginId}
                  plugin={plugin}
                  installed={installed.has(plugin.pluginId)}
                  busy={installing === plugin.pluginId}
                  onOpen={() => openPlugin(plugin)}
                  onInstall={() => install(plugin)}
                />
              ))}
            </div>
          ) : null}
          {installError ? <p className="flow-error">{installError}</p> : null}
        </>
      )}
    </div>
  );
}

function PluginFeature({
  plugin,
  installed,
  team,
  busy,
  onOpen,
  onInstall,
}: {
  plugin: FlowPlugin;
  installed: boolean;
  team: boolean;
  busy: boolean;
  onOpen: () => void;
  onInstall: () => void;
}) {
  const count = installCount(plugin);
  return (
    <Card className={team ? 'plugin-feature team' : 'plugin-feature'}>
      <div className="plugin-kicker">
        {isEditorsPick(plugin) ? <Badge tone="active">Editor&apos;s pick</Badge> : null}
        {team ? <Badge tone="warn">Your team</Badge> : null}
        <span className="flow-muted">{pluginByline(plugin)}</span>
      </div>
      <Button className="plugin-name" type="button" onClick={onOpen}>
        {plugin.name}
      </Button>
      <p className="flow-muted">{plugin.description}</p>
      <div className="plugin-foot">
        {count ? <span className="flow-muted">{count}</span> : null}
        {plugin.version ? <span className="flow-muted">v{plugin.version}</span> : null}
        <span className="plugin-spacer" />
        {installed ? (
          <span className="plugin-installed-pill">Installed</span>
        ) : (
          <Button className="flow-btn primary" type="button" disabled={busy} onClick={onInstall}>
            {busy ? 'Installing' : 'Install'}
          </Button>
        )}
      </div>
    </Card>
  );
}

function PluginTile({
  plugin,
  installed,
  busy,
  onOpen,
  onInstall,
}: {
  plugin: FlowPlugin;
  installed: boolean;
  busy: boolean;
  onOpen: () => void;
  onInstall: () => void;
}) {
  const count = installCount(plugin);
  const tag = (plugin.tags || [])[0];
  return (
    <Card className="plugin-tile">
      <Button className="plugin-tile-name" type="button" onClick={onOpen}>
        {plugin.name}
      </Button>
      <p className="flow-muted">{plugin.description}</p>
      <div className="plugin-foot">
        {tag ? <span className="flow-muted">{tag}</span> : null}
        {count ? <span className="flow-muted">{count}</span> : null}
        <span className="plugin-spacer" />
        {installed ? (
          <span className="plugin-installed">Installed</span>
        ) : (
          <Button className="plugin-install" type="button" disabled={busy} onClick={onInstall}>
            {busy ? 'Installing' : 'Install'}
          </Button>
        )}
      </div>
    </Card>
  );
}

function PublishScreen() {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [plugins, setPlugins] = useState<
    { pluginId: string; name?: string; status?: string; version?: string }[]
  >([]);
  const [stats, setStats] = useState<{
    totalDownloads: number;
    totalCustomers: number;
    monthlyRevenue: number;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('0.1.0');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('typescript');
  const [entryPoint, setEntryPoint] = useState('dist/index.js');
  const [paid, setPaid] = useState(false);
  const [price, setPrice] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [review, setReview] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setPhase('loading');
    void Promise.all([
      flowJson<{ pluginId: string; name?: string; status?: string }[]>('/creator/plugins'),
      flowJson<{
        totalDownloads: number;
        totalCustomers: number;
        monthlyRevenue: number;
      }>('/creator/stats').catch(() => null),
    ])
      .then(([rows, figures]) => {
        setPlugins(Array.isArray(rows) ? rows : []);
        setStats(figures);
        setPhase('ready');
      })
      .catch(reason => {
        setError(reason instanceof Error ? reason.message : 'Could not load your plugins.');
        setPhase('error');
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const blank = () => {
    setSelectedId(null);
    setName('');
    setVersion('0.1.0');
    setDescription('');
    setLanguage('typescript');
    setEntryPoint('dist/index.js');
    setPaid(false);
    setPrice('');
    setFile(null);
    setReview([]);
    setMessage(null);
  };

  const choose = (pluginId: string) => {
    setSelectedId(pluginId);
    setFile(null);
    setMessage(null);
    void flowJson<
      FlowPlugin & {
        status?: string;
        reviewNotes?: string;
        entryPoint?: string;
        scanResults?: { passed?: boolean };
        isPaid?: boolean;
        pricing?: { price?: number };
      }
    >(`/plugins/${pluginId}`).then(plugin => {
      setName(plugin.name || '');
      setVersion(plugin.version || '0.1.0');
      setDescription(plugin.description || '');
      const storedLanguage = (plugin.language || 'typescript').toLowerCase();
      setLanguage(languageAccepted(storedLanguage) ? storedLanguage : 'typescript');
      setEntryPoint(plugin.entryPoint || 'dist/index.js');
      setPaid(Boolean(plugin.isPaid));
      setPrice(plugin.pricing?.price != null ? String(plugin.pricing.price) : '');
      setReview(reviewLines(plugin));
    });
  };

  const submit = () => {
    if (!file) {
      setMessage('Choose a .zip to submit.');
      return;
    }
    if (!languageAccepted(language)) return;
    const body = new FormData();
    body.append('file', file);
    body.append('name', name || file.name.replace(/\.zip$/i, ''));
    body.append('version', version || '0.1.0');
    body.append('description', description);
    body.append('entryPoint', entryPoint || 'dist/index.js');
    body.append('language', language);
    body.append('isPaid', paid ? 'true' : 'false');
    if (paid && price) {
      body.append('pricingModel', 'subscription');
      body.append('price', price);
      body.append('currency', PLUGIN_CURRENCY);
      body.append('subscriptionInterval', 'monthly');
    }
    setBusy(true);
    setMessage(null);
    void flowFetch('/plugins/upload', { method: 'POST', body })
      .then(async response => {
        const text = await response.text();
        if (!response.ok) throw new Error(installErrorMessage(new Error(text)));
        setMessage('Submitted for review.');
        setFile(null);
        load();
      })
      .catch(reason => setMessage(installErrorMessage(reason)))
      .finally(() => setBusy(false));
  };

  const statusChip = (status?: string) =>
    status === 'APPROVED'
      ? { label: 'Published', tone: 'accent' }
      : status === 'PENDING'
        ? { label: 'In review', tone: 'warn' }
        : status === 'REJECTED'
          ? { label: 'Rejected', tone: 'warn' }
          : { label: 'Draft', tone: 'muted' };
  const languageLabel = (id?: string) =>
    pluginLanguageChoices().find(item => item.id === (id || '').toLowerCase())?.label || id || '';
  const checks = [
    {
      label: 'Static scan',
      detail: 'Dependencies and imports checked',
      line: review.find(line => line.startsWith('Static scan')),
    },
    {
      label: 'Sandbox test',
      detail: 'Coming soon',
      line: undefined as string | undefined,
    },
    {
      label: 'Manual review',
      detail: 'A Tensr statistician checks the method',
      line: review.find(line => !line.startsWith('Static scan')),
    },
  ];

  return (
    <div className="pub">
      <header className="pub-head">
        <div className="pub-head-copy">
          <div className="pub-crumbs">
            <span>PLUGINS</span>
            <span className="pub-slash">/</span>
            <span>AUTHOR</span>
          </div>
          <h1>Publish a plugin</h1>
          <p>
            Write it in TypeScript or JavaScript; Python and R are coming soon. Once approved it
            shows up in ⌘K and the agent can call it.
          </p>
        </div>
        <div className="pub-actions">
          <Button className="pub-btn" type="button" disabled title="Draft saving is coming soon">
            Save draft <span className="pub-soon">soon</span>
          </Button>
          <Button className="pub-btn primary" type="button" disabled={busy} onClick={submit}>
            {busy ? 'Submitting' : 'Submit for review'}
          </Button>
        </div>
      </header>
      {phase === 'loading' ? (
        <div className="pub-body" aria-busy="true">
          <div className="pub-rail">
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="pub-main">
            <Skeleton className="h-64 w-full" />
          </div>
          <div className="pub-side">
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      ) : phase === 'error' ? (
        <p className="flow-error pub-error">{error || 'Could not load your plugins.'}</p>
      ) : (
        <div className="pub-body">
          <aside className="pub-rail">
            <div className="pub-rail-head">
              <span>Your plugins</span>
              <Button className="pub-new" type="button" onClick={blank}>
                + New
              </Button>
            </div>
            {plugins.length === 0 ? <p className="pub-empty">No plugins yet.</p> : null}
            {plugins.map(plugin => {
              const chip = statusChip(plugin.status);
              return (
                <Button
                  key={plugin.pluginId}
                  className="pub-item"
                  type="button"
                  data-active={selectedId === plugin.pluginId}
                  onClick={() => choose(plugin.pluginId)}
                >
                  <span className="pub-item-name">{plugin.name || 'Plugin'}</span>
                  <span className="pub-item-meta">
                    {[
                      plugin.version ? `v${plugin.version}` : '',
                      languageLabel((plugin as { language?: string }).language),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    <span className="pub-chip" data-tone={chip.tone}>
                      <i />
                      {chip.label}
                    </span>
                  </span>
                </Button>
              );
            })}
            <span className="pub-grow" />
            <div className="pub-guide">
              <strong>Author guide</strong>
              <span>Manifest format, the test harness and how review works.</span>
              <a href="https://tensr.xyz/docs" target="_blank" rel="noreferrer">
                Open docs
              </a>
            </div>
          </aside>
          <section className="pub-main">
            <div className="pub-section">
              <div className="pub-section-head">
                <h2>Manifest</h2>
                <span className="pub-mono">plugin.toml</span>
              </div>
              <div className="pub-row">
                <label className="pub-field pub-grow-field">
                  <span>Name</span>
                  <Input value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label className="pub-field pub-version">
                  <span>Version</span>
                  <Input value={version} onChange={event => setVersion(event.target.value)} />
                </label>
              </div>
              <label className="pub-field">
                <span>Description</span>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={event => setDescription(event.target.value)}
                />
              </label>
              <div className="pub-row pub-row-end">
                <div className="pub-field">
                  <span>Language</span>
                  <div className="pub-segment" role="group" aria-label="Language">
                    {pluginLanguageChoices().map(item => (
                      <Button
                        key={item.id}
                        type="button"
                        data-active={language === item.id}
                        disabled={item.soon}
                        title={item.soon ? `${item.label} is coming soon` : undefined}
                        onClick={() => setLanguage(item.id)}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <label className="pub-field pub-grow-field">
                  <span>Shows up as</span>
                  <Input readOnly value={`⌘K · ${name || 'Your plugin'}`} />
                </label>
              </div>
            </div>
            <div className="pub-section">
              <h2>Permissions</h2>
              <div className="pub-row">
                {[
                  [
                    'Reads selected columns only',
                    'Gets the variables the user picks, nothing else',
                  ],
                  ['No network access', 'Runs sealed in the sandbox'],
                ].map(([title, detail]) => (
                  <div key={title} className="pub-permission">
                    <span className="pub-tick" role="img" aria-label={`${title}: on`}>
                      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                        <path
                          d="M2.5 6.2l2.4 2.3 4.6-5"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <div>
                      <strong>{title}</strong>
                      <span>{detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="pub-source">
              <div className="pub-source-head">
                <Input
                  className="pub-mono pub-entry"
                  aria-label="Entry point"
                  value={entryPoint}
                  onChange={event => setEntryPoint(event.target.value)}
                />
                <label className="pub-zip">
                  {file ? file.name : 'Choose .zip'}
                  <Input
                    className="sr-only"
                    type="file"
                    accept=".zip,application/zip"
                    aria-label="Plugin zip"
                    onChange={event => setFile(event.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <div className="pub-source-body">
                <span>The source is the zip you upload, with the entry point above.</span>
                <span className="pub-soon">In-page editor coming soon</span>
              </div>
            </div>
            <div className="pub-test">
              <div className="pub-test-head">
                <span>Test run on sample data</span>
                <span className="pub-soon">Coming soon</span>
              </div>
              <div className="pub-test-figures">
                {['Sample', 'Output', 'Time', 'Memory'].map(label => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>—</strong>
                  </div>
                ))}
              </div>
            </div>
            {message ? <p className="pub-message">{message}</p> : null}
          </section>
          <FlowSidePanel id="publish" defaultWidth={296} className="pub-side">
            <div className="pub-card">
              <div className="pub-card-head">
                <span>Review · v{version || '0.1.0'}</span>
                <span>
                  {selectedId
                    ? statusChip(plugins.find(item => item.pluginId === selectedId)?.status).label
                    : 'Not submitted'}
                </span>
              </div>
              {checks.map(check => {
                const failed = Boolean(check.line && /failed|rejected/i.test(check.line));
                const done = Boolean(check.line && !failed && !/pending/i.test(check.line));
                return (
                  <div key={check.label} className="pub-check">
                    <span
                      className="pub-check-mark"
                      data-state={done ? 'done' : failed ? 'failed' : 'pending'}
                    >
                      {done ? (
                        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                          <path
                            d="M2.5 6.2l2.4 2.3 4.6-5"
                            fill="none"
                            stroke="#fff"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : (
                        <i />
                      )}
                    </span>
                    <div>
                      <strong>{check.line || check.label}</strong>
                      <span>{check.detail}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pub-card">
              <div className="pub-card-head">
                <span>Pricing</span>
              </div>
              <RadioGroup
                className="pub-pricing"
                value={paid ? 'subscription' : 'free'}
                onValueChange={value => setPaid(value === 'subscription')}
              >
                <label className="pub-price" data-active={!paid}>
                  <RadioGroupItem value="free" />
                  <span>Free</span>
                </label>
                <label className="pub-price" data-active={paid}>
                  <span className="pub-price-row">
                    <RadioGroupItem value="subscription" />
                    <span className="pub-grow">Subscription</span>
                    <span className="pub-price-input">
                      £
                      <Input
                        aria-label="Price per month"
                        value={price}
                        placeholder="0"
                        onChange={event => {
                          setPrice(event.target.value);
                          setPaid(true);
                        }}
                      />
                      <span>/mo</span>
                    </span>
                  </span>
                  <span className="pub-price-note">Per workspace · charged monthly in GBP</span>
                </label>
              </RadioGroup>
            </div>
            <div className="pub-card pub-earnings">
              <div className="pub-card-head">
                <span>Earnings · all plugins</span>
                <span className="pub-soon">Payouts soon</span>
              </div>
              <div className="pub-figures">
                <div>
                  <strong>{stats ? stats.totalDownloads : '—'}</strong>
                  <span>Installs</span>
                </div>
                <div>
                  <strong>{stats ? stats.totalCustomers : '—'}</strong>
                  <span>Active workspaces</span>
                </div>
                <div>
                  <strong>
                    {stats
                      ? stats.monthlyRevenue.toLocaleString('en-GB', {
                          style: 'currency',
                          currency: 'GBP',
                          maximumFractionDigits: 0,
                        })
                      : '—'}
                  </strong>
                  <span>This month</span>
                </div>
              </div>
              <svg
                className="pub-spark"
                width="248"
                height="34"
                viewBox="0 0 248 34"
                aria-hidden="true"
              >
                <path d="M0 30 L248 30" fill="none" stroke="var(--color-line)" strokeWidth="1.6" />
              </svg>
            </div>
          </FlowSidePanel>
        </div>
      )}
    </div>
  );
}

function paletteMark(name: string): string {
  const letters = name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(word => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return letters || '—';
}

/** Open an analysis by its menu name, as ⌘K does (dialog, setup wizard, or unavailable notice). */
function openAnalysisByName(name: string) {
  const store = useAnalysisSetupStore.getState();
  if (isDialogMenuItem(name)) {
    store.openDialog(name, getDialogInitialBody(name));
    return;
  }
  const op = getAnalysisOpForMenuName(name);
  if (op) store.openSetupFromPalette(op);
  else store.openUnavailable(name);
}

function Palette({
  datasetId,
  datasets,
  onClose,
  onAsk,
  onSurvey,
}: {
  datasetId?: string;
  datasets: DatasetRow[];
  onClose: () => void;
  onAsk: (name: string) => void;
  onSurvey: () => void;
}) {
  const items = useMemo(() => getAllAnalysisItems(), []);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<string>('analyze');
  const [section, setSection] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [plugins, setPlugins] = useState<{ pluginId: string; name: string }[]>([]);
  const [recentTick, setRecentTick] = useState(0);
  const columnContext = useSyncExternalStore(
    subscribePaletteColumnContext,
    getPaletteColumnContext,
    () => null
  );
  const filtered = useMemo(() => filterAnalysisItems(items, query), [items, query]);
  const searching = query.trim().length > 0;
  const ranked = useMemo(
    () => (searching ? rankAnalysisItems(filtered, query) : filtered),
    [filtered, query, searching]
  );
  const grouped = useMemo(
    () => groupAnalysisItems(searching ? ranked : filtered),
    [filtered, ranked, searching]
  );
  const recentItems = useMemo(() => {
    void recentTick;
    return recentPaletteItemsFromCatalog(readRecentPaletteActions(), items);
  }, [items, recentTick]);
  const suggestedRows = useMemo(
    () =>
      columnContext
        ? suggestPaletteActionsForKind(columnContext.kind, items, columnContext.label)
        : [],
    [columnContext, items]
  );
  const forSectionLabel = columnContext
    ? suggestedPaletteResultsLabel(columnContext.label)
    : SUGGESTED_PALETTE_SECTION;
  /** Paper 10d: idle ⌘K with a question selected → For + Recent only. */
  const focusedIdle = Boolean(columnContext && !searching && tab !== PLUGINS_TAB_VALUE);
  const catalogSections =
    searching || tab === PLUGINS_TAB_VALUE || focusedIdle ? {} : getPaletteTabContent(grouped, tab);
  const suggestedAsItems = suggestedRows
    .map(row => row.item)
    .filter((item): item is AnalysisItem => Boolean(item));
  const sections: Record<string, AnalysisItem[]> = searching
    ? { Matches: ranked }
    : tab === PLUGINS_TAB_VALUE
      ? {}
      : focusedIdle
        ? {
            ...(suggestedAsItems.length || suggestedRows.some(row => row.ask)
              ? { [forSectionLabel]: suggestedAsItems }
              : {}),
            ...(recentItems.length ? { [RECENT_PALETTE_SECTION]: recentItems } : {}),
          }
        : {
            ...(recentItems.length ? { [RECENT_PALETTE_SECTION]: recentItems } : {}),
            ...(suggestedAsItems.length ? { [SUGGESTED_PALETTE_SECTION]: suggestedAsItems } : {}),
            ...catalogSections,
          };
  const sectionNames = Object.keys(sections).filter(
    name => !searching || (sections[name]?.length ?? 0) > 0
  );
  const activeSection = section && sections[section] ? section : sectionNames[0] || null;
  const analyses = activeSection ? sections[activeSection] || [] : [];
  const pluginRows = plugins.filter(plugin =>
    plugin.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  type PaletteRow =
    | { kind: 'plugin'; name: string; id: string }
    | { kind: 'analysis'; item: AnalysisItem; label?: string }
    | { kind: 'suggest'; suggestion: PaletteSuggestion<AnalysisItem> }
    | { kind: 'recent'; item: AnalysisItem };
  const rows: PaletteRow[] = focusedIdle
    ? [
        ...suggestedRows.map(suggestion => ({ kind: 'suggest' as const, suggestion })),
        ...recentItems.map(item => ({ kind: 'recent' as const, item })),
      ]
    : tab === PLUGINS_TAB_VALUE
      ? pluginRows.map(plugin => ({
          kind: 'plugin' as const,
          name: plugin.name,
          id: plugin.pluginId,
        }))
      : analyses.map(item => ({ kind: 'analysis' as const, item }));
  const chosen = rows[Math.min(index, Math.max(rows.length - 1, 0))];
  const dataset = datasets.find(row => datasetRowId(row) === datasetId);

  useEffect(() => {
    void flowJson<{ items?: { pluginId?: string; plugin?: { name?: string } }[] }>(
      '/plugins/installed'
    )
      .then(page => {
        setPlugins(
          (page.items || [])
            .map(row => ({
              pluginId: row.pluginId || '',
              name: row.plugin?.name || '',
            }))
            .filter(row => row.pluginId && row.name)
        );
      })
      .catch(() => setPlugins([]));
  }, []);

  const launchAnalysis = (item: AnalysisItem) => {
    recordRecentPaletteAction(item.name);
    setRecentTick(tick => tick + 1);
    onClose();
    if (item.name === FULL_SURVEY_ANALYSIS) {
      onSurvey();
      return;
    }
    const store = useAnalysisSetupStore.getState();
    if (isDialogMenuItem(item.name)) {
      store.openDialog(item.name, getDialogInitialBody(item.name));
      return;
    }
    const op = getAnalysisOpForMenuName(item.name);
    if (op) store.openSetupFromPalette(op);
    else store.openUnavailable(item.name);
  };

  const launchSuggestion = (suggestion: PaletteSuggestion<AnalysisItem>) => {
    if (suggestion.ask) {
      onClose();
      onAsk(suggestion.ask);
      return;
    }
    if (suggestion.item) launchAnalysis(suggestion.item);
  };

  const openChosen = (ask: boolean) => {
    if (!chosen) {
      const text = query.trim();
      if (text) {
        onClose();
        onAsk(text);
      }
      return;
    }
    if (chosen.kind === 'suggest') {
      if (ask && chosen.suggestion.ask) {
        onClose();
        onAsk(chosen.suggestion.ask);
        return;
      }
      if (ask && chosen.suggestion.item) {
        onAsk(chosen.suggestion.item.name);
        return;
      }
      launchSuggestion(chosen.suggestion);
      return;
    }
    if (chosen.kind === 'recent') {
      if (ask) {
        onAsk(chosen.item.name);
        return;
      }
      launchAnalysis(chosen.item);
      return;
    }
    if (chosen.kind === 'plugin' || ask) {
      onAsk(chosen.kind === 'plugin' ? chosen.name : chosen.item.name);
      return;
    }
    launchAnalysis(chosen.item);
  };

  const resultsLabel = searching
    ? 'Best match'
    : activeSection === SUGGESTED_PALETTE_SECTION || activeSection === forSectionLabel
      ? forSectionLabel
      : activeSection || '';

  const itemWhere = (item: AnalysisItem) => {
    const tabLabel = PALETTE_TAB_LABELS[item.category] || item.category;
    return `${tabLabel} · ${item.section}`;
  };

  const focusedRecentStart = suggestedRows.length;

  return (
    <div className="flow-palette" onClick={onClose}>
      <Command
        shouldFilter={false}
        className={focusedIdle ? 'palette-card palette-card-focused' : 'palette-card'}
        onClick={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setIndex(current => Math.min(current + 1, Math.max(rows.length - 1, 0)));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setIndex(current => Math.max(current - 1, 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            openChosen(event.metaKey || event.ctrlKey);
          } else if (event.key === 'Escape') {
            onClose();
          }
        }}
      >
        <div className="palette-input">
          <CommandInput
            autoFocus
            value={query}
            placeholder="Search analyses…"
            onValueChange={value => {
              setQuery(value);
              setIndex(0);
            }}
          />
          <span className="palette-esc">esc</span>
        </div>
        {focusedIdle ? null : (
          <div className="palette-tabs">
            {PALETTE_TAB_ORDER.map(key => (
              <Button
                key={key}
                className="palette-tab"
                type="button"
                data-active={tab === key}
                onClick={() => {
                  setTab(key);
                  setSection(null);
                  setIndex(0);
                }}
              >
                {PALETTE_TAB_LABELS[key] || key}
              </Button>
            ))}
            <Button
              className="palette-tab palette-tab-plugins"
              type="button"
              data-active={tab === PLUGINS_TAB_VALUE}
              onClick={() => {
                setTab(PLUGINS_TAB_VALUE);
                setSection(null);
                setIndex(0);
              }}
            >
              Plugins
              {plugins.length ? <span className="palette-count">{plugins.length}</span> : null}
            </Button>
          </div>
        )}
        <div
          className={
            focusedIdle
              ? 'palette-body focused'
              : tab === PLUGINS_TAB_VALUE
                ? 'palette-body plugins'
                : 'palette-body'
          }
        >
          {focusedIdle ? (
            <div className="palette-results palette-results-focused">
              {suggestedRows.length === 0 && recentItems.length === 0 ? (
                <PaletteNoMatch query={query} onAsk={onAsk} />
              ) : (
                <>
                  {suggestedRows.length ? (
                    <p className="palette-label palette-label-for">{forSectionLabel}</p>
                  ) : null}
                  {suggestedRows.map((suggestion, rowIndex) => (
                    <Button
                      key={`suggest-${suggestion.label}`}
                      className="palette-hit palette-hit-plain"
                      type="button"
                      data-active={rowIndex === index}
                      onClick={() => {
                        setIndex(rowIndex);
                        launchSuggestion(suggestion);
                      }}
                    >
                      <span className="palette-copy">
                        <strong>{suggestion.label}</strong>
                      </span>
                      {rowIndex === index ? <span className="palette-enter">↵</span> : null}
                    </Button>
                  ))}
                  {recentItems.length ? (
                    <p className="palette-label">{RECENT_PALETTE_SECTION}</p>
                  ) : null}
                  {recentItems.map((item, recentIndex) => {
                    const rowIndex = focusedRecentStart + recentIndex;
                    return (
                      <Button
                        key={`recent-${item.name}`}
                        className="palette-hit palette-hit-plain"
                        type="button"
                        data-active={rowIndex === index}
                        onClick={() => {
                          setIndex(rowIndex);
                          launchAnalysis(item);
                        }}
                      >
                        <span className="palette-copy">
                          <strong>{item.name}</strong>
                        </span>
                        {rowIndex === index ? <span className="palette-enter">↵</span> : null}
                      </Button>
                    );
                  })}
                  <p className="palette-ask-hint">{PALETTE_ASK_CHAT_HINT}</p>
                </>
              )}
            </div>
          ) : tab === PLUGINS_TAB_VALUE ? (
            <div className="palette-results">
              {pluginRows.length === 0 ? (
                <p className="flow-muted">
                  {plugins.length ? 'No plugins in this search.' : 'No installed plugins.'}
                </p>
              ) : (
                pluginRows.map((plugin, rowIndex) => (
                  <Button
                    key={plugin.pluginId}
                    className="palette-hit"
                    type="button"
                    data-active={rowIndex === index}
                    onClick={() => onAsk(plugin.name)}
                  >
                    <span className="palette-mark plugin">P</span>
                    <span className="palette-copy">
                      <strong>{plugin.name}</strong>
                      <span>Plugin · installed in this workspace</span>
                    </span>
                    {rowIndex === index ? <span className="palette-enter">↵</span> : null}
                  </Button>
                ))
              )}
            </div>
          ) : (
            <>
              <div className="palette-sections">
                {sectionNames.length === 0 ? <p className="flow-muted">No sections</p> : null}
                {sectionNames.map(name => (
                  <Button
                    key={name}
                    className="palette-section"
                    type="button"
                    data-active={name === activeSection}
                    onClick={() => {
                      setSection(name);
                      setIndex(0);
                    }}
                  >
                    {name}
                    {sections[name]?.length ? '' : ' · soon'}
                  </Button>
                ))}
              </div>
              <div className="palette-results">
                {analyses.length === 0 ? (
                  <PaletteNoMatch query={query} onAsk={onAsk} />
                ) : (
                  <>
                    <p className="palette-label">{resultsLabel}</p>
                    {analyses.map((item, rowIndex) => (
                      <Button
                        key={`${activeSection}-${item.name}`}
                        className="palette-hit"
                        type="button"
                        data-active={rowIndex === index}
                        onClick={() => {
                          setIndex(rowIndex);
                          launchAnalysis(item);
                        }}
                      >
                        <span className="palette-mark">{paletteMark(item.name)}</span>
                        <span className="palette-copy">
                          <strong>{item.name}</strong>
                          {(() => {
                            const detail = searching
                              ? item.hint
                                ? `${itemWhere(item)} · ${item.hint}`
                                : itemWhere(item)
                              : item.hint ||
                                (activeSection === SUGGESTED_PALETTE_SECTION ||
                                activeSection === RECENT_PALETTE_SECTION ||
                                activeSection === forSectionLabel
                                  ? itemWhere(item)
                                  : '');
                            return detail ? <span>{detail}</span> : null;
                          })()}
                        </span>
                        {rowIndex === index ? <span className="palette-enter">↵</span> : null}
                      </Button>
                    ))}
                  </>
                )}
              </div>
            </>
          )}
        </div>
        {focusedIdle ? null : (
          <p className="palette-foot">
            <span>↑↓ navigate</span>
            <span>↵ open dialog</span>
            <span>⌘↵ ask the agent to run it</span>
            <span className="plugin-spacer" />
            <span>
              {dataset
                ? `Runs on ${dataset.original_filename || 'this dataset'}${
                    dataset.n_rows ? ` · ${dataset.n_rows.toLocaleString('en-GB')} rows` : ''
                  }`
                : 'No dataset open'}
            </span>
          </p>
        )}
      </Command>
    </div>
  );
}

type FlowSession = {
  session_id: string;
  title?: string;
  updated_at?: string;
  check_requested?: boolean;
  check_requested_by?: string;
};

function chatTitle(session: FlowSession): string {
  return session.title?.trim() || 'Untitled chat';
}

function chatFile(
  project: FlowProject | undefined,
  datasets: DatasetRow[]
): DatasetRow | undefined {
  if (!project) return undefined;
  const files = projectFiles(project.id, datasets);
  return files.find(row => datasetRowId(row) === project.active_dataset_id) || files[0];
}

const STARTER_ICONS = [
  'M2 3h10v8H2zM2 6h10M6 3v8',
  'M3 3.5h8M3 7h8M3 10.5h5',
  'M2.5 4h9M2.5 7h6M2.5 10h7.5',
  'M3 11V7M6 11V4M9 11V6M12 11V3',
  'M2 3h10v8H2zM2 6h10M2 8.5h10M5.5 3v8',
  'M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM7 5v2.5l1.5 1',
];

function StarterIcon({ index }: { index: number }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d={STARTER_ICONS[index % STARTER_ICONS.length]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type ChatStarter = { title: string; detail: string; prompt: string; survey?: boolean };

function chatStarters(file: DatasetRow): ChatStarter[] {
  const name = file.original_filename || 'this file';
  return [
    {
      title: 'Analyse this survey',
      detail: 'Tables, charts and a draft deck · 3 quick questions',
      prompt: 'Analyse this survey',
      survey: true,
    },
    {
      title: `Summarise ${name}`,
      detail: 'Row count and the columns in this file',
      prompt: `Summarise ${name}.`,
    },
    {
      title: 'Find the open-end columns',
      detail: 'Text columns that can be coded',
      prompt: `Which columns in ${name} look like open ends?`,
    },
    {
      title: 'Run descriptives',
      detail: 'Means for the numeric columns',
      prompt: `Run descriptives on the numeric columns in ${name}.`,
    },
    {
      title: 'Draft a column-percent table',
      detail: 'One stub and one banner from this file',
      prompt: `Draft a column percent table from ${name}.`,
    },
    {
      title: 'What should I look at first?',
      detail: 'A short read of this file',
      prompt: `What should I look at first in ${name}?`,
    },
  ];
}

function EmptyChat({
  asker = false,
  file,
  ready,
  question,
  setQuestion,
  mode,
  setMode,
  send,
  onSurveyPass,
  sourcesHref,
  columns,
  attachments,
  onAttach,
  onRemoveAttachment,
  attachError,
  datasetId,
  projectHref,
  recipes,
  starters,
  recipePick,
  onRecipePick,
  sourceColumn,
  sourceSelection,
  onSourceSelection,
}: {
  asker?: boolean;
  file?: DatasetRow;
  ready: boolean;
  recipes?: FlowRecipe[] | null;
  starters?: { key: string; name: string; description: string; when_to_use?: string }[];
  recipePick?: string | null;
  onRecipePick?: (recipeId: string | null) => void;
  datasetId?: string;
  projectHref: string;
  question: string;
  setQuestion: (value: string) => void;
  mode: 'ask' | 'plan' | 'agent';
  setMode: (value: 'ask' | 'plan' | 'agent') => void;
  send: (text?: string) => void;
  /** Opens the survey-pass setup card (Paper 11b) without sending to the agent. */
  onSurveyPass?: (ask: string) => void;
  sourcesHref: string;
  columns: string[] | null;
  attachments: AgentLoopAttachment[];
  onAttach: (list: FileList | null) => void;
  onRemoveAttachment: (filename: string) => void;
  attachError: string | null;
  sourceColumn?: string | null;
  sourceSelection?: ChatSourceSelection;
  onSourceSelection?: (next: ChatSourceSelection) => void;
}) {
  const name = file?.original_filename || 'this file';
  return (
    <section className="flow-thread chat-stage">
      {ready && datasetId && sourceColumn && sourceSelection && onSourceSelection ? (
        <ChatSourcePicker
          datasetId={datasetId}
          column={sourceColumn}
          selection={sourceSelection}
          onChange={onSourceSelection}
        />
      ) : null}
      {!ready ? (
        <div className="chat-hero">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-4 w-full max-w-lg" />
          <div className="chat-starters">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-24 w-full" />
            ))}
          </div>
        </div>
      ) : asker ? (
        <AskerEmptyLanding
          question={question}
          setQuestion={setQuestion}
          send={send}
          columns={columns}
          attachments={attachments}
          onAttach={onAttach}
          onRemoveAttachment={onRemoveAttachment}
          attachError={attachError}
        />
      ) : (
        <div className="chat-hero">
          <div className="chat-hero-copy">
            <div className="chat-kicker">
              <i />
              Tensr agent
            </div>
            <h1>What do you want to find out?</h1>
            <p>{chatLead(file)}</p>
          </div>
          {file ? (
            <div className="chat-starters">
              {chatStarters(file).map((starter, index) => (
                <Button
                  key={starter.prompt}
                  className="chat-starter whitespace-normal items-start h-auto"
                  type="button"
                  data-featured={starter.survey ? 'true' : undefined}
                  disabled={starter.survey && !datasetId}
                  onClick={() =>
                    starter.survey ? onSurveyPass?.(starter.prompt) : send(starter.prompt)
                  }
                >
                  <span className="chat-starter-mark">
                    <StarterIcon index={index} />
                  </span>
                  <span className="chat-starter-copy">
                    <strong>{starter.title}</strong>
                    <span>{starter.detail}</span>
                  </span>
                </Button>
              ))}
            </div>
          ) : (
            <Link className="flow-btn" href={sourcesHref}>
              Open sources
            </Link>
          )}
          <div className="chat-ask">
            <FlowComposer
              layout="hero"
              value={question}
              onChange={setQuestion}
              onSend={send}
              placeholder={
                file
                  ? `Ask about ${name}, or describe what you need. Type @ to point at a column.`
                  : 'Add a file on Sources, then ask about it.'
              }
              mode={mode}
              onMode={setMode}
              showModes
              columns={columns}
              attachments={attachments}
              onAttach={onAttach}
              onRemoveAttachment={onRemoveAttachment}
              attachError={attachError}
              sentWith={recipeSentLabels(recipes, recipePick)}
              recipePicker={
                onRecipePick
                  ? {
                      recipes: composerRecipeOptions(recipes, starters),
                      selectedId: recipePick ?? null,
                      onChange: onRecipePick,
                    }
                  : null
              }
            />
            <div className="chat-sources">
              <span>Can also read</span>
              <Badge tone="soon">Another project · coming soon</Badge>
              <Badge tone="soon">The web · coming soon</Badge>
              <Link href={sourcesHref}>+ Add source</Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function ChatScreen({
  project,
  datasets,
  ready,
  asker = false,
  pendingAsk,
  onAsked,
  onChanged,
  onReportUpdated,
}: {
  project?: FlowProject;
  datasets: DatasetRow[];
  ready: boolean;
  asker?: boolean;
  pendingAsk?: string | null;
  onAsked?: () => void;
  onChanged?: () => void;
  onReportUpdated?: () => void;
}) {
  const router = useRouter();
  const datasetId =
    project?.active_dataset_id ||
    (() => {
      const row =
        datasets.find(item => item.project_id === project?.id) ||
        datasets.find(item => Boolean(datasetRowId(item)));
      return row ? datasetRowId(row) : undefined;
    })();
  const columnsQuery = useDatasetColumns(datasetId);
  const columns = useMemo(() => {
    if (!datasetId) return [] as string[];
    if (!columnsQuery.data) return columnsQuery.isPending ? null : [];
    return (columnsQuery.data.columns || [])
      .filter(column => column.name && !isInternalColumn(column.name, column))
      .map(column => column.name || '');
  }, [datasetId, columnsQuery.data, columnsQuery.isPending]);
  const columnLabels = useMemo(() => {
    if (!columnsQuery.data) return [];
    return (columnsQuery.data.columns || [])
      .filter(column => column.name)
      .map(column => ({
        name: column.name || '',
        label: column.label,
        value_labels: column.value_labels,
      }));
  }, [columnsQuery.data]);
  const audiencesQuery = useDatasetAudiences(asker ? datasetId : null);
  const askerAudiences = (audiencesQuery.data?.audiences || [])
    .map(item => ({
      name: String(item.name || '').trim(),
      label: String(item.label || item.name || '').trim(),
      description: String(item.description || '').trim(),
    }))
    .filter(item => item.label);
  const [recipes, setRecipes] = useState<FlowRecipe[] | null>(null);
  const [reportedRun, setReportedRun] = useState('');
  const file = chatFile(project, datasets);
  const projectHref = project ? `/flow/p/${project.id}` : '/flow';
  const chatProjectId = project?.id || '';
  const [outputStyle] = useOutputStyle(chatProjectId, project?.output_style);
  const reportPins = useProjectPins(chatProjectId, datasetId ? [datasetId] : []);
  const chatSourceColumn = findSourceColumn(columnLabels);
  const [chatSourceSelection, setChatSourceSelection] =
    useState<ChatSourceSelection>(EMPTY_CHAT_SOURCE);
  // Reset the picker when the open file changes (another merge / upload).
  useEffect(() => {
    setChatSourceSelection(EMPTY_CHAT_SOURCE);
  }, [datasetId, chatSourceColumn]);
  const chatSourceScope = chatSourceScopePayload(chatSourceColumn, chatSourceSelection);

  const thread = useAgentThread({
    projectId: chatProjectId,
    datasetId,
    columnNames: columns,
    columnLabels,
    syncAddress: true,
    pendingAsk,
    onAsked,
    onReportUpdated,
    sourceScope: chatSourceScope,
    askOnly: asker,
    onFinished: result => {
      // Coding saves a themes version; put it in use so Tables/Details can see it.
      const codedId = codingDerivedDatasetIdFromToolResults(result.tool_results);
      if (codedId && project?.id) {
        const files = datasets.map(row => ({
          id: datasetRowId(row),
          name: datasetFileLabel(row),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          lineageLabel: row.lineage_label,
          producingOperation: row.producing_operation,
          parentId: row.parent_dataset_id,
          originId: row.origin_dataset_id,
        }));
        const withNext = [
          ...files,
          {
            id: codedId,
            name: codedId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            lineageLabel: 'coded themes',
            producingOperation: 'code_open_text',
          },
        ];
        const adopt = shouldAdoptCodingVersion(
          project.active_dataset_id || datasetId,
          codedId,
          withNext
        );
        if (adopt) {
          void flowJson(`/api/projects/${project.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: codedId }),
          }).then(() => onChanged?.());
          return;
        }
      }
      // A rake / post-stratify saves a weighted version; put it in use for the next ask.
      const weightedId = weightingDerivedDatasetIdFromToolResults(result.tool_results);
      if (weightedId && project?.id) {
        const files = datasets.map(row => ({
          id: datasetRowId(row),
          name: datasetFileLabel(row),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          lineageLabel: row.lineage_label,
          producingOperation: row.producing_operation,
          parentId: row.parent_dataset_id,
          originId: row.origin_dataset_id,
        }));
        const withNext = [
          ...files,
          {
            id: weightedId,
            name: weightedId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            lineageLabel: 'raked',
            producingOperation: 'rake',
          },
        ];
        const adopt = shouldAdoptCodingVersion(
          project.active_dataset_id || datasetId,
          weightedId,
          withNext
        );
        if (adopt) {
          void flowJson(`/api/projects/${project.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: weightedId }),
          }).then(() => onChanged?.());
          return;
        }
      }
      // A segmentation saved its membership as a variable in a new version. Put that version
      // in use so Tables and Details list it, and offer Undo to go back to the file before.
      const segment = segmentVersionFromToolResults(result.tool_results);
      if (segment && project?.id) {
        const previousId = project.active_dataset_id || datasetId || '';
        if (segment.datasetId !== previousId) {
          void flowJson(`/api/projects/${project.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: segment.datasetId }),
          }).then(() => {
            showDatasetVersionUndoToast({
              projectId: project.id,
              previousDatasetId: previousId,
              currentDatasetId: segment.datasetId,
              title: `Now working in the file with ${segment.column}`,
              description: 'Tables and Details list it. Undo goes back to the file before.',
              onRestored: () => onChanged?.(),
            });
            onChanged?.();
          });
          return;
        }
      }
      // A recode, relabel or new variable saved a working version. Put it in use so Responses,
      // Tables and Sources agree on one current file, and offer Undo to go back.
      const editedId = editedVersionFromToolResults(result.tool_results);
      if (editedId && project?.id) {
        const previousId = project.active_dataset_id || datasetId || '';
        if (editedId !== previousId) {
          void flowJson(`/api/projects/${project.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: editedId }),
          }).then(() => {
            announceProjectVersionRestored(project.id, editedId);
            showDatasetVersionUndoToast({
              projectId: project.id,
              previousDatasetId: previousId,
              currentDatasetId: editedId,
              title: 'Now working in the edited file',
              description:
                'Responses, Tables and Sources use it. Undo goes back to the file before.',
              onRestored: () => onChanged?.(),
            });
            onChanged?.();
          });
          return;
        }
      }
      // A rake / edit / stack saves a working version. Refresh so Sources lists it.
      if (toolResultsSavedWorkingVersion(result.tool_results)) onChanged?.();
    },
  });
  const {
    question,
    setQuestion,
    mode,
    setMode,
    send,
    sendWithRecipe,
    recipePick,
    setRecipePick,
    attachments,
    setAttachments,
    attachError,
    attachFiles,
    sessions,
    openSessionId,
    noteSession,
    openChat,
    clearChat,
    setStatus,
    showThread,
    panelOpen,
    setPanelOpen,
    outputReady,
    tableMode,
    title,
    runIds,
    baseNote,
    ledger,
    resultView,
    tables,
    kind,
    structuredTables,
    resultCharts,
    lead,
    footnote,
    resultChecks,
    takeaway,
    stat,
    checks,
    downloads,
  } = thread;
  // TEN-130 C5: overall survey read/story asks open the setup card, not headline_findings.
  const [surveyAsk, setSurveyAsk] = useState<string | null>(null);
  const openSurveyPass = useCallback(
    (ask: string) => {
      const title = ask.trim() || 'Analyse this survey';
      setSurveyAsk(title);
      setQuestion('');
      // TEN-130 C7: put this run in the Chats list so leaving the page is not a dead end.
      if (chatProjectId) {
        void flowJson<{ session_id?: string; title?: string }>(
          `/api/projects/${encodeURIComponent(chatProjectId)}/sessions`,
          {
            method: 'POST',
            body: JSON.stringify({
              title,
              ask: title,
              dataset_id: datasetId || '',
            }),
          }
        )
          .then(created => {
            const sessionId = String(created?.session_id || '').trim();
            if (sessionId) noteSession(sessionId, created?.title || title);
          })
          .catch(() => undefined);
      }
    },
    [chatProjectId, datasetId, noteSession, setQuestion]
  );
  const routeSend = useCallback(
    (text?: string): undefined => {
      return send(text);
    },
    [send]
  );
  const surveyThread = useMemo(() => ({ ...thread, send: routeSend }), [thread, routeSend]);
  const leaveSurveyPass = useCallback(
    (prompt: string) => {
      setSurveyAsk(null);
      send(prompt);
    },
    [send]
  );
  const startNewChat = useCallback(() => {
    setSurveyAsk(null);
    clearChat();
  }, [clearChat]);
  const openChatSession = useCallback(
    (sessionId: string) => {
      setSurveyAsk(null);
      openChat(sessionId);
      if (!chatProjectId) return;
      // Re-open a survey-pass chat onto the setup / progress card (TEN-130 C7).
      void flowJson<{ survey_pass?: { ask?: string }; title?: string; turns?: unknown }>(
        `/api/projects/${encodeURIComponent(chatProjectId)}/sessions/${encodeURIComponent(sessionId)}`
      )
        .then(saved => {
          const ask = String(
            (saved as { survey_pass?: { ask?: string } })?.survey_pass?.ask || saved?.title || ''
          ).trim();
          // Sessions created for Analyse this survey store survey_pass on the state;
          // the public GET may only return turns — fall back to the first user line.
          const fromTurns = Array.isArray((saved as { turns?: { user?: string }[] })?.turns)
            ? String((saved as { turns: { user?: string }[] }).turns[0]?.user || '').trim()
            : '';
          const restored = ask || fromTurns;
          if (
            restored &&
            (/analyse this survey/i.test(restored) ||
              /analyze this survey/i.test(restored) ||
              Boolean((saved as { survey_pass?: unknown }).survey_pass))
          ) {
            setSurveyAsk(restored);
          }
        })
        .catch(() => undefined);
    },
    [chatProjectId, openChat]
  );
  const inReport =
    Boolean(runIds[0] && reportPins.some(pin => pin.runId === runIds[0])) ||
    reportedRun === runIds[0];
  const lettered = ((tables.split('\n')[0] || '').match(/\([A-Z]\)/g) || []).length >= 2;
  const respondents = baseCount(baseNote);
  const addOutputToReport = () => {
    const runId = runIds[0];
    if (!runId || !datasetId || !chatProjectId) {
      setStatus('That result could not be added to the report.');
      return;
    }
    void (async () => {
      let pin = {
        id: `pin-${runId}`,
        runId,
        datasetId,
        // Finding lead — never the generic analysis-type card title.
        headline: (lead || title || '').trim() || title,
        support: takeaway,
        citation: kind,
        afterId: '',
        deck: true,
        topline: true,
        keepLive: true,
        bars: [] as { label: string; percent: number }[],
      };
      const run = await fetchAnalysisRun(runId);
      if (run) {
        const document = runDocument({
          op: run.op,
          title: run.report?.meta?.title,
          report: run.report,
          result: run.result,
          created_at: run.created_at,
        });
        const enriched = enrichPinFromRunDocument(pin, document);
        pin = { ...enriched, datasetId, bars: enriched.bars || [] };
      }
      await savePin(chatProjectId, datasetId, pin);
      setReportedRun(runId);
      setStatus('Added to the report.');
      router.push(analysisSlideHref(projectHref, runId));
    })().catch(() => setStatus('That result could not be added to the report.'));
  };
  const exportRun = (format: 'pdf' | 'docx' | 'html' | 'pptx', label: string) => {
    const stem = title.replace(/[^\w.-]+/g, '-').slice(0, 40) || 'analysis';
    void downloadExport(`/datasets/reports/pipeline/export?format=${format}`, `${stem}.${format}`, {
      method: 'POST',
      body: JSON.stringify({ run_ids: runIds, project_id: chatProjectId || '' }),
    }).catch(() => setStatus(`The ${label} export did not finish. Try again.`));
  };

  const [recipeNote, setRecipeNote] = useState<{
    text: string;
    error?: boolean;
    outputs?: boolean;
  } | null>(null);
  const [recipeBusy, setRecipeBusy] = useState('');
  const [editingRecipe, setEditingRecipe] = useState<FlowRecipe | null>(null);

  const recipesAbort = useRef<AbortController | null>(null);
  const loadRecipes = useCallback(() => {
    recipesAbort.current?.abort();
    if (!chatProjectId) {
      setRecipes([]);
      return;
    }
    const controller = new AbortController();
    recipesAbort.current = controller;
    const timer = window.setTimeout(() => controller.abort('timeout'), 15000);
    void flowJson<{ recipes?: FlowRecipe[] }>(`/datasets/recipes?project_id=${chatProjectId}`, {
      signal: controller.signal,
    })
      .then(page => {
        if (recipesAbort.current !== controller) return;
        setRecipes(page.recipes || []);
      })
      .catch(err => {
        if (recipesAbort.current !== controller) return;
        const timedOut = controller.signal.reason === 'timeout';
        if (!timedOut && err instanceof DOMException && err.name === 'AbortError') return;
        setRecipes(current => current || []);
      })
      .finally(() => window.clearTimeout(timer));
  }, [chatProjectId]);

  useEffect(() => {
    loadRecipes();
    return () => recipesAbort.current?.abort();
  }, [loadRecipes]);

  const [starters, setStarters] = useState<{ key: string; name: string; description: string }[]>(
    []
  );
  useEffect(() => {
    let cancelled = false;
    void flowJson<{ starters?: { key: string; name: string; description: string }[] }>(
      '/datasets/recipes/starters'
    )
      .then(page => {
        if (!cancelled) setStarters(page.starters || []);
      })
      .catch(() => {
        if (!cancelled) setStarters([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const addStarter = async (key: string, name: string) => {
    if (!project) return;
    setRecipeBusy(`starter:${key}`);
    setRecipeNote(null);
    try {
      await flowJson(`/datasets/recipes/starters/${key}`, {
        method: 'POST',
        body: JSON.stringify({ project_id: project.id }),
      });
      setRecipeNote({ text: `Added “${name}”. Edit it to fit your team.` });
      loadRecipes();
    } catch (err) {
      setRecipeNote({
        text: err instanceof Error ? err.message : 'The recipe did not save.',
        error: true,
      });
    } finally {
      setRecipeBusy('');
    }
  };

  const pickComposerRecipe = (pickId: string | null) => {
    if (!pickId || !starterKeyFromPickId(pickId) || !project) {
      setRecipePick(pickId);
      return;
    }
    setRecipeBusy(pickId);
    void resolveComposerRecipePick(pickId, {
      projectId: project.id,
      existingRecipes: recipes || [],
    })
      .then(resolved => {
        if (resolved) setRecipePick(resolved);
        loadRecipes();
      })
      .catch(err => {
        setRecipeNote({
          text: err instanceof Error ? err.message : 'Could not add that starter recipe.',
          error: true,
        });
        setRecipePick(null);
      })
      .finally(() => setRecipeBusy(''));
  };

  const saveRecipe = async (name: string, ids: string[]) => {
    if (!project) return;
    if (!ids.length) {
      setRecipeNote({ text: 'Ask for an analysis first. Its run can then be saved as a recipe.' });
      return;
    }
    setRecipeBusy('save');
    setRecipeNote(null);
    try {
      const runs = await Promise.all(
        ids.map(id =>
          flowJson<{ op?: string; body?: Record<string, unknown> }>(`/datasets/analysis-runs/${id}`)
        )
      );
      const ops = recipeOpsFromRuns(runs);
      if (!ops.length) throw new Error('This run has no steps Tensr can replay.');
      await flowJson('/datasets/recipes', {
        method: 'POST',
        body: JSON.stringify({
          project_id: project.id,
          name: name.slice(0, 120) || 'Recipe',
          ops: [{ op: 'import', role: 'survey' }, ...ops],
          created_from: 'history',
        }),
      });
      setRecipeNote({ text: `Saved “${name}” as a recipe. Run it on any file from Recipes.` });
      loadRecipes();
    } catch (err) {
      setRecipeNote({
        text: err instanceof Error ? err.message : 'The recipe did not save.',
        error: true,
      });
    } finally {
      setRecipeBusy('');
    }
  };

  const runRecipe = async (recipe: FlowRecipe) => {
    if (!recipe.recipe_id) return;
    if (!datasetId) {
      setRecipeNote({ text: 'Open a file on Sources, then run the recipe on it.', error: true });
      return;
    }
    setRecipeBusy(recipe.recipe_id);
    setRecipeNote(null);
    try {
      const out = await flowJson<{
        run_ids?: string[];
        dataset_id?: string;
        has_instructions?: boolean;
      }>(`/datasets/recipes/${recipe.recipe_id}/versions/${recipe.version || 1}/run`, {
        method: 'POST',
        body: JSON.stringify({ dataset_id: datasetId }),
      });
      const count = out.run_ids?.length || 0;
      const label = recipe.name || 'Recipe';
      // The steps replay the same way every time. Its instructions are for the
      // assistant, so it is asked to follow them in the chat on this file.
      const followsInstructions = Boolean(out.has_instructions && recipe.recipe_id);
      if (followsInstructions && recipe.recipe_id) {
        sendWithRecipe(recipeRunMessage(label), recipe.recipe_id);
      }
      setRecipeNote({
        text: followsInstructions
          ? `Ran “${label}” on ${file?.original_filename || 'the open file'}${count ? `. ${count} output${count === 1 ? '' : 's'} saved` : ''}. Tensr is now following its instructions in the chat.`
          : count
            ? `Ran “${label}” on ${file?.original_filename || 'the open file'}. ${count} output${count === 1 ? '' : 's'} saved.`
            : `Ran “${label}”. The new working version is on Sources.`,
        outputs: count > 0,
      });
    } catch (err) {
      setRecipeNote({
        text: err instanceof Error ? err.message : 'The recipe did not run.',
        error: true,
      });
    } finally {
      setRecipeBusy('');
    }
  };

  return (
    <div
      className={
        (showThread
          ? panelOpen && outputReady
            ? 'flow-split'
            : 'flow-split no-output'
          : 'flow-split chat-empty') + (asker ? ' is-asker' : '')
      }
    >
      {asker ? (
        <AskerRail
          audiences={askerAudiences}
          chats={sessions}
          openSessionId={openSessionId}
          onOpen={openChatSession}
          onNew={startNewChat}
        />
      ) : (
        <aside className="flow-rail">
          <Button className="chat-new" type="button" onClick={startNewChat}>
            <NavIcon kind="plus" /> New chat
          </Button>
          <div className="flow-muted chat-label">Chats</div>
          {sessions === null ? (
            <Skeleton className="h-16 w-full" />
          ) : sessions.length === 0 ? (
            <div className="chat-empty-note">
              <div>No chats yet</div>
              <p>Your first question starts one. Every run is also kept in Outputs.</p>
            </div>
          ) : (
            sessions.map(session => (
              <Button
                key={session.session_id}
                className="chat-item"
                type="button"
                data-active={session.session_id === openSessionId}
                onClick={() => openChatSession(session.session_id)}
              >
                <ChatRowLabel title={chatTitle(session)} session={session} showCheck={!asker} />
              </Button>
            ))
          )}
          <div className="chat-recipe-head">
            <span className="flow-muted">Recipes</span>
            <Button
              className="chat-recipe-add"
              type="button"
              aria-label="Save this run as a recipe"
              title={runIds.length ? 'Save this run as a recipe' : 'Ask for an analysis first'}
              disabled={recipeBusy === 'save'}
              onClick={() => void saveRecipe(title, runIds)}
            >
              +
            </Button>
          </div>
          {recipes === null ? (
            <Skeleton className="h-8 w-full" />
          ) : (
            <>
              {recipes.map((recipe, recipeIndex) => {
                const steps = Array.isArray(recipe.ops)
                  ? recipe.ops.filter(step => (step as { op?: string } | null)?.op !== 'import')
                      .length
                  : 0;
                return (
                  <div
                    key={
                      recipe.recipe_id
                        ? `${recipe.recipe_id}:${recipeIndex}`
                        : `recipe-${recipeIndex}`
                    }
                  >
                    <div className="chat-recipe-row">
                      <Button
                        className="chat-recipe"
                        type="button"
                        disabled={Boolean(recipeBusy)}
                        title={`Run on ${file?.original_filename || 'the open file'}`}
                        onClick={() => void runRecipe(recipe)}
                      >
                        <span>{recipe.name || 'Recipe'}</span>
                        <span className="chat-recipe-steps">
                          {recipeBusy === recipe.recipe_id
                            ? 'Running…'
                            : `${steps} step${steps === 1 ? '' : 's'} · Run`}
                        </span>
                      </Button>
                      <Button
                        className="chat-recipe-edit"
                        type="button"
                        disabled={Boolean(recipeBusy)}
                        aria-label={`Edit ${recipe.name || 'recipe'}`}
                        onClick={() => setEditingRecipe(recipe)}
                      >
                        Edit
                      </Button>
                    </div>
                    {recipe.applies_as_house_style ? (
                      <span className="chat-recipe-house">House style</span>
                    ) : null}
                  </div>
                );
              })}
              {recipes.length === 0 ? (
                <p className="flow-muted chat-recipe-hint">
                  Save any run as a recipe, then run it on another file. Edit a recipe to add
                  standing instructions.
                </p>
              ) : null}
              {starters
                .filter(
                  starter =>
                    !recipes.some(
                      recipe =>
                        (recipe.name || '').trim().toLowerCase() === starter.name.toLowerCase()
                    )
                )
                .map(starter => (
                  <Button
                    key={starter.key}
                    className="chat-recipe chat-recipe-starter"
                    type="button"
                    disabled={Boolean(recipeBusy) || !project}
                    title={starter.description}
                    aria-label={`Add the ${starter.name} starter recipe`}
                    onClick={() => void addStarter(starter.key, starter.name)}
                  >
                    <span>{starter.name}</span>
                    <span className="chat-recipe-steps">
                      {recipeBusy === `starter:${starter.key}` ? 'Adding…' : 'Starter · Add'}
                    </span>
                  </Button>
                ))}
            </>
          )}
          {recipeNote ? (
            <p
              className={
                recipeNote.error ? 'flow-error chat-recipe-note' : 'flow-muted chat-recipe-note'
              }
            >
              {recipeNote.text}{' '}
              {recipeNote.outputs ? (
                <Link href={analysisReportHref(projectHref)}>Open Outputs</Link>
              ) : null}
            </p>
          ) : null}
          <RecipeEditorDialog
            recipe={editingRecipe}
            open={Boolean(editingRecipe)}
            onOpenChange={open => {
              if (!open) setEditingRecipe(null);
            }}
            canRun={Boolean(datasetId)}
            runBusy={Boolean(editingRecipe?.recipe_id && recipeBusy === editingRecipe.recipe_id)}
            onRun={() => {
              if (editingRecipe) void runRecipe(editingRecipe);
            }}
            onSaved={saved => {
              setEditingRecipe(null);
              setRecipeNote({
                text: saved.applies_as_house_style
                  ? `Saved “${saved.name}” with instructions. It is the house style for leads and reports.`
                  : `Saved “${saved.name}” with standing instructions.`,
              });
              loadRecipes();
            }}
          />
        </aside>
      )}
      {surveyAsk && datasetId ? (
        <SurveyAnalysisChat
          datasetId={datasetId}
          fileName={file?.original_filename}
          projectHref={projectHref}
          ask={surveyAsk}
          onAsk={leaveSurveyPass}
        />
      ) : showThread ? (
        <>
          <section className="flow-thread">
            {datasetId && chatSourceColumn ? (
              <ChatSourcePicker
                datasetId={datasetId}
                column={chatSourceColumn}
                selection={chatSourceSelection}
                onChange={setChatSourceSelection}
              />
            ) : null}
            <AgentThreadColumn
              thread={surveyThread}
              projectHref={projectHref}
              recipes={recipes}
              starters={starters}
              onRecipePick={pickComposerRecipe}
              placeholder={
                asker
                  ? 'Ask about reach, profiles or comparisons…'
                  : 'Ask a follow-up... Type @ to point at a column.'
              }
            />
          </section>
          <FlowSidePanel
            id="chat-output"
            defaultWidth={440}
            className="flow-output"
            hidden={!panelOpen || !outputReady}
          >
            {outputReady && tableMode ? (
              <>
                <div className="output-tabs">
                  <span className="output-tab">{outputTableTabLabel(title)}</span>
                  {runIds.length && !asker ? (
                    <Button
                      className="flow-btn output-tab-export"
                      type="button"
                      onClick={() => exportRun('pdf', 'PDF')}
                    >
                      Export
                    </Button>
                  ) : null}
                  <Button
                    className="output-close"
                    type="button"
                    aria-label="Close output"
                    onClick={() => setPanelOpen(false)}
                  >
                    ×
                  </Button>
                </div>
                <div className="output-body output-table-body">
                  <div className="output-explain-head">
                    <div>
                      <h2>{title}</h2>
                      {baseNote ? <p className="flow-muted output-base">{baseNote}</p> : null}
                    </div>
                    <ExplainThisPanel
                      title={title}
                      lead={takeaway || lead}
                      footnote={footnote}
                      checks={resultChecks}
                      checkItems={checks}
                      baseNote={baseNote}
                      projectId={chatProjectId || undefined}
                      datasetId={datasetId || undefined}
                    />
                  </div>
                  <div className="report-chips">
                    <span className="report-chip">
                      Weight{' '}
                      <span className="ink">
                        {weightChipName(
                          resultView.weight,
                          String(ledger.weight || ''),
                          columnLabels
                        )}
                      </span>
                    </span>
                    {lettered ? (
                      <span className="report-chip">
                        Sig <span className="ink">95%, letters</span>
                      </span>
                    ) : null}
                  </div>
                  <FlowMarkdown className="output-table">{tables}</FlowMarkdown>
                  {lettered ? (
                    <p className="flow-muted output-base">
                      Letters show the value is significantly higher than that column at 95%.
                    </p>
                  ) : null}
                </div>
                <div className="output-trace">
                  <span>
                    {respondents
                      ? `Traced to ${respondents} respondents`
                      : 'Traced to the open file'}
                    {file?.original_filename ? ` in ${file.original_filename}` : ''}
                  </span>
                  {asker ? null : (
                    <Link href={outputOpenHref(projectHref, kind, runIds[0] || '')}>
                      {kind === 'Funnel' ? 'Open' : 'Open in Tables'}
                    </Link>
                  )}
                </div>
              </>
            ) : outputReady ? (
              <>
                <div className="output-lead">
                  <div className="output-kicker">
                    <span className="output-badge">{kind}</span>
                    <span className="flow-muted">Agent chat</span>
                    <Button
                      className="output-close"
                      type="button"
                      aria-label="Close output"
                      onClick={() => setPanelOpen(false)}
                    >
                      ×
                    </Button>
                  </div>
                  <h2>{title}</h2>
                  {baseNote && !structuredTables.length && !resultCharts.length ? (
                    <p className="flow-muted output-base">{baseNote}</p>
                  ) : null}
                </div>
                <div className="output-body">
                  {structuredTables.length || resultCharts.length || resultView.duplication ? (
                    <AnalysisResult
                      lead={lead}
                      tables={structuredTables}
                      charts={resultCharts}
                      footnote={footnote}
                      checks={resultChecks}
                      script={resultView.script}
                      rCheck={resultView.rCheck}
                      rStatement={resultView.rStatement}
                      rReason={resultView.rReason}
                      runId={runIds[0]}
                      datasetId={datasetId || undefined}
                      projectId={chatProjectId || undefined}
                      duplication={resultView.duplication}
                      audience={resultView.audience}
                      outputStyle={outputStyle}
                      projectDecimalPlaces={
                        normalizeProjectTableSettings(project?.table_settings).decimals
                          ?.decimal_places ?? null
                      }
                      metrics={resultView.metrics}
                      writeUp={resultView.writeUp}
                    />
                  ) : (
                    <>
                      {tables ? (
                        <FlowMarkdown className="output-table">{tables}</FlowMarkdown>
                      ) : null}
                      {stat ? (
                        <div>
                          <div className="flow-muted">Key stat</div>
                          <div>{stat}</div>
                        </div>
                      ) : null}
                    </>
                  )}
                  {structuredTables.length || resultCharts.length ? null : checks.length ? (
                    <div>
                      <div className="flow-muted">Checks</div>
                      <div className="report-chips">
                        {checks.map(check => (
                          <span
                            key={check.label}
                            className={check.warn ? 'report-chip warn' : 'report-chip'}
                          >
                            {check.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="flow-row">
                    <Link
                      className="flow-btn primary"
                      href={
                        inReport && runIds[0]
                          ? analysisSlideHref(projectHref, runIds[0])
                          : runIds[0]
                            ? analysisReportHref(projectHref, runIds[0])
                            : analysisReportHref(projectHref)
                      }
                    >
                      {inReport ? 'Open in report' : 'Open'}
                    </Link>
                    {structuredTables.length ? (
                      <Button
                        className="flow-btn"
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(
                            documentStyled(
                              {
                                title,
                                op: kind,
                                summary: takeaway,
                                base: respondents ? Number(respondents.replace(/,/g, '')) : null,
                                createdAt: '',
                                tables: structuredTables,
                                checks: resultChecks,
                                script: resultView.script,
                              },
                              outputStyle
                            )
                          )
                        }
                      >
                        Copy {OUTPUT_STYLES[outputStyle].label}
                      </Button>
                    ) : null}
                  </div>
                  {asker ? null : (
                    <div>
                      <div className="flow-muted">Used in</div>
                      {inReport && runIds[0] ? (
                        <div className="output-used-links">
                          <Link
                            className="output-used-link"
                            href={`/flow/p/${chatProjectId}/report?pane=overview`}
                          >
                            <strong>Report · Key findings</strong>
                            <span>{title || 'Finding'}</span>
                          </Link>
                          <Link
                            className="output-used-link"
                            href={analysisSlideHref(projectHref, runIds[0])}
                          >
                            <strong>Client deck · slide</strong>
                            <span>{title || 'Pinned output'}</span>
                          </Link>
                        </div>
                      ) : (
                        <span className="output-badge">This chat · not in the report yet</span>
                      )}
                    </div>
                  )}
                  {!asker && (downloads.length > 0 || runIds.length > 0) ? (
                    <div className="output-export">
                      <div className="flow-muted">Export</div>
                      <div className="flow-row">
                        {runIds.length
                          ? (
                              [
                                ['pptx', 'PowerPoint'],
                                ['pdf', 'PDF'],
                                ['docx', 'Word'],
                                ['html', 'HTML'],
                              ] as const
                            ).map(([format, label]) => (
                              <Button
                                key={format}
                                className="flow-btn output-format"
                                type="button"
                                onClick={() => exportRun(format, label)}
                              >
                                {label}
                              </Button>
                            ))
                          : null}
                        {downloads.map(file => (
                          <Button
                            key={file.key}
                            className="flow-btn"
                            type="button"
                            onClick={() => void openSignedDownload(file)}
                          >
                            {file.filename}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
                {asker ? null : (
                  <div className="output-foot">
                    <Button
                      className="flow-btn"
                      type="button"
                      disabled={recipeBusy === 'save'}
                      onClick={() => void saveRecipe(title, runIds)}
                    >
                      {recipeBusy === 'save' ? 'Saving…' : 'Save as recipe'}
                    </Button>
                    <Button
                      className="flow-btn"
                      type="button"
                      disabled={!runIds[0] || !datasetId || inReport}
                      onClick={addOutputToReport}
                    >
                      {inReport ? 'In report' : 'Add to report'}
                    </Button>
                    <Link
                      className="flow-btn primary output-open"
                      href={outputOpenHref(projectHref, kind, runIds[0] || '')}
                    >
                      Open
                    </Link>
                  </div>
                )}
              </>
            ) : null}
          </FlowSidePanel>
        </>
      ) : (
        <EmptyChat
          asker={asker}
          file={file}
          ready={ready}
          question={question}
          setQuestion={setQuestion}
          mode={mode}
          setMode={setMode}
          send={routeSend}
          onSurveyPass={openSurveyPass}
          sourcesHref={`${projectHref}/sources`}
          datasetId={datasetId}
          projectHref={projectHref}
          columns={columns}
          attachments={attachments}
          onAttach={attachFiles}
          onRemoveAttachment={filename =>
            setAttachments(current => current.filter(item => item.filename !== filename))
          }
          attachError={attachError}
          recipes={recipes}
          starters={starters}
          recipePick={recipePick}
          onRecipePick={pickComposerRecipe}
          sourceColumn={chatSourceColumn}
          sourceSelection={chatSourceSelection}
          onSourceSelection={setChatSourceSelection}
        />
      )}
    </div>
  );
}

function SidePanel({ datasetId }: { datasetId?: string }) {
  const [question, setQuestion] = useState('');
  const [phase, setPhase] = useState<'idle' | 'warming' | 'error' | 'done'>('idle');
  const [note, setNote] = useState('');
  const ask = async () => {
    if (phase === 'warming' || !question.trim()) return;
    const text = question;
    setPhase('warming');
    setNote('Thinking…');
    try {
      await runAgentLoop({
        message: text,
        mode: 'ask',
        datasetId: datasetId || null,
        agentVersion: 'v2',
      });
      setPhase('done');
      setNote('');
    } catch (err) {
      setPhase('error');
      setNote(
        err instanceof Error
          ? err.message
          : 'The side panel could not finish. The question is still here.'
      );
    }
  };
  return (
    <aside className="flow-output">
      <h2>Ask</h2>
      <Textarea
        className="flow-text"
        value={question}
        onChange={event => setQuestion(event.target.value)}
      />
      <Button
        className="flow-btn"
        type="button"
        disabled={phase === 'warming'}
        onClick={() => void ask()}
      >
        Ask about the open table
      </Button>
      {phase === 'warming' ? <p>Thinking…</p> : null}
      {phase === 'error' ? <p className="flow-error">{note}</p> : null}
    </aside>
  );
}

function fileChoices(
  rows: {
    dataset_id?: string;
    id?: string;
    original_filename?: string;
    source_filenames?: string[];
  }[],
  selected: string
): { value: string; label: string }[] {
  const options = rows.map(row => ({
    value: datasetRowId(row),
    label: datasetFileLabel(row),
  }));
  // Keep the version in use first so the picker matches Sources / Chat.
  if (selected) {
    const rest = options.filter(option => option.value !== selected);
    const active = options.find(option => option.value === selected);
    if (active) return [active, ...rest];
    return [{ value: selected, label: rememberedFileName(selected) || 'Opening file' }, ...rest];
  }
  return options;
}

function ResponsesScreen({
  project,
  datasets,
  ready = true,
  onChanged,
}: {
  project?: FlowProject;
  datasets: DatasetRow[];
  ready?: boolean;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const projectKey = project?.id || '';
  const projectFiles = datasets.filter(row => row.project_id === project?.id && datasetRowId(row));
  // Prefer the project's active version; never an arbitrary older "Segment membership" row.
  const fallback =
    projectFiles.find(row => datasetRowId(row) === project?.active_dataset_id) ||
    projectFiles.find(row => !row.parent_dataset_id) ||
    projectFiles[0];
  const projectActiveId = project?.active_dataset_id || '';
  // The project's current version is the one source of truth. A pick made here lasts only until
  // the project's current version changes (a save, an Undo, or a change on Details).
  useEffect(() => setChosenId(null), [projectKey, projectActiveId]);
  const datasetId = chosenId || projectActiveId || (fallback ? datasetRowId(fallback) : '');
  const [tab, setTab] = useState<'sheet' | 'notebook' | 'evidence' | 'themes'>('sheet');
  const [columns, setColumns] = useState<FlowColumn[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [variableNames, setVariableNames] = useState<string[]>([]);
  const [preview, setPreview] = useState<unknown[][]>([]);
  const [pageOffset, setPageOffset] = useState(0);
  const [rowTotal, setRowTotal] = useState(0);
  const [confirmedLoops, setConfirmedLoops] = useState<LoopDefinition[]>([]);
  const [sheetLevel, setSheetLevel] = useState('respondent');
  const pageSize = 50;
  const [query, setQuery] = useState('');
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  const [draggingCol, setDraggingCol] = useState<string | null>(null);
  const [dropTargetCol, setDropTargetCol] = useState<string | null>(null);
  const [sortCol, setSortCol] = useState<{ index: number; dir: 'asc' | 'desc' } | null>(null);
  const [editingCell, setEditingCell] = useState<{
    index: number;
    column: string;
    value: string;
  } | null>(null);
  const [colMenu, setColMenu] = useState<{
    name: string;
    field: string;
    index: number;
    x: number;
    y: number;
  } | null>(null);
  const [sheetNote, setSheetNote] = useState('');
  const [filterByQuestion, setFilterByQuestion] = useState('');
  const [sessions, setSessions] = useState<FlowSession[] | null>(null);
  const [specs, setSpecs] = useState<
    { id: string; label: string; note?: string; number?: number }[] | null
  >(null);
  const [sheetPhase, setSheetPhase] = useState<'loading' | 'ready' | 'error' | 'empty'>('loading');
  const [sheetAttempt, setSheetAttempt] = useState(0);
  const [selectedCol, setSelectedColState] = useState(0);
  const [colPicked, setColPicked] = useState(false);
  const [frameName, setFrameName] = useState('');
  const setSelectedCol = (index: number) => {
    setFrameName('');
    setColPicked(true);
    setSelectedColState(index);
  };
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [side, setSide] = useState<'agent' | 'variable' | 'evidence'>('variable');
  const [showStats, setShowStats] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<FlowFilter[]>([]);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [reviewTheme, setReviewTheme] = useState('');
  // The theme last reviewed reopens with its new counts once the coded version is in use.
  const [reopenTheme, setReopenTheme] = useState('');
  const filtersKey = JSON.stringify(filters);
  const sheetOffset = filters.length ? 0 : pageOffset;
  const sheetLimit = filters.length ? 1000 : pageSize;
  const sheetKey = `${datasetId || ''}:${pageOffset}:${filtersKey}`;
  const [valueFilter, setValueFilter] = useState<string | null>(null);
  const [anovaOpen, setAnovaOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [sheetWeight, setSheetWeight] = useState('');
  const [weightColumns, setWeightColumns] = useState<string[]>([]);
  const [mergeSmall, setMergeSmall] = useState<{
    field: string;
    label: string;
  } | null>(null);
  const [backCode, setBackCode] = useState<{ field: string } | null>(null);
  const [translateOpenEnd, setTranslateOpenEnd] = useState<{
    field: string;
    label: string;
  } | null>(null);
  const [dataChecksOpen, setDataChecksOpen] = useState(false);
  const [missingDataOpen, setMissingDataOpen] = useState(false);
  const [columnPrompt, setColumnPrompt] = useState<null | {
    title: string;
    submitLabel: string;
    fields: { id: string; label: string; placeholder?: string }[];
    run: (values: Record<string, string>) => void;
  }>(null);
  const metaColumnsRef = useRef<FlowColumn[]>([]);
  const [newVariableOpen, setNewVariableOpen] = useState(false);
  const [columnCounts, setColumnCounts] = useState<Record<string, FileWideColumnPage>>({});
  const fileWideLoadedKeys = useRef(new Set<string>());
  const [columnDeps, setColumnDeps] = useState<ColumnDependencies | null>(null);
  const [removedCases, setRemovedCases] = useState<RemovedCase[]>([]);
  const [restoringCases, setRestoringCases] = useState(false);
  const [showLineage, setShowLineage] = useState(false);
  const surveyCell = useSurveyCell();
  const evidenceSheet = useEvidenceSheet();
  const sheetRef = useRef<HTMLDivElement>(null);
  const focusApplied = useRef('');
  const lineageRef = useRef<HTMLDivElement>(null);
  const sheetQuery = useResponsesSheetPage(
    datasetId,
    sheetOffset,
    sheetLimit,
    filtersKey,
    Boolean(datasetId) && (ready || Boolean(projectKey))
  );
  useEffect(() => {
    if (surveyCell) setSide('evidence');
  }, [surveyCell]);
  useEffect(() => {
    if (!evidenceSheet.focus) return;
    sheetRef.current?.querySelector('[data-evidence="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [evidenceSheet.focus]);
  useEffect(() => {
    if (!datasetId) {
      setColumns([]);
      setHeaders([]);
      setVariableNames([]);
      setPreview([]);
      setRowTotal(0);
      setSheetPhase(ready && projectKey ? 'empty' : 'loading');
      return;
    }
    if (sheetQuery.data) {
      const next = sheetQuery.data;
      const sheetColumns = next.columns as FlowColumn[];
      const byName = new Map(metaColumnsRef.current.map(column => [column.name, column]));
      const merged = sheetColumns.map(column => {
        const meta = byName.get(column.name);
        if (!meta) return column;
        return {
          ...column,
          user_hidden: column.user_hidden ?? meta.user_hidden,
          column_kind: column.column_kind || meta.column_kind,
          role: column.role || meta.role,
        };
      });
      for (const meta of metaColumnsRef.current) {
        if (meta.user_hidden && !merged.some(column => column.name === meta.name)) {
          merged.push(meta);
        }
      }
      setColumns(merged);
      setHeaders(next.headers);
      setVariableNames(next.variableNames);
      setPreview(next.rows);
      setRowTotal(next.n);
      setSheetPhase('ready');
      return;
    }
    if (sheetQuery.isError) {
      setPreview([]);
      setHeaders([]);
      setSheetPhase('error');
      return;
    }
    setSheetPhase('loading');
  }, [datasetId, ready, projectKey, sheetQuery.data, sheetQuery.isError, sheetQuery.dataUpdatedAt]);
  useEffect(() => {
    if (!sheetAttempt) return;
    void sheetQuery.refetch();
    // sheetAttempt is the retry trigger; refetch identity is stable enough here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetAttempt]);
  useEffect(() => {
    if (!datasetId) {
      setWeightColumns([]);
      setSheetWeight('');
      return;
    }
    let cancelled = false;
    void fetchDatasetMetadata<{
      columns?: {
        name?: string;
        label?: string;
        role?: string | null;
        column_kind?: string | null;
        producing_operation?: string | null;
        user_hidden?: boolean | null;
      }[];
      weight_columns?: string[];
      active_weight_column?: string | null;
    }>(queryClient, datasetId)
      .then(meta => {
        if (cancelled) return;
        metaColumnsRef.current = (meta.columns || [])
          .filter(column => column.name)
          .map(column => ({
            name: String(column.name),
            label: column.label,
            role: column.role,
            column_kind: column.column_kind,
            producing_operation: column.producing_operation,
            user_hidden: column.user_hidden,
          }));
        setColumns(current => {
          if (!current.length) return current;
          const byName = new Map(metaColumnsRef.current.map(column => [column.name, column]));
          const merged = current.map(column => {
            const found = byName.get(column.name);
            if (!found) return column;
            return {
              ...column,
              user_hidden: column.user_hidden ?? found.user_hidden,
              column_kind: column.column_kind || found.column_kind,
              role: column.role || found.role,
            };
          });
          for (const found of metaColumnsRef.current) {
            if (found.user_hidden && !merged.some(column => column.name === found.name)) {
              merged.push(found);
            }
          }
          return merged;
        });
        const listed = tableWeightChoices(meta.weight_columns, meta.active_weight_column || '');
        const fromRole = (meta.columns || [])
          .filter(
            (
              column
            ): column is {
              name: string;
              label?: string;
              role?: string | null;
              column_kind?: string | null;
              producing_operation?: string | null;
            } =>
              Boolean(column.name) &&
              isTableWeightColumn(
                {
                  name: column.name || '',
                  label: column.label,
                  role: column.role || undefined,
                  column_kind: column.column_kind,
                  producing_operation: column.producing_operation,
                },
                listed
              )
          )
          .map(column => column.name);
        const choices = tableWeightChoices(
          [...listed, ...fromRole],
          meta.active_weight_column || ''
        );
        setWeightColumns(choices);
        const active = meta.active_weight_column || '';
        setSheetWeight(active && active !== '_weight' ? active : '');
      })
      .catch(() => {
        if (cancelled) return;
        setWeightColumns([]);
        setSheetWeight('');
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);
  useEffect(() => {
    if (!project) return;
    void fetchProjectSessions(queryClient, project.id)
      .then(rows => setSessions(sortSessionsByRecency((rows || []) as FlowSession[])))
      .catch(() => setSessions([]));
  }, [project]);
  const projectFileIds = datasets
    .filter(row => row.project_id === project?.id)
    .map(row => datasetRowId(row))
    .filter(Boolean);
  const responsesFileKey = namedProjectFileKey(projectFileIds, ready);
  useEffect(() => {
    if (!datasetId || !project?.id) return;
    // Prefer the named-file path; never owner-scan while project files are unknown (TEN-55).
    if (responsesFileKey === null) return;
    const fileIds = responsesFileKey ? responsesFileKey.split(',') : [];
    void loadProjectTables(project.id, datasetId, { fileIds, client: queryClient })
      .then(rows =>
        setSpecs(
          rows.map(row => ({
            id: `${row.datasetId}:${row.id}`,
            label: row.label,
            note: tableFileNote(row, datasetId),
            number: row.number,
          }))
        )
      )
      .catch(() => setSpecs([]));
  }, [datasetId, responsesFileKey, project?.id, ready, queryClient]);

  const names = headers.length ? headers : columns.map(column => column.label || column.name);
  const needle = query.trim().toLowerCase();
  const visibleNames = names
    .map((name, index) => ({ name, index }))
    .filter(column => !isInternalColumn(column.name, column));
  const headerHits = visibleNames.filter(
    column => !needle || column.name.toLowerCase().includes(needle)
  );
  const shownCols = (headerHits.length ? headerHits : visibleNames).filter(column => {
    if (hiddenCols.includes(column.name)) return false;
    const meta = columns.find(item => item.name === column.name || item.label === column.name);
    return !isUserHiddenColumn(meta || { name: column.name });
  });
  const adoptVersion = (previousId: string, nextId: string, note: string) => {
    if (!nextId || !project?.id) return;
    setChosenId(nextId);
    setSheetNote(note);
    void invalidateDatasetSheetPages(queryClient, previousId);
    void invalidateDatasetSheetPages(queryClient, nextId);
    void flowJson(`/api/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active_dataset_id: nextId }),
    }).then(() => {
      announceProjectVersionRestored(project.id, nextId);
      showDatasetVersionUndoToast({
        projectId: project.id,
        previousDatasetId: previousId,
        currentDatasetId: nextId,
        title: note,
        onRestored: id => {
          setChosenId(id);
          setSheetNote(DATASET_VERSION_RESTORED_NOTE);
          void invalidateDatasetSheetPages(queryClient, id);
          onChanged?.();
        },
      });
      onChanged?.();
    });
  };
  const saveCell = (column: string, previewIndex: number, value: string) => {
    if (!datasetId) return;
    const previousId = datasetId;
    const row = (filters.length ? 0 : pageOffset) + previewIndex;
    void flowJson<{ dataset_id?: string }>(`/datasets/${datasetId}/edit-cell`, {
      method: 'POST',
      body: JSON.stringify({ column, row, value }),
    })
      .then(saved => {
        const next = String(saved.dataset_id || '');
        setEditingCell(null);
        adoptVersion(previousId, next, 'Saved as a new version.');
      })
      .catch(err => setSheetNote(err instanceof Error ? err.message : 'The cell was not saved.'));
  };
  const reviseColumn = (path: string, body: Record<string, unknown>, note: string) => {
    if (!datasetId) return;
    const previousId = datasetId;
    setColMenu(null);
    void flowJson<{ dataset_id?: string }>(`/datasets/${datasetId}/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
      .then(saved => {
        const next = String(saved.dataset_id || '');
        adoptVersion(previousId, next, note);
      })
      .catch(err =>
        setSheetNote(err instanceof Error ? err.message : 'That change was not saved.')
      );
  };
  const addRows = (count = 1) => {
    if (!datasetId) return;
    const previousId = datasetId;
    void flowJson<{ dataset_id?: string }>(`/datasets/${datasetId}/add-rows`, {
      method: 'POST',
      body: JSON.stringify({ count }),
    })
      .then(saved => {
        const next = String(saved.dataset_id || '');
        adoptVersion(previousId, next, 'Row added as a new version.');
      })
      .catch(err => setSheetNote(err instanceof Error ? err.message : 'The row was not added.'));
  };
  const deleteSelectedRows = () => {
    if (!datasetId || selectedRow == null) return;
    const previousId = datasetId;
    const row = (filters.length ? 0 : pageOffset) + selectedRow;
    void flowJson<{ dataset_id?: string }>(`/datasets/${datasetId}/delete-rows`, {
      method: 'POST',
      body: JSON.stringify({ rows: [row] }),
    })
      .then(saved => {
        const next = String(saved.dataset_id || '');
        setSelectedRow(null);
        adoptVersion(previousId, next, 'Row deleted as a new version.');
      })
      .catch(err => setSheetNote(err instanceof Error ? err.message : 'The row was not deleted.'));
  };
  const sourceColumn = findSourceColumn(columns);
  useEffect(() => {
    if (!datasetId) {
      setConfirmedLoops([]);
      setSheetLevel('respondent');
      return;
    }
    let live = true;
    void fetchLoopMetadata(datasetId)
      .then(meta => {
        if (!live) return;
        const loops = (meta.loops || []).filter((loop): loop is LoopDefinition =>
          Boolean(loop && loop.id)
        );
        setConfirmedLoops(loops);
        setSheetLevel(current =>
          loops.some(loop => loop.id === current) ? current : 'respondent'
        );
      })
      .catch(() => {
        if (live) setConfirmedLoops([]);
      });
    return () => {
      live = false;
    };
  }, [datasetId]);
  const columnMeta = (name: string) =>
    columns.find(column => column.name === name || column.label === name);
  const fieldAt = (index: number, header: string) =>
    variableNames[index] || columnMeta(header)?.name || header;
  const firstSubstantive = Math.max(
    0,
    shownCols.findIndex(
      column => columnKind(columnMeta(column.name) || { name: column.name }) !== 'id'
    )
  );
  const pickedCol = colPicked ? selectedCol : firstSubstantive;
  const numericColumns = new Set(
    shownCols
      .filter(column => {
        const values = preview
          .map(row => row[column.index])
          .filter(value => value != null && value !== '' && value !== 'null');
        return values.length > 0 && values.every(isNumberValue);
      })
      .map(column => column.index)
  );
  const activeIndex = shownCols[pickedCol]?.index ?? shownCols[0]?.index ?? 0;
  const shownRows = preview
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => rowPassesFilters(row, names, filters, columns))
    .filter(({ row }) => {
      if (valueFilter != null) {
        const cell = row[activeIndex];
        const text = cell == null || cell === 'null' ? '' : String(cell);
        // Multi-coded cells are pipe-joined; a theme filter matches any part.
        const parts = text
          .split('|')
          .map(part => part.trim())
          .filter(Boolean);
        const needle = String(valueFilter);
        if (needle === '') {
          if (text !== '') return false;
        } else if (!(parts.includes(needle) || text === needle)) {
          return false;
        }
      }
      if (!needle || headerHits.length > 0) return true;
      return row.some(cell =>
        String(cell ?? '')
          .toLowerCase()
          .includes(needle)
      );
    });
  const sortToken = (cell: unknown, index: number) => {
    const text = cell == null || cell === 'null' ? '' : String(cell);
    const labels =
      columnMeta(names[index] || '')?.value_labels ||
      columnMeta(variableNames[index] || '')?.value_labels;
    if (labels) {
      const code = Object.entries(labels).find(([, label]) => label === text)?.[0];
      if (code != null) return code;
    }
    return text;
  };
  const orderedRows = !sortCol
    ? shownRows
    : [...shownRows].sort((left, right) => {
        const compared = sortToken(left.row[sortCol.index], sortCol.index).localeCompare(
          sortToken(right.row[sortCol.index], sortCol.index),
          undefined,
          { numeric: true }
        );
        return sortCol.dir === 'asc' ? compared : -compared;
      });
  const activeName = names[activeIndex] || 'Variable';
  const activeMeta = columnMeta(activeName);
  const activeLabel = String(activeMeta?.label || activeName || '').trim() || 'Variable';
  // Kind reads type, measure, value labels and distinct count, so a coded question stored as a
  // number still gets category suggestions.
  const activeKind = paletteColumnKindFromColumn(activeMeta);
  useEffect(() => {
    if (!datasetId || sheetPhase !== 'ready') {
      setPaletteColumnContext(null);
      return;
    }
    setPaletteColumnContext({ label: activeLabel, kind: activeKind });
    return () => setPaletteColumnContext(null);
  }, [datasetId, sheetPhase, activeLabel, activeKind]);
  /** Variable menu: type-fit actions for the clicked column, then recent actions. */
  const columnMenuActions = useMemo(() => {
    if (!colMenu) return { label: '', suggested: [], recent: [] };
    const meta = columnMeta(colMenu.name) || columnMeta(colMenu.field);
    const label = String(meta?.label || colMenu.name || '').trim();
    const catalog = getAllAnalysisItems();
    // Chat-only suggestions (no menu item) stay in ⌘K; this menu launches dialogs.
    const suggested = suggestPaletteActionsForKind(
      paletteColumnKindFromColumn(meta),
      catalog,
      label,
      3
    ).filter(row => row.item && row.item.name !== FULL_SURVEY_ANALYSIS);
    const shown = new Set(suggested.map(row => row.item?.name));
    const recent = recentPaletteItemsFromCatalog(readRecentPaletteActions(), catalog)
      .filter(item => item.name !== FULL_SURVEY_ANALYSIS && !shown.has(item.name))
      .slice(0, 3);
    return { label, suggested, recent };
    // columnMeta closes over `columns`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colMenu, columns]);
  const codedColumn = (() => {
    if (frameName) {
      const resolvedFrame = resolveDatasetColumnName(frameName, columns);
      const match = columns.find(
        column =>
          (column.name === frameName ||
            column.label === frameName ||
            column.name === resolvedFrame ||
            column.label === resolvedFrame) &&
          isCodedOpenEndColumn(column)
      );
      if (match) return match;
    }
    const resolvedActive = resolveDatasetColumnName(activeName, columns, {
      variableNames,
      headerIndex: activeIndex,
    });
    return columns.find(column => {
      const matches =
        column.name === activeName ||
        column.label === activeName ||
        column.name === resolvedActive ||
        column.label === resolvedActive;
      return matches && isCodedOpenEndColumn(column);
    });
  })();
  const codedSourceName = codedColumn ? sourceTextColumnFor(codedColumn, columns) : '';
  const codedSourceColumn = codedSourceName
    ? columns.find(item => item.name === codedSourceName)
    : undefined;
  const columnValues = (column?: FlowColumn) => {
    if (!column) return [];
    const index = names.findIndex(name => name === column.name || name === column.label);
    if (index < 0) {
      // Headers are labels; fall back to the parquet name from variable_names.
      const byName = variableNames.findIndex(name => name === column.name);
      if (byName < 0) return [];
      return preview.map(row =>
        row[byName] == null || row[byName] === 'null' ? '' : String(row[byName])
      );
    }
    return preview.map(row =>
      row[index] == null || row[index] === 'null' ? '' : String(row[index])
    );
  };
  const activeValues = preview.map(row =>
    row[activeIndex] == null || row[activeIndex] === 'null' ? '' : String(row[activeIndex])
  );
  // Preview headers are labels; theme set stems are not columns. Prefer the coded
  // member name (main / all-mentioned), then variable_names, never the set title.
  const variableName = resolveDatasetColumnName(
    codedColumn?.name || frameName || activeName,
    columns,
    {
      variableNames,
      headerIndex: codedColumn?.name || frameName ? undefined : activeIndex,
    }
  );
  const fileKey = `${datasetId}:${variableName}`;
  const fetched = columnCounts[fileKey];
  const filePage = isFileWideColumnPage(fetched) ? fetched : undefined;
  // Settled only when whole-file counts arrived — never when preview was the fallback.
  const countsSettled = Boolean(filePage);
  const counts = filePage ? rowsFromFileWideCounts(filePage) : valueCounts(activeValues);
  const countTotal = fileWideBaseN(filePage, activeValues.length);
  const missingCount = fileWideMissingCount(
    filePage,
    activeValues.filter(value => value === '').length
  );
  const projectDatasets = datasets.filter(row => !project || row.project_id === project.id);
  const uidIndex = names.indexOf('_row_uid');
  const idColumn = columns.find(column => columnKind(column) === 'id');
  const idIndex = idColumn
    ? names.findIndex(name => name === idColumn.name || name === idColumn.label)
    : -1;
  const evidenceIds = new Set(evidenceSheet.ids);
  const evidenceColumn = surveyCell?.textColumn || '';
  const columnMarked = (name: string, index: number) =>
    evidenceColumn ? name === evidenceColumn : index === activeIndex;

  useEffect(() => {
    // New file → allow every column to fetch whole-file counts again.
    fileWideLoadedKeys.current.clear();
    setColumnCounts({});
  }, [datasetId]);

  useEffect(() => {
    if (!datasetId || sheetPhase !== 'ready' || !variableName) return;
    // One successful whole-file load per column; never stick on preview after a soft fail.
    if (fileWideLoadedKeys.current.has(fileKey)) return;
    let cancelled = false;
    let attempt = 0;
    const timers: number[] = [];
    const load = () => {
      attempt += 1;
      void fetchColumnValues<{
        counts?: Record<string, number>;
        value_labels?: Record<string, string>;
        missing?: number;
        n?: number;
      }>(queryClient, datasetId, variableName, columnValuesRequestPath(datasetId, variableName))
        .then(page => {
          if (cancelled) return;
          if (!shouldAcceptColumnValuesPage(page)) {
            // A soft-failed page must not stay cached: the retry has to hit the API.
            queryClient.removeQueries({
              queryKey: projectQueryKeys.columnValues(datasetId, variableName),
            });
          }
          if (shouldAcceptColumnValuesPage(page)) {
            fileWideLoadedKeys.current.add(fileKey);
            setColumnCounts(current => ({
              ...current,
              [fileKey]: { ...page, n: Number(page.n) || 0 },
            }));
            return;
          }
          if (attempt < 3) {
            timers.push(window.setTimeout(load, 300 * attempt));
            return;
          }
          // Leave unsettled so the rail keeps loading copy instead of "% of loaded rows".
        })
        .catch(() => {
          if (cancelled) return;
          if (attempt < 3) {
            timers.push(window.setTimeout(load, 300 * attempt));
          }
        });
    };
    load();
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [datasetId, sheetPhase, variableName, fileKey]);

  useEffect(() => {
    if (!datasetId || sheetPhase !== 'ready' || !variableName) {
      setColumnDeps(null);
      return;
    }
    let cancelled = false;
    void fetchColumnDependencies<ColumnDependencies>(queryClient, datasetId, variableName)
      .then(page => {
        if (!cancelled) setColumnDeps(page);
      })
      .catch(() => {
        if (!cancelled) setColumnDeps(null);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, sheetPhase, variableName, sheetKey]);

  useEffect(() => {
    if (!datasetId || sheetPhase !== 'ready') {
      setRemovedCases([]);
      return;
    }
    let cancelled = false;
    void flowJson<{ removed_cases?: RemovedCase[] }>(`/datasets/${datasetId}/removed-cases`)
      .then(page => {
        if (!cancelled) setRemovedCases(page.removed_cases || []);
      })
      .catch(() => {
        if (!cancelled) setRemovedCases([]);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, sheetPhase, sheetKey]);

  useEffect(() => {
    if (!project?.id || sheetPhase !== 'ready' || !names.length) return;
    const token = `${project.id}:${datasetId}`;
    if (focusApplied.current === token) return;
    const focus = readResponsesFocus(project.id);
    if (!focus) {
      focusApplied.current = token;
      return;
    }
    const index = names.findIndex(
      (name, i) =>
        name === focus.column ||
        variableNames[i] === focus.column ||
        columnMeta(name)?.name === focus.column
    );
    if (index < 0) return;
    focusApplied.current = token;
    clearResponsesFocus(project.id);
    const shown = shownCols.findIndex(column => column.index === index);
    if (shown >= 0) setSelectedCol(shown);
    setSide('variable');
    if (focus.showLineage) setShowLineage(true);
  }, [project?.id, datasetId, sheetPhase, names, variableNames, shownCols]);

  useEffect(() => {
    if (!showLineage) return;
    lineageRef.current?.scrollIntoView({ block: 'nearest' });
    setShowLineage(false);
  }, [showLineage, variableName]);

  const restoreRemovedCases = (caseIds: string[]) => {
    if (!datasetId || !caseIds.length) return;
    const previousId = datasetId;
    setRestoringCases(true);
    void flowJson<{ dataset_id?: string }>(`/datasets/${datasetId}/restore-cases`, {
      method: 'POST',
      body: JSON.stringify({ case_ids: caseIds }),
    })
      .then(saved => {
        const next = String(saved.dataset_id || '');
        adoptVersion(previousId, next, 'Respondents restored as a new version.');
      })
      .catch(err =>
        setSheetNote(err instanceof Error ? err.message : 'Those respondents were not restored.')
      )
      .finally(() => setRestoringCases(false));
  };

  const viewSwitch = (
    <Segmented
      className="home-segment"
      aria-label="Response view"
      value={tab === 'notebook' ? 'notebook' : tab === 'themes' ? 'themes' : 'sheet'}
      onValueChange={setTab}
      options={[
        { value: 'sheet', label: 'Sheet' },
        { value: 'notebook', label: 'Notebook' },
        { value: 'themes', label: 'Themes' },
      ]}
    />
  );

  return (
    <div className={tab === 'notebook' ? 'responses-layout notebook-mode' : 'responses-layout'}>
      <aside className="responses-rail">
        {tab === 'notebook' ? (
          <div className="notebook-vars">
            <div className="rail-head">
              <span className="flow-muted">Variables</span>
              <span className="flow-muted">{visibleNames.length}</span>
            </div>
            {visibleNames
              .filter(column => !needle || column.name.toLowerCase().includes(needle))
              .map(column => (
                <div key={`${column.name}-${column.index}`} className="notebook-var">
                  <span className="notebook-var-type">
                    {isNumericColumn(columnMeta(column.name)) ? '#' : 'T'}
                  </span>
                  <span>{column.name}</span>
                </div>
              ))}
          </div>
        ) : null}
        <Input
          value={query}
          placeholder={tab === 'notebook' ? 'Find variable' : 'Search this project'}
          aria-label={tab === 'notebook' ? 'Find variable' : 'Search this project'}
          onChange={event => setQuery(event.target.value)}
        />
        <div>
          <div className="rail-head">
            <span className="flow-muted">Chats</span>
            {project ? (
              <Link className="rail-plus" href={`/flow/p/${project.id}/chat`} aria-label="New chat">
                +
              </Link>
            ) : null}
          </div>
          {sessions === null ? (
            <Skeleton className="h-8 w-full" />
          ) : sessions.length === 0 ? (
            <p className="flow-muted">No saved chats yet</p>
          ) : (
            recentChatSessions(sessions).map(session => (
              <Button
                key={session.session_id}
                className="chat-item rail-chat"
                type="button"
                onClick={() =>
                  project && router.push(`/flow/p/${project.id}/chat?session=${session.session_id}`)
                }
              >
                <span>{chatTitle(session)}</span>
                {chatCheckNote(session) ? (
                  <span
                    className="chat-check-dot"
                    role="img"
                    aria-label={chatCheckNote(session)}
                    title={chatCheckNote(session)}
                  />
                ) : null}
                <span className="flow-muted">{shortAgo(session.updated_at)}</span>
              </Button>
            ))
          )}
        </div>
        <div>
          <div className="flow-muted">Saved analyses {specs?.length || ''}</div>
          {specs === null ? (
            <Skeleton className="h-8 w-full" />
          ) : specs.length === 0 ? (
            <p className="flow-muted">No saved tables yet</p>
          ) : (
            specs.slice(0, 8).map(spec => (
              <Link key={spec.id} className="rail-analysis" href={`/flow/p/${project?.id}/tables`}>
                <span className="rail-badge">T{spec.number || ''}</span>
                <span className="rail-analysis-copy">
                  <span>
                    {titledWithQuestions(
                      spec.label,
                      columns.map(column => ({
                        name: column.name,
                        label: column.label || undefined,
                      }))
                    )}
                  </span>
                  <span className="flow-muted">{spec.note || 'Custom Tables'}</span>
                </span>
              </Link>
            ))
          )}
        </div>
      </aside>
      <section className="responses-sheet">
        <div className="sheet-toolbar" hidden={tab === 'notebook'}>
          <ChoiceSelect
            className="w-[150px] shrink-0"
            aria-label="Dataset"
            value={datasetId || ''}
            onValueChange={nextId => {
              if (!nextId) return;
              setChosenId(nextId);
              setPageOffset(0);
              if (!project) return;
              void flowJson(`/api/projects/${project.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ active_dataset_id: nextId }),
              });
            }}
            options={fileChoices(projectDatasets, datasetId || '')}
          />
          {viewSwitch}
          {tab === 'themes' || tab === 'notebook' ? null : (
            <>
              <Button
                className="flow-btn"
                type="button"
                data-active={showStats}
                onClick={() => setShowStats(current => !current)}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2 10V6M5 10V3M8 10V5M11 10V2"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </svg>
                Stats
              </Button>
              <Button
                className={surveyCell ? 'flow-btn hidden' : 'flow-btn'}
                type="button"
                data-active={filtersOpen || filters.length > 0 || undefined}
                onClick={() => setFiltersOpen(current => !current)}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M1.5 2h9L7 6.5V10L5 9V6.5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </svg>
                Filters{needle || valueFilter != null ? ' 1' : ''}
              </Button>
              <Button
                className={surveyCell ? 'flow-btn hidden' : 'flow-btn'}
                type="button"
                data-active={dataChecksOpen || undefined}
                disabled={!datasetId}
                onClick={() => setDataChecksOpen(true)}
              >
                Check data
              </Button>
              <Button
                className={surveyCell ? 'flow-btn hidden' : 'flow-btn'}
                type="button"
                data-testid="responses-missing-data"
                data-active={missingDataOpen || undefined}
                disabled={!datasetId}
                onClick={() => setMissingDataOpen(true)}
              >
                Missing data
              </Button>
              <Button
                className={surveyCell ? 'flow-btn hidden' : 'flow-btn'}
                type="button"
                data-active={newVariableOpen || undefined}
                disabled={!datasetId}
                onClick={() => setNewVariableOpen(true)}
              >
                New variable
              </Button>
              <ChoiceSelect
                className="flow-input tables-weight"
                aria-label="Sheet weight"
                value={sheetWeight}
                disabled={!datasetId}
                onValueChange={value => {
                  if (isNewWeightChoice(value)) {
                    setWeightOpen(true);
                    return;
                  }
                  if (!datasetId) return;
                  const previous = sheetWeight;
                  setSheetWeight(value);
                  void setActiveWeight(datasetId, value || null).catch(() => {
                    setSheetWeight(previous);
                    setSheetNote('Could not change the active weight.');
                  });
                }}
                options={appendNewWeightOption([
                  { value: '', label: 'Unweighted' },
                  ...weightColumns.map(name => {
                    const meta = columns.find(column => column.name === name);
                    const label = String(meta?.label || '').trim() || name;
                    const shared = weightColumns.filter(other => {
                      const otherMeta = columns.find(column => column.name === other);
                      return (String(otherMeta?.label || '').trim() || other) === label;
                    });
                    return {
                      value: name,
                      label:
                        shared.length > 1 ? `${label} · ${name}` : weightOptionLabel(name, label),
                    };
                  }),
                ])}
              />
              {surveyCell ? (
                <>
                  <Button
                    className="flow-btn sheet-evidence-chip"
                    type="button"
                    data-active
                    onClick={() => setSurveyCell(null)}
                  >
                    Evidence · {surveyCell.textColumn} · {surveyCell.n || evidenceSheet.ids.length}{' '}
                    rows ×
                  </Button>
                  <Button className="flow-btn" type="button" onClick={() => setSurveyCell(null)}>
                    Back to all
                  </Button>
                </>
              ) : null}
              <span className="sheet-spacer" />
            </>
          )}
        </div>
        {sourceColumn && datasetId && tab === 'sheet' ? (
          <SourceStrip
            datasetId={datasetId}
            column={sourceColumn}
            label="Source file"
            filters={filters}
            onChange={next => {
              setFilters(next);
              setPageOffset(0);
            }}
          />
        ) : null}
        {tab === 'sheet' ? (
          <TableLevelPicker
            className="sheet-level-line"
            loops={confirmedLoops}
            respondentCount={
              datasets.find(row => datasetRowId(row) === datasetId)?.n_rows || rowTotal || null
            }
            level={sheetLevel}
            onChange={next => {
              setSheetLevel(next);
              try {
                if (datasetId) {
                  window.sessionStorage.setItem(`tensr-data-level:${datasetId}`, next);
                }
              } catch {
                // sessionStorage is optional
              }
            }}
          />
        ) : null}
        {filters.length ? (
          <div className="sheet-toolbar sheet-filter-bar">
            <span>
              <strong>Filters</strong>{' '}
              {describeFilters(
                filters,
                columns.map(column => ({ ...column, label: column.label || undefined }))
              )}
              {preview.length >= 1000 ? ' · first 1,000 rows' : ''}
            </span>
            <Button className="flow-btn" type="button" onClick={() => setFilters([])}>
              Clear
            </Button>
          </div>
        ) : null}
        {showFilters ? (
          <div className="sheet-toolbar">
            <span className="flow-muted">
              {valueFilter != null
                ? `${activeName} is ${valueFilter || 'blank'} (whole file in Review)`
                : needle
                  ? 'Search matches column names, or rows on this page when no column matches.'
                  : 'Search the rail, or click a code in the variable panel.'}
            </span>
            {needle || valueFilter != null ? (
              <Button
                className="flow-btn"
                type="button"
                onClick={() => {
                  setQuery('');
                  setValueFilter(null);
                  setShowFilters(false);
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>
        ) : null}
        {tab === 'notebook' ? <FlowNotebook datasetId={datasetId} lead={viewSwitch} /> : null}
        {tab === 'themes' ? (
          reviewing && datasetId ? (
            <CodingReview
              datasetId={datasetId}
              projectId={project?.id || null}
              codeColumn={
                isCodedOpenEndColumn(
                  columns.find(column => column.name === reviewing) || { name: reviewing }
                )
                  ? reviewing
                  : columns.find(
                      column =>
                        isCodedOpenEndColumn(column) &&
                        sourceTextColumnFor(column, columns) === reviewing
                    )?.name || reviewing
              }
              textColumn={
                isCodedOpenEndColumn(
                  columns.find(column => column.name === reviewing) || { name: reviewing }
                )
                  ? sourceTextColumnFor(
                      columns.find(column => column.name === reviewing) || { name: reviewing },
                      columns
                    )
                  : reviewing
              }
              initialTheme={reviewTheme}
              onDone={result => {
                setReopenTheme(result?.codeColumn || reviewing);
                setReviewing(null);
                setReviewTheme('');
                if (result?.datasetId) {
                  const files = projectDatasets.map(row => ({
                    id: datasetRowId(row),
                    name: datasetFileLabel(row),
                    createdAt: row.updated_at,
                    updatedAt: row.updated_at,
                    lineageLabel: row.lineage_label,
                    parentId: row.parent_dataset_id,
                  }));
                  // Include the brand-new version so Done can adopt it even before the list refreshes.
                  const withNext = [
                    ...files,
                    {
                      id: result.datasetId,
                      name: result.datasetId,
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                      lineageLabel: 'coded comments',
                    },
                  ];
                  const adopt = shouldAdoptCodingVersion(
                    project?.active_dataset_id || datasetId,
                    result.datasetId,
                    withNext
                  );
                  if (adopt) {
                    setChosenId(result.datasetId);
                    if (project) {
                      void flowJson(`/api/projects/${project.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ active_dataset_id: result.datasetId }),
                      });
                    }
                  }
                  onChanged?.();
                }
              }}
            />
          ) : (
            <ThemesPanel
              key={`${datasetId}:${reopenTheme}`}
              datasetId={datasetId}
              projectId={project?.id}
              files={projectDatasets.map(row => ({
                id: datasetRowId(row),
                name: datasetFileLabel(row),
                createdAt: row.created_at,
                updatedAt: row.updated_at,
                lineageLabel: row.lineage_label,
                producingOperation: row.producing_operation,
                parentId: row.parent_dataset_id,
                originId: row.origin_dataset_id,
              }))}
              initialStub={reopenTheme}
              onReview={column => setReviewing(column)}
              onUseNewer={nextId => {
                if (!project?.id || !nextId) return;
                void flowJson(`/api/projects/${project.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ active_dataset_id: nextId }),
                }).then(() => onChanged?.());
              }}
              onSelectCell={cell => {
                setSurveyCell(cell);
                setSide('evidence');
              }}
              onEditFrame={column => {
                const resolved = resolveDatasetColumnName(column, columns);
                setFrameName(resolved);
                const match = columns.find(item => item.name === resolved || item.label === column);
                const header = match?.label || resolved;
                const position = shownCols.findIndex(
                  item =>
                    item.name === header ||
                    item.name === resolved ||
                    item.name === column ||
                    variableNames[item.index] === resolved
                );
                if (position >= 0) {
                  setColPicked(true);
                  setSelectedColState(position);
                }
                setSide('variable');
              }}
            />
          )
        ) : null}
        {tab === 'sheet' || tab === 'evidence' ? (
          sheetPhase === 'loading' ? (
            <div className="sheet-scroll" aria-busy="true">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="mb-2 h-8 w-full" />
              ))}
            </div>
          ) : sheetPhase === 'empty' || sheetPhase === 'error' ? (
            <div className="sheet-state" role={sheetPhase === 'error' ? 'alert' : undefined}>
              <span className="sheet-state-mark" data-tone={sheetPhase}>
                {sheetPhase === 'error' ? '!' : '+'}
              </span>
              <strong>
                {sheetPhase === 'error' ? 'This file didn’t load' : 'No file in this project yet'}
              </strong>
              <p>
                {sheetPhase === 'error'
                  ? 'Tensr tried twice and couldn’t read the responses. Try again, or open another file from Sources.'
                  : 'Upload a survey file on Sources and its responses show here.'}
              </p>
              <div className="sheet-state-actions">
                {sheetPhase === 'error' ? (
                  <Button
                    className="flow-btn primary"
                    type="button"
                    onClick={() => setSheetAttempt(value => value + 1)}
                  >
                    Try again
                  </Button>
                ) : null}
                <Link
                  className={sheetPhase === 'error' ? 'flow-btn' : 'flow-btn primary'}
                  href={`/flow/p/${project?.id || ''}/sources`}
                >
                  {sheetPhase === 'error' ? 'Open Sources' : 'Add a file'}
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div
                ref={sheetRef}
                className="sheet-frame"
                tabIndex={0}
                onKeyDown={event => {
                  if (editingCell || !orderedRows.length) return;
                  const row = selectedRow ?? 0;
                  const col = selectedCol ?? 0;
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSelectedRow(Math.min(row + 1, orderedRows.length - 1));
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSelectedRow(Math.max(row - 1, 0));
                  } else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    setSelectedCol(Math.min(col + 1, shownCols.length - 1));
                  } else if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    setSelectedCol(Math.max(col - 1, 0));
                  } else if (event.key === 'Enter' && shownCols[col]) {
                    const current = orderedRows[row];
                    if (!current) return;
                    const column = shownCols[col];
                    setEditingCell({
                      index: current.index,
                      column: column.name,
                      value:
                        current.row[column.index] == null || current.row[column.index] === 'null'
                          ? ''
                          : String(current.row[column.index]),
                    });
                  }
                }}
              >
                <ScrollArea className="sheet-scroll">
                  <Table className="flow-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        {shownCols.map((column, position) => {
                          const field = fieldAt(column.index, column.name);
                          return (
                            <th
                              key={`${column.name}-${column.index}`}
                              data-numeric={numericColumns.has(column.index) || undefined}
                              className="sheet-col-drag"
                              draggable
                              data-dragging={draggingCol === field || undefined}
                              data-drop-target={dropTargetCol === field || undefined}
                              onDragStart={event => {
                                event.dataTransfer.setData('text/plain', field);
                                event.dataTransfer.effectAllowed = 'move';
                                setDraggingCol(field);
                              }}
                              onDragOver={event => {
                                event.preventDefault();
                                if (dropTargetCol !== field) setDropTargetCol(field);
                              }}
                              onDragLeave={() => {
                                if (dropTargetCol === field) setDropTargetCol(null);
                              }}
                              onDrop={event => {
                                event.preventDefault();
                                const from =
                                  event.dataTransfer.getData('text/plain') || draggingCol || '';
                                setDraggingCol(null);
                                setDropTargetCol(null);
                                if (!datasetId || !from) return;
                                const fullOrder =
                                  variableNames.length > 0
                                    ? variableNames
                                    : columns.map(item => item.name);
                                const next = columnOrderAfterDrag(fullOrder, from, field);
                                if (!next) return;
                                reviseColumn(
                                  'reorder-variables',
                                  reorderOrderBody(next),
                                  'Column order saved as a new version.'
                                );
                              }}
                              onDragEnd={() => {
                                setDraggingCol(null);
                                setDropTargetCol(null);
                              }}
                            >
                              <Button
                                type="button"
                                className="sheet-col"
                                data-active={columnMarked(column.name, column.index)}
                                onClick={() => {
                                  setSelectedCol(position);
                                  if (!surveyCell) setSide('variable');
                                }}
                                onContextMenu={event => {
                                  event.preventDefault();
                                  setColMenu({
                                    name: column.name,
                                    field,
                                    index: column.index,
                                    x: event.clientX,
                                    y: event.clientY,
                                  });
                                }}
                              >
                                <span className="sheet-col-name">
                                  {responsesColumnTitle(columnMeta(column.name), column.name)}
                                </span>
                                <span className="sheet-col-label">
                                  {sheetColumnHint(columnMeta(column.name))}
                                </span>
                                {showStats ? (
                                  <ColumnSpark
                                    values={shownRows.map(({ row }) =>
                                      String(row[column.index] ?? '')
                                    )}
                                  />
                                ) : null}
                              </Button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {orderedRows.map(({ row, index }) => {
                        const inEvidence =
                          (uidIndex >= 0 && evidenceIds.has(String(row[uidIndex] ?? ''))) ||
                          (idIndex >= 0 && evidenceIds.has(String(row[idIndex] ?? '')));
                        return (
                          <tr
                            key={index}
                            data-active={selectedRow === index}
                            data-evidence={inEvidence || undefined}
                            data-clickable
                            onClick={() => setSelectedRow(index)}
                          >
                            <td className="sheet-rownum">
                              <Button type="button" onClick={() => setSelectedRow(index)}>
                                {pageOffset + index + 1}
                              </Button>
                            </td>
                            {shownCols.map(column => (
                              <td
                                key={column.index}
                                className="sheet-cell"
                                data-numeric={isNumberValue(row[column.index]) || undefined}
                                data-active={columnMarked(column.name, column.index)}
                                onDoubleClick={() => {
                                  const shown =
                                    row[column.index] == null || row[column.index] === 'null'
                                      ? ''
                                      : String(row[column.index]);
                                  const labels = columnMeta(column.name)?.value_labels;
                                  const code =
                                    labels &&
                                    Object.entries(labels).find(
                                      ([, label]) => label === shown
                                    )?.[0];
                                  setEditingCell({
                                    index,
                                    column: column.name,
                                    value: code ?? shown,
                                  });
                                }}
                              >
                                {editingCell &&
                                editingCell.index === index &&
                                editingCell.column === column.name ? (
                                  columnMeta(column.name)?.value_labels &&
                                  Object.keys(columnMeta(column.name)?.value_labels || {})
                                    .length ? (
                                    <ChoiceSelect
                                      aria-label={`Edit ${column.name}`}
                                      value={editingCell.value}
                                      onValueChange={next => {
                                        setEditingCell({ ...editingCell, value: next });
                                        saveCell(fieldAt(column.index, column.name), index, next);
                                      }}
                                      options={Object.entries(
                                        columnMeta(column.name)?.value_labels || {}
                                      ).map(([code, label]) => ({ value: code, label }))}
                                    />
                                  ) : (
                                    <Input
                                      aria-label={`Edit ${column.name}`}
                                      value={editingCell.value}
                                      autoFocus
                                      onChange={event =>
                                        setEditingCell({
                                          ...editingCell,
                                          value: event.target.value,
                                        })
                                      }
                                      onKeyDown={event => {
                                        if (event.key === 'Enter')
                                          saveCell(
                                            fieldAt(column.index, column.name),
                                            index,
                                            editingCell.value
                                          );
                                        if (event.key === 'Escape') setEditingCell(null);
                                      }}
                                      onBlur={() =>
                                        saveCell(
                                          fieldAt(column.index, column.name),
                                          index,
                                          editingCell.value
                                        )
                                      }
                                    />
                                  )
                                ) : row[column.index] == null || row[column.index] === 'null' ? (
                                  ''
                                ) : (
                                  formatSheetCellDisplay(
                                    row[column.index],
                                    columnMeta(fieldAt(column.index, column.name))
                                  )
                                )}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </ScrollArea>
              </div>
              {colMenu ? (
                <div
                  className="column-menu"
                  style={columnMenuBox(colMenu.x, colMenu.y, {
                    width: typeof window === 'undefined' ? 1200 : window.innerWidth,
                    height: typeof window === 'undefined' ? 800 : window.innerHeight,
                  })}
                  role="menu"
                  tabIndex={-1}
                  onKeyDown={event => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setColMenu(null);
                    }
                  }}
                  ref={node => {
                    node?.focus();
                  }}
                >
                  {columnMenuActions.suggested.length ? (
                    <>
                      <p className="column-menu-label">{`For “${columnMenuActions.label}”`}</p>
                      {columnMenuActions.suggested.map(row => (
                        <Button
                          key={row.label}
                          type="button"
                          onClick={() => {
                            setColMenu(null);
                            if (row.item) openAnalysisByName(row.item.name);
                          }}
                        >
                          {row.label}
                        </Button>
                      ))}
                    </>
                  ) : null}
                  {columnMenuActions.recent.length ? (
                    <>
                      <p className="column-menu-label">{RECENT_PALETTE_SECTION}</p>
                      {columnMenuActions.recent.map(item => (
                        <Button
                          key={item.name}
                          type="button"
                          onClick={() => {
                            setColMenu(null);
                            openAnalysisByName(item.name);
                          }}
                        >
                          {item.name}
                        </Button>
                      ))}
                    </>
                  ) : null}
                  {columnMenuActions.suggested.length || columnMenuActions.recent.length ? (
                    <hr className="column-menu-rule" />
                  ) : null}
                  <Button
                    type="button"
                    onClick={() => {
                      setSortCol({ index: colMenu.index, dir: 'asc' });
                      setColMenu(null);
                    }}
                  >
                    Sort ascending
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setSortCol({ index: colMenu.index, dir: 'desc' });
                      setColMenu(null);
                    }}
                  >
                    Sort descending
                  </Button>
                  <label className="column-menu-label">
                    Filter by question
                    <ChoiceSelect
                      aria-label="Question to filter by"
                      value={filterByQuestion}
                      onValueChange={setFilterByQuestion}
                      placeholder="Choose a question"
                      options={columns
                        .filter(column => column.name && column.name !== colMenu.field)
                        .map(column => ({
                          value: column.name,
                          label: column.label || column.name,
                        }))}
                    />
                  </label>
                  {RESPONSES_PREP_OPS.map(op => (
                    <Button
                      key={op.id}
                      type="button"
                      data-testid={`column-menu-prep-${op.id}`}
                      onClick={() => {
                        if (!datasetId) return;
                        const field = colMenu.field;
                        let answers: string[] | undefined;
                        let by: string | undefined;
                        if (op.promptByQuestion) {
                          const choices = columns
                            .map(column => column.name)
                            .filter(name => name && name !== field);
                          by = filterByQuestion || '';
                          if (!String(by).trim() || !choices.includes(by)) {
                            setSheetNote('Choose the question to filter by.');
                            return;
                          }
                        }
                        const needsFields =
                          op.promptAnswers ||
                          op.promptLabel ||
                          op.promptCombine ||
                          op.promptGeography ||
                          op.promptSubset;
                        if (needsFields) {
                          const fields = op.promptSubset
                            ? [
                                {
                                  id: 'subset',
                                  label: 'How many respondents to keep',
                                  placeholder: '200 seed=42',
                                },
                              ]
                            : op.promptGeography
                              ? [
                                  {
                                    id: 'geography',
                                    label: 'Regions and countries',
                                    placeholder:
                                      'North America: United States, Canada; Europe: United Kingdom, France',
                                  },
                                ]
                              : op.promptCombine
                                ? [
                                    {
                                      id: 'answers',
                                      label: 'Answers to combine',
                                      placeholder: 'Comma-separated labels or codes',
                                    },
                                  ]
                                : op.promptLabel
                                  ? [
                                      {
                                        id: 'answers',
                                        label:
                                          op.id === 'add_empty'
                                            ? 'Label for the empty category'
                                            : 'Answer to count again',
                                      },
                                    ]
                                  : [
                                      {
                                        id: 'answers',
                                        label: 'Answers to keep',
                                        placeholder: 'Comma-separated labels',
                                      },
                                    ];
                          setColMenu(null);
                          setColumnPrompt({
                            title: op.label,
                            submitLabel: 'Apply',
                            fields,
                            run: values => {
                              let nextAnswers: string[] | undefined;
                              let nextGroups: { label: string; values: string[] }[] | undefined;
                              if (op.promptAnswers || op.promptCombine || op.promptLabel) {
                                nextAnswers = op.promptLabel
                                  ? values.answers?.trim()
                                    ? [values.answers.trim()]
                                    : []
                                  : parseFilterAnswerLabels(values.answers || '');
                                if (op.promptCombine && nextAnswers.length < 2) {
                                  setSheetNote('Name at least two answers to combine.');
                                  return;
                                }
                                if (!nextAnswers.length) {
                                  setSheetNote('Say which answer labels to use.');
                                  return;
                                }
                              }
                              if (op.promptGeography) {
                                nextGroups = parseGeographyGroups(values.geography || '');
                                if (!nextGroups.length) {
                                  setSheetNote('Name each region and the countries in it.');
                                  return;
                                }
                              }
                              let nextBody = responsesPrepOpBody(
                                op,
                                field,
                                nextAnswers,
                                by,
                                nextGroups
                              );
                              if (op.promptSubset) {
                                const parsed = parseRandomSubset(values.subset || '');
                                if (!parsed) {
                                  setSheetNote('Say how many respondents to keep.');
                                  return;
                                }
                                nextBody =
                                  parsed.seed == null
                                    ? { n: parsed.n }
                                    : { n: parsed.n, seed: parsed.seed };
                              }
                              if (!nextBody || !datasetId) return;
                              const previousId = datasetId;
                              setColumnPrompt(null);
                              void flowJson<{ dataset_id?: string; summary?: string }>(
                                responsesPrepOpPath(previousId, op),
                                { method: 'POST', body: JSON.stringify(nextBody) }
                              )
                                .then(saved => {
                                  const next = String(saved.dataset_id || '');
                                  adoptVersion(
                                    previousId,
                                    next,
                                    responsesPrepOpNote(op, saved.summary)
                                  );
                                })
                                .catch(err =>
                                  setSheetNote(
                                    err instanceof Error
                                      ? err.message
                                      : 'That change was not saved.'
                                  )
                                );
                            },
                          });
                          return;
                        }
                        let groups: { label: string; values: string[] }[] | undefined;
                        let body = responsesPrepOpBody(op, field, answers, by, groups);
                        if (!body) {
                          setColMenu(null);
                          return;
                        }
                        const previousId = datasetId;
                        setColMenu(null);
                        if (op.confirmPii) {
                          void flowJson<{ columns?: { label?: string }[] }>(
                            `/datasets/${previousId}/pii-columns`
                          )
                            .then(found => {
                              const labels = (found.columns || [])
                                .map(item => String(item.label || '').trim())
                                .filter(Boolean);
                              if (!labels.length) {
                                setSheetNote('No email, name, or phone columns were found.');
                                return;
                              }
                              if (!window.confirm(`Remove ${labels.join(', ')}?`)) return;
                              return flowJson<{ dataset_id?: string; summary?: string }>(
                                responsesPrepOpPath(previousId, op),
                                { method: 'POST', body: JSON.stringify({ confirm: true }) }
                              ).then(saved => {
                                const next = String(saved.dataset_id || '');
                                adoptVersion(
                                  previousId,
                                  next,
                                  responsesPrepOpNote(op, saved.summary)
                                );
                              });
                            })
                            .catch(err =>
                              setSheetNote(
                                err instanceof Error ? err.message : 'That change was not saved.'
                              )
                            );
                          return;
                        }
                        void flowJson<{ dataset_id?: string; summary?: string }>(
                          responsesPrepOpPath(previousId, op),
                          { method: 'POST', body: JSON.stringify(body) }
                        )
                          .then(saved => {
                            const next = String(saved.dataset_id || '');
                            adoptVersion(previousId, next, responsesPrepOpNote(op, saved.summary));
                          })
                          .catch(err =>
                            setSheetNote(
                              err instanceof Error ? err.message : 'That change was not saved.'
                            )
                          );
                      }}
                    >
                      {op.label}
                    </Button>
                  ))}
                  {RESPONSES_REORDER_MOVES.map(item => (
                    <Button
                      key={item.id}
                      type="button"
                      data-testid={`column-menu-reorder-${item.id}`}
                      onClick={() => {
                        if (!datasetId) return;
                        const previousId = datasetId;
                        setColMenu(null);
                        void flowJson<{ dataset_id?: string; summary?: string }>(
                          `/datasets/${previousId}/reorder-variables-prep`,
                          {
                            method: 'POST',
                            body: JSON.stringify({ move: item.move }),
                          }
                        )
                          .then(saved => {
                            const next = String(saved.dataset_id || '');
                            adoptVersion(
                              previousId,
                              next,
                              saved.summary || `${item.label} — saved as a new version.`
                            );
                          })
                          .catch(err =>
                            setSheetNote(
                              err instanceof Error ? err.message : 'That change was not saved.'
                            )
                          );
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    onClick={() => {
                      const field = colMenu.field;
                      setColMenu(null);
                      setColumnPrompt({
                        title: 'Recode',
                        submitLabel: 'Save recode',
                        fields: [
                          { id: 'from', label: 'Value to recode' },
                          { id: 'to', label: 'New value' },
                        ],
                        run: values => {
                          const from = String(values.from || '').trim();
                          const to = String(values.to || '').trim();
                          if (!from) {
                            setSheetNote('Say the value to recode.');
                            return;
                          }
                          setColumnPrompt(null);
                          reviseColumn(
                            'recode',
                            {
                              source_column: field,
                              mappings: [{ from_value: from, to_value: to }],
                              replace_existing: true,
                              unmapped_policy: 'copy',
                            },
                            'Recode saved as a new version.'
                          );
                        },
                      });
                    }}
                  >
                    Recode
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const field = colMenu.field;
                      const label =
                        columnMeta(colMenu.name)?.label || columnMeta(field)?.label || colMenu.name;
                      setColMenu(null);
                      setMergeSmall({ field, label: String(label || field) });
                    }}
                  >
                    Merge small answers
                  </Button>
                  <Button
                    type="button"
                    data-testid="column-menu-back-code"
                    onClick={() => {
                      const field = colMenu.field;
                      setColMenu(null);
                      setBackCode({ field });
                    }}
                  >
                    Back-code Other answers
                  </Button>
                  <Button
                    type="button"
                    data-testid="column-menu-translate"
                    onClick={() => {
                      const field = colMenu.field;
                      const label =
                        columnMeta(colMenu.name)?.label || columnMeta(field)?.label || colMenu.name;
                      setColMenu(null);
                      setTranslateOpenEnd({ field, label: String(label || field) });
                    }}
                  >
                    Translate open ends
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setColMenu(null);
                      setColumnPrompt({
                        title: 'Compute from this column',
                        submitLabel: 'Save column',
                        fields: [
                          { id: 'target', label: 'New column name' },
                          {
                            id: 'expr',
                            label: 'Expression',
                            placeholder: 'this column >= 1',
                          },
                        ],
                        run: values => {
                          const target = String(values.target || '').trim();
                          const expr = String(values.expr || '').trim();
                          if (!target || !expr) {
                            setSheetNote('Say the new column name and the expression.');
                            return;
                          }
                          setColumnPrompt(null);
                          reviseColumn(
                            'compute',
                            { transforms: [{ kind: 'formula', target, expr }] },
                            'Computed column saved as a new version.'
                          );
                        },
                      });
                    }}
                  >
                    Compute from this column
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const field = colMenu.field;
                      setColMenu(null);
                      setColumnPrompt({
                        title: 'Change measure level',
                        submitLabel: 'Save measure',
                        fields: [
                          {
                            id: 'measure',
                            label: 'Measure level',
                            placeholder: 'nominal, ordinal, or scale',
                          },
                        ],
                        run: values => {
                          const measure = String(values.measure || '').trim();
                          if (!measure || !datasetId) {
                            setSheetNote('Say nominal, ordinal, or scale.');
                            return;
                          }
                          setColumnPrompt(null);
                          void flowJson(`/datasets/${datasetId}/metadata`, {
                            method: 'PUT',
                            body: JSON.stringify({ columns: { [field]: { measure } } }),
                          })
                            .then(() => {
                              void invalidateDatasetColumnReads(queryClient, datasetId);
                              setSheetNote('Measure level saved.');
                            })
                            .catch(err =>
                              setSheetNote(
                                err instanceof Error ? err.message : 'The measure was not saved.'
                              )
                            );
                        },
                      });
                    }}
                  >
                    Change measure level
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const field = colMenu.field;
                      setColMenu(null);
                      setColumnPrompt({
                        title: 'Edit label',
                        submitLabel: 'Save label',
                        fields: [{ id: 'label', label: 'Column label' }],
                        run: values => {
                          const label = String(values.label || '').trim();
                          if (!label || !datasetId) {
                            setSheetNote('Say the column label.');
                            return;
                          }
                          setColumnPrompt(null);
                          void flowJson(`/datasets/${datasetId}/metadata`, {
                            method: 'PUT',
                            body: JSON.stringify({ columns: { [field]: { label } } }),
                          })
                            .then(() => {
                              void invalidateDatasetColumnReads(queryClient, datasetId);
                              setSheetNote('Label saved.');
                            })
                            .catch(err =>
                              setSheetNote(
                                err instanceof Error ? err.message : 'The label was not saved.'
                              )
                            );
                        },
                      });
                    }}
                  >
                    Edit label
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      if (project)
                        router.push(
                          `/flow/p/${project.id}/tables?banner=${encodeURIComponent(colMenu.field)}`
                        );
                      setColMenu(null);
                    }}
                  >
                    Use as banner
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      if (project)
                        router.push(
                          `/flow/p/${project.id}/tables?stub=${encodeURIComponent(colMenu.field)}`
                        );
                      setColMenu(null);
                    }}
                  >
                    Use as stub
                  </Button>
                  <Button
                    type="button"
                    data-testid="column-menu-hide"
                    onClick={() => {
                      if (!datasetId) return;
                      const field = colMenu.field;
                      const label = colMenu.name;
                      setColMenu(null);
                      void flowJson<{ summary?: string }>(hideQuestionsPath(datasetId), {
                        method: 'POST',
                        body: JSON.stringify(hideQuestionsBody(field)),
                      })
                        .then(result => {
                          setHiddenCols(current =>
                            current.includes(label) ? current : [...current, label]
                          );
                          setColumns(current =>
                            current.map(column =>
                              column.name === field || column.label === label
                                ? { ...column, role: 'helper', user_hidden: true }
                                : column
                            )
                          );
                          void invalidateDatasetColumnReads(queryClient, datasetId);
                          void invalidateDatasetSheetPages(queryClient, datasetId);
                          setSheetNote(String(result.summary || 'Hidden from pickers and Tables.'));
                        })
                        .catch(err =>
                          setSheetNote(
                            err instanceof Error ? err.message : 'That question was not hidden.'
                          )
                        );
                    }}
                  >
                    Hide
                  </Button>
                  <Button
                    type="button"
                    data-testid="column-menu-unhide-all"
                    onClick={() => {
                      if (!datasetId) return;
                      setColMenu(null);
                      void flowJson<{ summary?: string }>(hideQuestionsPath(datasetId), {
                        method: 'POST',
                        body: JSON.stringify(unhideAllBody()),
                      })
                        .then(result => {
                          setHiddenCols([]);
                          setColumns(current =>
                            current.map(column =>
                              isUserHiddenColumn(column)
                                ? { ...column, role: null, user_hidden: false }
                                : column
                            )
                          );
                          void invalidateDatasetColumnReads(queryClient, datasetId);
                          void invalidateDatasetSheetPages(queryClient, datasetId);
                          setSheetNote(
                            String(result.summary || 'Hidden questions are back in the list.')
                          );
                        })
                        .catch(err =>
                          setSheetNote(
                            err instanceof Error
                              ? err.message
                              : 'Hidden questions were not restored.'
                          )
                        );
                    }}
                  >
                    Unhide all
                  </Button>
                  <Button
                    type="button"
                    onClick={() =>
                      reviseColumn(
                        'drop-column',
                        { column: colMenu.field },
                        'Column removed in a new version.'
                      )
                    }
                  >
                    Delete
                  </Button>
                </div>
              ) : null}
              {columnPrompt ? (
                <ResponsesColumnPrompt
                  title={columnPrompt.title}
                  fields={columnPrompt.fields}
                  submitLabel={columnPrompt.submitLabel}
                  onCancel={() => setColumnPrompt(null)}
                  onSubmit={columnPrompt.run}
                />
              ) : null}
              <div className="sheet-foot">
                <span>
                  {rowTotal} respondent{rowTotal === 1 ? '' : 's'}
                </span>
                <span>
                  {selectedRow == null
                    ? 'No row selected'
                    : `Row ${pageOffset + selectedRow + 1} selected`}
                  {sheetNote ? ` · ${sheetNote}` : ''}
                </span>
                <span className="sources-actions">
                  <Button className="flow-btn" type="button" onClick={() => addRows(1)}>
                    Add row
                  </Button>
                  <Button
                    className="flow-btn"
                    type="button"
                    disabled={selectedRow == null}
                    onClick={deleteSelectedRows}
                  >
                    Delete row
                  </Button>
                  <Button
                    className="flow-btn"
                    type="button"
                    disabled={pageOffset === 0}
                    onClick={() => setPageOffset(current => Math.max(0, current - pageSize))}
                  >
                    Previous
                  </Button>
                  <Button
                    className="flow-btn"
                    type="button"
                    disabled={pageOffset + pageSize >= rowTotal}
                    onClick={() => setPageOffset(current => current + pageSize)}
                  >
                    Next
                  </Button>
                </span>
              </div>
            </>
          )
        ) : null}
      </section>
      {tab === 'notebook' ? (
        <aside className="notebook-icons" aria-label="Panels">
          {(['agent', 'variable', 'evidence'] as const).map(item => (
            <Button
              key={item}
              type="button"
              aria-label={item[0].toUpperCase() + item.slice(1)}
              onClick={() => {
                setSide(item);
                setTab('sheet');
              }}
            >
              {item === 'agent' ? '✦' : item === 'variable' ? '▤' : '❝'}
            </Button>
          ))}
        </aside>
      ) : null}
      {filtersOpen && datasetId ? (
        <FlowSidePanel
          id="responses"
          defaultWidth={300}
          className="responses-side responses-filters"
        >
          <FiltersPanel
            datasetId={datasetId}
            columns={columns
              .filter(column => !isInternalColumn(column.name, column))
              .map(column => ({ ...column, label: column.label || undefined }))}
            filters={filters}
            onChange={setFilters}
            onClose={() => setFiltersOpen(false)}
            onUseOnTables={applied => {
              try {
                window.sessionStorage.setItem(
                  `tensr-table-filter:${datasetId}`,
                  JSON.stringify(tableFilterRef(applied))
                );
              } catch {
                // Tables opens without the filter if storage is unavailable.
              }
              if (project) router.push(`/flow/p/${project.id}/tables`);
            }}
          />
        </FlowSidePanel>
      ) : null}
      <FlowSidePanel
        id="responses"
        defaultWidth={300}
        className="responses-side"
        hidden={
          tab === 'notebook' ||
          (filtersOpen && Boolean(datasetId)) ||
          (tab === 'themes' && Boolean(reviewing))
        }
      >
        <div className="sheet-toolbar">
          <Segmented
            className="side-tabs"
            aria-label="Response panel"
            value={side}
            onValueChange={setSide}
            options={[
              { value: 'agent', label: 'Agent' },
              { value: 'variable', label: 'Variable' },
              { value: 'evidence', label: 'Evidence' },
            ]}
          />
        </div>
        {side === 'evidence' ? (
          <EvidencePanel
            datasetId={datasetId}
            projectId={project?.id}
            variable={
              countsSettled
                ? {
                    label: columnMeta(activeName)?.label || activeName,
                    rows: counts,
                    total: countTotal,
                  }
                : undefined
            }
          />
        ) : side === 'agent' ? (
          <div className="responses-agent">
            <AgentThread
              projectId={project?.id || ''}
              datasetId={datasetId}
              columnNames={names}
              columnLabels={columns.map(column => ({
                name: column.name,
                label: column.label,
                value_labels: column.value_labels,
              }))}
              placeholder={`Ask about ${activeName}`}
              projectHref={project ? `/flow/p/${project.id}` : '/flow'}
              emptyTitle="Ask about these responses"
              emptyDescription="Questions about the open file show up here."
              onSession={row =>
                setSessions(current => {
                  const rest = (current || []).filter(item => item.session_id !== row.session_id);
                  return sortSessionsByRecency([
                    { ...row, updated_at: row.updated_at || new Date().toISOString() },
                    ...rest,
                  ]);
                })
              }
            />
          </div>
        ) : (
          <ScrollArea className="sheet-scroll">
            {side === 'variable' && codedColumn ? (
              <CodeFrameRail
                datasetId={datasetId}
                projectId={project?.id}
                column={resolveDatasetColumnName(codedColumn.name || '', columns)}
                columns={columns}
                title={codedSourceColumn?.label || codedSourceName || codedColumn.name}
                question={codedSourceColumn?.label || ''}
                textColumn={codedSourceName || undefined}
                values={columnValues(codedColumn)}
                texts={columnValues(codedSourceColumn)}
                onFilter={theme => {
                  // Whole-file theme filter via Review (not the preview page alone).
                  const codedName =
                    resolveDatasetColumnName(codedColumn.name || '', columns) || codedColumn.name;
                  setReviewTheme(theme.id || theme.label);
                  setReviewing(codedName);
                  setTab('themes');
                  setValueFilter(theme.label || theme.id);
                  setShowFilters(true);
                }}
                onUseAsBanner={() => {
                  if (project?.id) router.push(`/flow/p/${project.id}/tables`);
                }}
                onApplied={nextId => {
                  const previousId = datasetId || '';
                  adoptVersion(previousId, nextId, 'Imported codeframe as a new version.');
                }}
              />
            ) : null}
            {side === 'variable' && !codedColumn ? (
              <div className="output-body variable-panel">
                <div className="flow-muted">
                  {variablePanelKind(
                    columnMeta(activeName),
                    filePage ? fileWideCodeCount(filePage, counts.length) : counts.length
                  )}
                </div>
                <h2>{responsesColumnTitle(columnMeta(activeName), activeName)}</h2>
                <div className="variable-head">
                  <span className="flow-muted">Click codes to filter</span>
                  <span className="flow-muted">
                    {variableShareCaption(filePage, countsSettled)}
                  </span>
                </div>
                {!countsSettled
                  ? Array.from({ length: 3 }, (_, index) => (
                      <Skeleton key={`count-${index}`} className="mb-2 h-7 w-full" />
                    ))
                  : null}
                {(countsSettled ? counts : []).map(item => (
                  <Button
                    key={item.label}
                    type="button"
                    className="value-row"
                    data-active={valueFilter === (item.label === '—' ? '' : item.label)}
                    onClick={() => {
                      setValueFilter(item.label === '—' ? '' : item.label);
                      setShowFilters(true);
                    }}
                  >
                    <span className="value-row-grid">
                      <span>
                        {item.label}
                        {columnMeta(activeName)?.value_labels?.[item.label]
                          ? ` ${columnMeta(activeName)?.value_labels?.[item.label]}`
                          : ''}
                      </span>
                      <span>{percentOfBase(item.count, countTotal)}%</span>
                      <span className="value-track">
                        <i style={{ width: `${percentOfBase(item.count, countTotal)}%` }} />
                      </span>
                    </span>
                  </Button>
                ))}
                {countsSettled ? (
                  <div className="variable-missing" data-none={missingCount === 0 || undefined}>
                    <span>Missing</span>
                    <span>{missingRowsCaption(missingCount, countTotal)}</span>
                  </div>
                ) : null}
                {project ? (
                  <Link className="variable-action" href={`/flow/p/${project.id}/tables`}>
                    Use as banner column <span aria-hidden="true">+</span>
                  </Link>
                ) : null}
                <div ref={lineageRef}>
                  <VariableLineagePanel
                    label={activeLabel}
                    builtFrom={columnDeps?.built_from || []}
                    usedBy={columnDeps?.used_by || []}
                    removedCases={removedCases}
                    restoring={restoringCases}
                    onRestore={restoreRemovedCases}
                  />
                </div>
              </div>
            ) : null}
            {side === 'variable' && codedColumn ? (
              <div className="output-body" ref={lineageRef}>
                <VariableLineagePanel
                  label={activeLabel}
                  builtFrom={columnDeps?.built_from || []}
                  usedBy={columnDeps?.used_by || []}
                  removedCases={removedCases}
                  restoring={restoringCases}
                  onRestore={restoreRemovedCases}
                />
              </div>
            ) : null}
          </ScrollArea>
        )}
      </FlowSidePanel>
      {anovaOpen ? (
        <AnovaModal
          columns={columns}
          datasetId={datasetId}
          projectId={project?.id}
          onClose={() => setAnovaOpen(false)}
        />
      ) : null}
      {mergeSmall ? (
        <MergeSmallAnswersDialog
          datasetId={datasetId}
          column={mergeSmall.field}
          questionLabel={mergeSmall.label}
          open
          onOpenChange={open => {
            if (!open) setMergeSmall(null);
          }}
          onApplied={nextId => {
            const previousId = datasetId || '';
            setMergeSmall(null);
            adoptVersion(previousId, nextId, 'Merged small answers into a new version.');
          }}
        />
      ) : null}
      {backCode ? (
        <BackCodeDialog
          datasetId={datasetId}
          column={backCode.field}
          open
          onOpenChange={open => {
            if (!open) setBackCode(null);
          }}
          onApplied={nextId => {
            const previousId = datasetId || '';
            setBackCode(null);
            adoptVersion(previousId, nextId, 'Back-coded Other answers into a new version.');
          }}
        />
      ) : null}
      {translateOpenEnd ? (
        <TranslateOpenEndDialog
          datasetId={datasetId}
          textColumn={translateOpenEnd.field}
          questionLabel={translateOpenEnd.label}
          open
          onOpenChange={open => {
            if (!open) setTranslateOpenEnd(null);
          }}
          onApplied={nextId => {
            const previousId = datasetId || '';
            setTranslateOpenEnd(null);
            adoptVersion(previousId, nextId, 'Translated open ends into a new version.');
          }}
        />
      ) : null}
      <NewVariableDialog
        datasetId={datasetId || undefined}
        questions={columns.filter(column => !isInternalColumn(column.name, column))}
        weightNames={weightColumns}
        open={newVariableOpen}
        onOpenChange={setNewVariableOpen}
        onApplied={(nextId, note) => adoptVersion(datasetId || '', nextId, note)}
      />
      <DataChecksDialog
        datasetId={datasetId || undefined}
        open={dataChecksOpen}
        onOpenChange={setDataChecksOpen}
        onShow={card => {
          const field = String(card.column || card.columns?.[0] || '').trim();
          if (!field) return;
          const index = names.findIndex(
            (name, i) =>
              name === field || variableNames[i] === field || columnMeta(name)?.name === field
          );
          if (index < 0) {
            setSheetNote('That question is not on the sheet.');
            return;
          }
          const shown = shownCols.findIndex(column => column.index === index);
          if (shown >= 0) setSelectedCol(shown);
          setSide('variable');
          setSheetNote(card.detail || card.title);
        }}
      />
      <MissingDataDialog
        datasetId={datasetId || undefined}
        open={missingDataOpen}
        onOpenChange={setMissingDataOpen}
        onSaved={saved => {
          const next = String(saved.dataset_id || '');
          const parent = String(saved.parent_dataset_id || datasetId || '');
          adoptVersion(
            parent,
            next,
            saved.summary || 'Complete-cases filter saved as a new version.'
          );
        }}
      />
      {weightOpen ? (
        <WeightPanel
          datasetId={datasetId}
          datasets={projectDatasets}
          onClose={() => setWeightOpen(false)}
          onAdopted={nextId => {
            setChosenId(nextId);
            setColPicked(false);
            onChanged?.();
            if (!project) return;
            void flowJson(`/api/projects/${project.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ active_dataset_id: nextId }),
            });
          }}
        />
      ) : null}
    </div>
  );
}

function TablesScreen({
  project,
  datasets,
  ready = false,
}: {
  project?: FlowProject;
  datasets: DatasetRow[];
  ready?: boolean;
}) {
  const projectHighlight = useProjectHighlightAnswer(project?.id, project?.highlight);
  const [chosen, setChosen] = useState('');
  const projectActiveId = project?.active_dataset_id || '';
  // The project's current version is the one source of truth. A pick here lasts only until the
  // current version changes (a save, an Undo, or a change on another page).
  useEffect(() => setChosen(''), [project?.id, projectActiveId]);
  const [initialStub, setInitialStub] = useState('');
  const [initialBanner, setInitialBanner] = useState('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInitialStub(params.get('stub') || '');
    setInitialBanner(params.get('banner') || '');
  }, [project?.id]);
  const files = datasets.filter(row => row.project_id === project?.id && datasetRowId(row));
  // Always open on the in-use version (not the newest prepare). A coding run may add
  // "Interview code variables" without activating it (TEN-303 C8 QA 13 Dec 06:15).
  // Drop a leftover File-picker id from another project after a switch without reload
  // (TEN-155 C1 QA 12 Dec — Check someone else's tables posted to Coffee while on FT).
  const versionFiles = files.map(row => ({
    dataset_id: datasetRowId(row),
    id: datasetRowId(row),
    parent_dataset_id: row.parent_dataset_id,
    origin_dataset_id: row.origin_dataset_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
  const datasetId =
    projectScopedVersionId(chosen, versionFiles, project?.active_dataset_id) || undefined;
  // Wait for the project's files so the first /tables call can name them (no owner scan).
  // Workspace "ready" alone is not enough — that used to mount with empty fileIds (TEN-55).
  if (
    namedProjectFileKey(
      files.map(row => datasetRowId(row)),
      ready
    ) === null
  ) {
    return (
      <section className="flow-panel" aria-busy="true">
        <Skeleton className="h-40 w-full" />
      </section>
    );
  }
  return (
    <TablesBuilder
      key={datasetId}
      datasetId={datasetId}
      projectId={project?.id}
      projectHighlight={projectHighlight || undefined}
      projectTableSettings={project?.table_settings}
      initialStub={initialStub}
      initialBanner={initialBanner}
      ready={ready}
      files={files.map(row => ({
        id: datasetRowId(row),
        name: datasetFileLabel(row),
        inUse: datasetRowId(row) === project?.active_dataset_id,
      }))}
      datasets={files}
      onFile={id =>
        tablesAdoptFile({
          projectId: project?.id,
          datasetId: id,
          setChosen,
        })
      }
      onAdopted={nextId =>
        tablesAdoptFile({
          projectId: project?.id,
          datasetId: nextId,
          setChosen,
        })
      }
    />
  );
}

function OutputPin({ pin }: { pin: ReportPin }) {
  const thin = pinIsThin(pin);
  const [lead, setLead] = useState(pin.support);
  const [bars, setBars] = useState(pin.bars || []);
  const [tables, setTables] = useState<RunTable[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready'>(thin && pin.runId ? 'loading' : 'ready');
  useEffect(() => {
    if (!thin || !pin.runId) return;
    let live = true;
    void fetchAnalysisRun(pin.runId).then(run => {
      if (!live) return;
      if (run) {
        const document = runDocument({
          op: run.op,
          title: run.report?.meta?.title,
          report: run.report,
          result: run.result,
          created_at: run.created_at,
        });
        const story = pinStory(document);
        if (story.support) setLead(story.support);
        if (story.bars.length) setBars(story.bars);
        const view = resultViewFromToolResults([{ result: run.result, report: run.report }]);
        if (view.tables.length) setTables(view.tables);
      }
      setPhase('ready');
    });
    return () => {
      live = false;
    };
  }, [thin, pin.runId]);
  if (phase === 'loading') {
    return (
      <article className="report-finding" aria-busy="true">
        <Skeleton className="h-36 w-full" />
      </article>
    );
  }
  if (tables.length) {
    return (
      <article className="report-finding">
        <AnalysisResult lead={lead || pin.headline} tables={tables} />
      </article>
    );
  }
  return (
    <article className="report-finding">
      <div className="report-finding-copy">
        <p className="flow-muted">{pin.citation}</p>
        <h3>{pin.headline}</h3>
        {lead ? <p>{lead}</p> : null}
        {bars.length ? (
          <div className="report-bars">
            {bars.map((bar, barIndex) => (
              <div key={`${pin.id}-${barIndex}-${bar.label}`}>
                <div className="report-bar-label">
                  <span>{bar.label}</span>
                  <span>{bar.percent.toFixed(1)}%</span>
                </div>
                <div className="report-bar-track">
                  <div
                    className="report-bar"
                    style={{ width: `${Math.max(0, Math.min(100, bar.percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function versionLabel(files: DatasetRow[], id: string, fallback: string): string {
  const file = files.find(row => datasetRowId(row) === id);
  return file ? sourceVersionTitle(file) : fallback.trim();
}

function ReportScreen({
  projectId,
  project,
  datasets,
  ready = false,
  labelsRevision = 0,
}: {
  projectId: string;
  project?: FlowProject;
  datasets: DatasetRow[];
  ready?: boolean;
  labelsRevision?: number;
}) {
  const queryClient = useQueryClient();
  const projectHighlight = useProjectHighlightAnswer(projectId, project?.highlight);
  const datasetId =
    project?.active_dataset_id || datasets.find(row => row.project_id === projectId)?.dataset_id;
  // Overview chrome (6a) paints immediately; Key findings keep their own skeleton.
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(REPORT_OVERVIEW_BOOT.phase);
  const [specs, setSpecs] = useState<
    {
      id: string;
      label: string;
      spec: Record<string, unknown>;
      datasetId?: string;
      number?: number;
    }[]
  >([]);
  const [picked, setPicked] = useState<string[]>([]);
  // Live tables the file check found, and whether every one has been opened yet.
  const [expectedLive, setExpectedLive] = useState<number | null>(null);
  const [tablesSettled, setTablesSettled] = useState(false);
  const [tables, setTables] = useState<ReportTable[]>([]);
  const [staleTables, setStaleTables] = useState<StaleTable[]>([]);
  const [rebuildOffers, setRebuildOffers] = useState<
    Record<string, { id: string; filename: string }>
  >({});
  const [findings, setFindings] = useState<ReportFinding[]>([]);
  const [findingsPhase, setFindingsPhase] = useState<'loading' | 'ready' | 'error'>(
    REPORT_OVERVIEW_BOOT.findingsPhase
  );
  const [findingsError, setFindingsError] = useState('');
  const [slidesReload, setSlidesReload] = useState(0);
  const [segmentId, setSegmentId] = useState<string | null>(null);
  const [template, setTemplate] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateSummary, setTemplateSummary] = useState('');
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [waveOpen, setWaveOpen] = useState(false);
  const [wavePrevious, setWavePrevious] = useState<WaveColumn[]>([]);
  const [waveNext, setWaveNext] = useState<WaveColumn[]>([]);
  const [waveFileName, setWaveFileName] = useState('');
  const [waveDatasetId, setWaveDatasetId] = useState('');
  const [waveMovers, setWaveMovers] = useState<WaveMover[]>([]);
  const [waveDifference, setWaveDifference] = useState<WaveDifference | null>(null);
  const [waveChoosing, setWaveChoosing] = useState(false);
  const waveUploadMemory = useRef<RememberedUpload | null>(null);
  const waveResumeJobId = useRef('');
  const fileStampsAttempted = useRef('');
  const [audienceNames, setAudienceNames] = useState<string[]>([]);
  const [overviewSlides, setOverviewSlides] = useState<OverviewSlide[]>(OVERVIEW_SLIDES);
  const [marketDecks, setMarketDecks] = useState<MarketDeckRow[]>([]);
  const [decksTick, setDecksTick] = useState(0);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  /** Finished banner-book export kept for Ready · Download when auto-save is blocked. */
  const [bannerReady, setBannerReady] = useState<{
    exportId: string;
    filename: string;
    downloadUrl: string;
  } | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const paneParam = searchParams.get('pane');
  const runParam = searchParams.get('run') || '';
  const [pane, setPane] = useState<ReportView>(() =>
    typeof window === 'undefined'
      ? 'overview'
      : initialReportView(projectId, new URLSearchParams(window.location.search).get('pane'))
  );
  const [openRunId, setOpenRunId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [staleErrors, setStaleErrors] = useState<Record<string, string>>({});
  const lastRun = useAnalysisSetupStore(s => s.lastRun);
  const seenRun = useRef(lastRun?.nonce || 0);
  /** Switcher only: remember this project's last manual view and keep the URL in sync. */
  const setView = useCallback(
    (view: ReportView) => {
      setPane(view);
      writeStoredReportView(projectId, view);
      const params = new URLSearchParams(searchParams.toString());
      params.set('pane', view);
      if (view !== 'outputs') params.delete('run');
      const query = params.toString();
      router.replace(`/flow/p/${projectId}/report${query ? `?${query}` : ''}`, { scroll: false });
    },
    [projectId, router, searchParams]
  );
  /** Deep link / programmatic: show the view but do not overwrite the switcher preference. */
  const showView = useCallback((view: ReportView) => {
    setPane(view);
  }, []);
  useEffect(() => {
    const fromUrl = reportViewFromPaneParam(paneParam);
    if (fromUrl) {
      showView(fromUrl);
    } else {
      showView(readStoredReportView(projectId) || 'overview');
    }
    setOpenRunId(runParam);
  }, [projectId, paneParam, runParam, showView]);
  useEffect(() => {
    if (!lastRun || lastRun.nonce === seenRun.current) return;
    seenRun.current = lastRun.nonce;
    showView('outputs');
    setOpenRunId(lastRun.runId);
    router.replace(analysisReportHref(`/flow/p/${projectId}`, lastRun.runId), { scroll: false });
  }, [lastRun, showView, router, projectId]);
  const reportPins = useProjectPins(projectId, []);

  const templateInput = useRef<HTMLInputElement>(null);

  // null while project files are unknown — never fire owner-scan /overview (TEN-55).
  const reportLoadKey = namedProjectFileKey(
    datasets.filter(row => row.project_id === projectId).map(row => datasetRowId(row)),
    ready
  );
  const reportFileKey = reportLoadKey ?? '';
  // While Analyse this survey is running, Banner book / Key findings refill from the
  // live list — tables land as they are built, not only when the job ends (TEN-130 C3).
  const surveyPassLive = useSyncExternalStore(
    subscribeSurveyPassLive,
    isSurveyPassLive,
    () => false
  );
  const liveRefetch = surveyPassLive ? SURVEY_PASS_LIVE_REFETCH_MS : false;
  const overviewQuery = useProjectOverview(
    projectId,
    reportFileKey,
    Boolean(datasetId && reportLoadKey !== null),
    { refetchInterval: liveRefetch }
  );
  const bannerReportDocument = useReportDocument(datasetId, { refetchInterval: liveRefetch });
  // The Banner book card counts what Download builds: every table the report
  // shows (saved, key findings, Report pages), one current copy of each title.
  // While a survey pass is live, never flash 0 when a refetch briefly has no rows —
  // that looked like the book was wiped (TEN-130 C3).
  const savedTotalLiveRef = useRef(0);
  const savedTotal = useMemo(() => {
    const rows = overviewQuery.data?.tables;
    if (!Array.isArray(rows)) {
      return surveyPassLive ? savedTotalLiveRef.current : 0;
    }
    const next = bannerBookMembershipIds({
      listRows: rows.map(row => ({
        spec_id: String(row.spec_id || ''),
        origin: (row as { origin?: string | null }).origin,
        label: String(row.label || ''),
        table_number: Number(row.table_number) || 0,
        definition: (row as { definition?: TableDefinition | null }).definition,
      })),
      reportDocument: bannerReportDocument.data?.has_document
        ? bannerReportDocument.data.document
        : null,
    }).length;
    if (surveyPassLive && next === 0 && savedTotalLiveRef.current > 0) {
      return savedTotalLiveRef.current;
    }
    savedTotalLiveRef.current = next;
    return next;
  }, [overviewQuery.data, bannerReportDocument.data, surveyPassLive]);
  const bannerTablesLoaded =
    Array.isArray(overviewQuery.data?.tables) || (surveyPassLive && savedTotalLiveRef.current > 0);
  const bannerCard = bannerBookCardView({
    tablesLoaded: bannerTablesLoaded,
    savedTotal,
  });

  const writeFindings = useCallback(
    (nextTables: ReportTable[], nextSegment: string | null, nextCut: RowCut[] | null) => {
      setFindingsError('');
      setFindings(nextTables.map(table => findingFromTable(table, nextSegment, nextCut)));
      setFindingsPhase('ready');
    },
    []
  );

  useEffect(() => {
    if (!datasetId) {
      if (!ready) return;
      setSpecs([]);
      setPicked([]);
      setTables([]);
      setStaleTables([]);
      setFindings([]);
      setExpectedLive(0);
      setTablesSettled(true);
      setPhase('ready');
      setFindingsPhase('ready');
      return;
    }
    let live = true;
    // The file list arrives after the first paint. Waiting for it keeps the
    // overview on those files instead of scanning every file in the account.
    if (reportLoadKey === null) return;
    // One fetch via useProjectOverview (shared with Outputs). Do not re-hit /overview here.
    if (overviewQuery.isError) {
      setTablesSettled(false);
      setError('Could not load saved tables');
      setPhase('error');
      setFindingsPhase('error');
      return;
    }
    if (!overviewQuery.data) {
      setFindingsPhase('loading');
      return;
    }
    // Do not clear deliverable errors (banner book timeout / failure) when
    // overview refetches — that wiped the card back to idle with no message.
    const overview = overviewQuery.data;
    void (async () => {
      if (!live || !overview?.ok || !Array.isArray(overview.tables)) {
        throw new Error('Could not load saved tables');
      }
      // Overview GET never opens parquet; POST file-stamps writes legacy byte aliases
      // so unchanged files stop looking Out of date (TEN-150 / TEN-274).
      if (overview.stamps_pending) {
        setExpectedLive(null);
        setTablesSettled(false);
        const stampIds = [
          ...new Set(
            overview.tables
              .map(row => String(row.dataset_id || '').trim())
              .filter(Boolean)
              .concat(datasetId ? [datasetId] : [])
          ),
        ];
        const stampKey = `${projectId}:${stampIds.slice().sort().join(',')}`;
        if (stampIds.length && fileStampsAttempted.current !== stampKey) {
          fileStampsAttempted.current = stampKey;
          await flowJson('/datasets/file-stamps', {
            method: 'POST',
            body: JSON.stringify({ dataset_ids: stampIds }),
            signal: AbortSignal.timeout(60_000),
          }).catch(() => null);
          if (!live) return;
          await invalidateProjectOverview(queryClient, projectId);
          return;
        }
      }
      const runs = (overview.runs || []) as Parameters<typeof pinsFromRuns>[0];
      rememberReportRuns(projectId, runs);
      applyServerPins(projectId, pinsFromRuns(runs));
      seedProjectOutputs(
        queryClient,
        projectId,
        reportFileKey,
        runs,
        datasets
          .filter(row => row.project_id === projectId)
          .map(row => ({ id: datasetRowId(row), name: datasetFileLabel(row) }))
          .filter(file => file.id)
      );
      const tableHeld = (row: { stale?: boolean; missing_questions?: string[] }) =>
        Boolean(row.stale) || Boolean(row.missing_questions && row.missing_questions.length);
      const staleRows = overview.tables.filter(tableHeld);
      const liveRows = overview.tables.filter(row => row.spec_id && !tableHeld(row));
      setExpectedLive(liveRows.length);
      setTablesSettled(false);
      setStaleTables(
        uniqueStale(
          staleRows.map(row => ({
            id: String(row.spec_id || ''),
            label: String(row.label || ''),
            number: Number(row.table_number) || 0,
            datasetId: String(row.dataset_id || ''),
            filename: String(row.filename || ''),
            detail: String(row.detail || ''),
          }))
        )
      );
      setFindings((overview.findings || []).map(findingFromOverview));
      setFindingsPhase('ready');
      // Paint the Report editor shell before tabulating every live spec.
      // Unbounded parallel GETs were keeping the skeleton up for 40s+.
      setPhase('ready');
      const meta = await fetchDatasetMetadata<{
        columns?: {
          name?: string;
          label?: string;
          value_labels?: Record<string, string> | null;
        }[];
      }>(queryClient, datasetId).catch(() => ({ columns: [] }));
      if (!live) return;
      const questions = (meta.columns || []).map(column => ({
        name: column.name || '',
        label: column.label || '',
      }));
      const labels = Object.fromEntries(
        (meta.columns || []).map(column => [column.name || '', column.value_labels || null])
      );
      // Overview titles can still carry codes until tables load; rewrite labels now.
      setFindings(current =>
        current.map(finding => ({
          ...finding,
          eyebrow: titledWithQuestions(finding.eyebrow, questions),
          headline: titledWithQuestions(finding.headline, questions),
          support: titledWithQuestions(finding.support, questions),
        }))
      );
      setStaleTables(current =>
        current.map(table => ({
          ...table,
          label: titledWithQuestions(table.label, questions),
        }))
      );
      // Overview already classified live vs stale. POST tables/open only re-classifies
      // (deferred, no book) — waiting on it before every GET added a wasted round-trip (TEN-55).
      const { cached: cachedBooks } = splitCachedTableBooks(
        queryClient,
        liveRows.map(row => ({
          ...row,
          specId: String(row.spec_id || ''),
          datasetId: String(row.dataset_id || datasetId),
        }))
      );
      const rows = liveRows.map(row => ({
        id: String(row.spec_id || ''),
        label: String(row.label || ''),
        datasetId: String(row.dataset_id || datasetId),
        filename: String(row.filename || ''),
        number: Number(row.table_number) || 0,
      }));
      const settled = await loadTablesSettled(
        rows,
        row => {
          const cached = cachedBooks.get(row.id);
          if (cached) return Promise.resolve(cached);
          return fetchTableBook(queryClient, row.datasetId, row.id, { timeoutMs: 30_000 });
        },
        {
          concurrency: 4,
          // Each finding gets its lead as soon as its table opens, not when all of them have.
          onReady: (row, detail) => {
            if (!live) return;
            const note = tableFileNote(row, datasetId);
            const named = titledWithQuestions(row.label, questions);
            const label = note ? `${named} (${note})` : named;
            const early = findingFromTable(
              reportTableFromBook(row.id, label, row.number, detail, labels),
              null,
              null
            );
            setFindings(current =>
              current.map(finding =>
                finding.id === row.id ? { ...early, pending: false } : finding
              )
            );
          },
        }
      );
      if (!live) return;
      const readyRows = settled.ready.map(({ row, detail }) => {
        const note = tableFileNote(row, datasetId);
        const named = titledWithQuestions(row.label, questions);
        const label = note ? `${named} (${note})` : named;
        const spec = (detail.spec as Record<string, unknown>) || {};
        return {
          id: row.id,
          label,
          datasetId: row.datasetId,
          number: row.number,
          spec,
          table: reportTableFromBook(row.id, label, row.number, detail, labels),
        };
      });
      if (liveRows.length > 0 && readyRows.length === 0 && settled.failed.length > 0) {
        throw new Error('Could not load saved tables. Try again.');
      }
      setSpecs(
        readyRows.map(row => ({
          id: row.id,
          label: row.label,
          spec: row.spec,
          datasetId: row.datasetId,
          number: row.number,
        }))
      );
      setPicked(readyRows.map(row => row.id));
      setTablesSettled(true);
      setStaleTables(current =>
        uniqueStale([...current, ...settled.stale]).map(table => ({
          ...table,
          label: titledWithQuestions(table.label, questions),
        }))
      );
      const nextTables = distinctTables(readyRows.map(row => row.table));
      setTables(nextTables);
      setSegmentId(null);
      writeFindings(nextTables, null, null);
    })().catch(err => {
      if (!live) return;
      setTablesSettled(false);
      setError(err instanceof Error ? err.message : 'Could not load saved tables');
      setPhase('error');
    });
    return () => {
      live = false;
    };
    // overviewQuery.dataUpdatedAt re-runs after invalidate (refresh); do not fetch /overview again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    datasetId,
    writeFindings,
    projectId,
    reportLoadKey,
    reportFileKey,
    labelsRevision,
    overviewQuery.data,
    overviewQuery.dataUpdatedAt,
    overviewQuery.isError,
    queryClient,
  ]);

  useEffect(() => {
    if (!refreshKey) return;
    // An explicit refresh also drops the cached table books, so the one refetch is current.
    if (datasetId) void invalidateDatasetTables(queryClient, datasetId, { projectId });
    else void invalidateProjectOverview(queryClient, projectId);
    if (datasetId) void invalidateReportDocument(queryClient, datasetId);
  }, [refreshKey, queryClient, projectId, datasetId]);

  const selected = specs.filter(
    row => picked.includes(row.id) && Object.keys(row.spec || {}).length > 0
  );
  const savedCount = savedTableTotal([specs, staleTables]);
  const refreshSpecIds = waveRefreshSpecIds(selected, staleTables);
  const liveCount = specs.length;
  const tableCountLabel = reportTableCountLabel({
    opened: liveCount,
    expected: expectedLive,
    total: savedTotal || savedCount,
    settled: tablesSettled,
  });

  const rebuildStale = async (table: StaleTable, targetId?: string) => {
    setBusy(`rebuild-${table.id}`);
    setError('');
    setStaleErrors(current => ({ ...current, [table.id]: '' }));
    try {
      const result = await flowJson<{
        ok?: boolean;
        blocked?: boolean;
        detail?: string;
        clean_dataset_id?: string;
        clean_filename?: string;
        table_number?: number;
        weight_note?: string;
      }>(`/datasets/${datasetId}/tables/${table.id}/rebuild`, {
        method: 'POST',
        body: JSON.stringify(targetId ? { dataset_id: targetId } : {}),
      });
      if (result.blocked) {
        const message = result.detail || 'This file has a scale problem.';
        setStaleErrors(current => ({ ...current, [table.id]: message }));
        if (result.clean_dataset_id) {
          setRebuildOffers(current => ({
            ...current,
            [table.id]: {
              id: result.clean_dataset_id || '',
              filename: result.clean_filename || 'the latest file',
            },
          }));
        }
        return;
      }
      const number = result.table_number || table.number;
      setRefreshKey(key => key + 1);
      const weightNote = result.weight_note ? ` ${result.weight_note}` : '';
      setNote(`T${number} rebuilt.${weightNote}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not rebuild that table';
      setStaleErrors(current => ({ ...current, [table.id]: message }));
    } finally {
      setBusy('');
    }
  };

  // The project's current file first (what the Report reads); a table's or pin's own file only
  // when the project has none, so a table kept from an older file never sends an export there.
  const exportFileId = currentExportDatasetId(
    datasetId,
    selected.map(row => row.datasetId),
    reportPins.map(pin => pin.datasetId)
  );

  // The project's template is stored on it: reload brings it back, and every deck uses it
  // until it is changed or cleared.
  useEffect(() => {
    if (!exportFileId) return;
    let cancelled = false;
    void flowJson<{
      has_template?: boolean;
      name?: string;
      summary?: string;
    }>(`/datasets/${exportFileId}/export/deck/template`)
      .then(stored => {
        if (cancelled || !stored.has_template) return;
        setTemplateName(current => current || stored.name || 'Saved template');
        setTemplateSummary(current => current || stored.summary || '');
      })
      .catch(() => {
        /* No stored template, or it could not be read: the default layout applies. */
      });
    return () => {
      cancelled = true;
    };
  }, [exportFileId]);

  // A report filter re-runs every saved table on the kept respondents; the findings follow it.
  const reportFilter = useReportFilter(exportFileId);
  const reportFilterParamKey = reportFilterKey(reportFilter);
  const [filteredTables, setFilteredTables] = useState<ReportTable[] | null>(null);
  const wasFiltered = useRef(false);
  const segmentForFilter = useRef<string | null>(null);
  segmentForFilter.current = segmentId;
  useEffect(() => {
    if (!exportFileId || !specs.length) return;
    if (!reportFilterParamKey) {
      if (!wasFiltered.current) return;
      wasFiltered.current = false;
      setFilteredTables(null);
      setFindingsError('');
      writeFindings(tables, segmentForFilter.current, null);
      return;
    }
    wasFiltered.current = true;
    let live = true;
    setFindingsPhase('loading');
    setFindingsError('');
    void (async () => {
      const meta = await fetchDatasetMetadata<{
        columns?: { name?: string; value_labels?: Record<string, string> | null }[];
      }>(queryClient, exportFileId).catch(() => ({ columns: [] }));
      if (!live) return;
      const labels = Object.fromEntries(
        (meta.columns || []).map(column => [column.name || '', column.value_labels || null])
      );
      const { resolveTablePayload } = await import('@/lib/tables-async');
      const opened: ReportTable[] = [];
      let failure = '';
      for (let start = 0; start < specs.length; start += 4) {
        const chunk = specs.slice(start, start + 4);
        const results = await Promise.all(
          chunk.map(async row => {
            try {
              const body = await flowJson<Record<string, unknown>>(
                tableBookPath(row.datasetId || exportFileId, row.id, reportFilterParamKey)
              );
              const book = await resolveTablePayload(body);
              return reportTableFromBook(row.id, row.label, row.number || 0, book, labels);
            } catch (err) {
              failure ||= reportFilterErrorText(err, 'Could not re-run the tables on that filter.');
              return null;
            }
          })
        );
        if (!live) return;
        opened.push(...results.filter((table): table is ReportTable => Boolean(table)));
      }
      if (!live) return;
      const next = distinctTables(opened);
      setFilteredTables(next);
      if (!next.length) {
        setFindings([]);
        setFindingsError(failure || 'Could not re-run the tables on that filter.');
      } else {
        setFindingsError('');
      }
      if (next.length) writeFindings(next, segmentForFilter.current, null);
      else setFindingsPhase('ready');
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run on the filter and the tables, not on every segment pick
  }, [exportFileId, reportFilterParamKey, specs, tables]);

  const reloadMarketDecks = useCallback(async () => {
    if (!exportFileId) {
      setMarketDecks([]);
      return;
    }
    try {
      const page = await flowJson<{ decks?: MarketDeckRow[] }>(`/datasets/${exportFileId}/decks`);
      setMarketDecks(
        (page.decks || []).filter(row =>
          Boolean(row.family_id || row.group_label || row.new_data || row.overview)
        )
      );
    } catch {
      setMarketDecks([]);
    }
  }, [exportFileId]);

  useEffect(() => {
    void reloadMarketDecks();
  }, [reloadMarketDecks, decksTick, refreshKey]);

  const refreshMarketDecks = async () => {
    if (!exportFileId) return;
    const familyId = marketDecks.find(row => row.family_id)?.family_id || '';
    const created = await flowJson<{
      n_refreshed?: number;
      note?: string;
      refreshed?: { export_id?: string; label?: string }[];
    }>(`/datasets/${exportFileId}/export/deck/refresh/batch`, {
      method: 'POST',
      body: refreshDecksBatchPayload({
        familyId: familyId || undefined,
        onlyNewData: true,
      }),
    });
    setNote(
      created.note ||
        `Refreshed ${created.n_refreshed || 0} deck${(created.n_refreshed || 0) === 1 ? '' : 's'}.`
    );
    setDecksTick(value => value + 1);
  };

  const deck = async (
    recipe?: OverviewBuildRequest,
    opts?: {
      onProgress?: (progress: import('@/lib/office-deck-job').OverviewDeckProgress) => void;
      /** Slides → Download: export the pages as the author sees and edited them. */
      exactDocument?: boolean;
      /**
       * Overview → Client deck → Download: the Slides pages when there are any, otherwise a
       * deck built from the saved tables. Never a dead end on an empty Slides pane.
       */
      slidesWhenPresent?: boolean;
    }
  ) => {
    setError('');
    setNote('Building the PowerPoint file');

    // Audience overview: auto-build the standard tables from the saved audience.
    if (recipe && exportFileId) {
      const overviewOptions = {
        headline: recipe.headline,
        footnote: recipe.footnote,
        hide_low: recipe.hideLow,
        low_base_threshold: recipe.lowBaseThreshold,
        ...(recipe.highlightAnswer ? { highlight_answer: recipe.highlightAnswer } : {}),
        ...(recipe.competitiveSet?.length ? { competitive_set: recipe.competitiveSet } : {}),
        ...(recipe.compareTo ? { compare_to: recipe.compareTo } : {}),
        ...(recipe.profileThemes?.length ? { profile_themes: recipe.profileThemes } : {}),
      };
      const { exportOverviewDeckAndDownload } = await import('@/lib/office-deck-job');
      const asPdf = recipe.format === 'pdf';
      const stem =
        recipe.perMarket && recipe.perMarket.values.length > 1
          ? 'audience-overview-by-market'
          : 'audience-overview';
      const created = await exportOverviewDeckAndDownload(
        exportFileId,
        stem,
        JSON.parse(
          overviewDeckPayload({
            audience: recipe.audience,
            slides: recipe.slides,
            options: overviewOptions,
            templateName: templateName || undefined,
            templateBase64: template || undefined,
            perMarket: recipe.perMarket,
            retryJobId: recipe.retryJobId,
            format: asPdf ? 'pdf' : undefined,
          })
        ) as Record<string, unknown>,
        {
          onProgress: message => setNote(message),
          onOverviewProgress: opts?.onProgress,
        }
      );
      const lowBases = Array.isArray(created.low_bases)
        ? (created.low_bases as { title?: string; note?: string; base?: number; group?: string }[])
        : [];
      const slidesStatus = Array.isArray(created.slides_status)
        ? (created.slides_status as {
            id?: string;
            title?: string;
            unsupported?: boolean;
            reason?: string | null;
          }[])
        : [];
      if (lowBases.length || slidesStatus.length) {
        setOverviewSlides(current =>
          current.map(slide => {
            const status = slidesStatus.find(
              item => String(item.id || '').toLowerCase() === String(slide.id || '').toLowerCase()
            );
            const hit = lowBases.find(note => {
              const title = String(note.title || '').toLowerCase();
              return (
                title.includes(slide.title.toLowerCase().slice(0, 10)) ||
                title.includes(String(slide.id || '').toLowerCase())
              );
            });
            let next = slide;
            if (status) {
              next = {
                ...next,
                unsupported: Boolean(status.unsupported),
                reason: status.reason || undefined,
              };
            }
            if (hit) {
              next = {
                ...next,
                lowBase: true,
                lowBaseNote:
                  hit.note ||
                  (hit.base != null
                    ? `One group has a base of ${hit.base} · shown with a low-base note`
                    : 'shown with a low-base note'),
              };
            }
            return next;
          })
        );
      }
      const nCopies = Number(created.n_copies || 0);
      const outcome = created.outcome as import('@/lib/office-deck-job').OverviewBuildOutcome;
      if (outcome?.partial) {
        const missed = outcome.failed.length;
        setNote(
          `${nCopies} market deck${nCopies === 1 ? '' : 's'} built, ${missed} did not finish. ` +
            'The built decks are saved. Retry builds only the failed markets.'
        );
        setDecksTick(value => value + 1);
        return outcome;
      }
      setNote(
        String(created.note || '') ||
          (nCopies > 1
            ? `Downloaded ${nCopies} market decks and saved them as recipes.`
            : 'Overview deck downloaded and saved as a recipe.')
      );
      setDecksTick(value => value + 1);
      return outcome;
    }

    const outputs = deliverableOutputs(reportPins, 'deck');
    const hasPins = reportPins.length > 0;
    const asksExact = Boolean(opts?.exactDocument);
    const slidesWhenPresent = Boolean(opts?.slidesWhenPresent);
    if (
      !exportFileId ||
      (!asksExact && !slidesWhenPresent && !selected.length && !outputs.length)
    ) {
      setError(
        staleTables.length && !outputs.length
          ? 'Rebuild or deselect tables built on an older file before exporting.'
          : 'Add an output to the report, or save a table, before building a deck.'
      );
      return;
    }

    // Flush any Slides edit still in the save debounce so Download sees it.
    try {
      const { flushPendingReportDocuments } = await import('@/lib/report-document-flush');
      await flushPendingReportDocuments();
      // Give the PUT a moment to land before we read the stored document.
      await new Promise<void>(resolve => setTimeout(resolve, 50));
    } catch {
      /* Editor may not be mounted (Overview-only download). */
    }
    let reportDocument = reportDocumentForApi(documentFromPins(reportPins));
    try {
      const stored = await flowJson<{
        document?: Record<string, unknown> | null;
        has_document?: boolean;
      }>(`/datasets/${exportFileId}/report/document`);
      if (stored.has_document && stored.document && Array.isArray(stored.document.pages)) {
        reportDocument = stored.document;
      }
    } catch {
      /* Fall back to pins when no reshaped document is stored. */
    }
    const pageCount = Array.isArray(reportDocument.pages)
      ? (reportDocument.pages as unknown[]).length
      : 0;
    const { deckExportMode } = await import('@/lib/office-deck-job');
    const mode = deckExportMode({
      exactDocument: asksExact,
      slidesWhenPresent,
      pageCount,
      savedTables: selected.length,
      outputs: outputs.length,
    });
    if (mode.kind === 'empty') {
      setError(
        mode.reason === 'no_pages'
          ? hasPins
            ? 'There are no pages to export yet.'
            : 'Add a page to Slides before downloading the PowerPoint.'
          : staleTables.length && !outputs.length
            ? 'Rebuild or deselect tables built on an older file before exporting.'
            : 'Add a page to Slides or save a table before downloading the PowerPoint.'
      );
      return;
    }
    const exactDocument = mode.kind === 'slides';
    const deckStem = (project?.name || 'deck').trim() || 'deck';
    const { exportOfficeDeckAndDownload } = await import('@/lib/office-deck-job');
    const { reportDeckBody } = await import('@/lib/office-deck-job');
    const built = await exportOfficeDeckAndDownload(
      exportFileId,
      deckStem,
      // Report pages carry their own titles; Overview findings are never sent by position,
      // which paired the wrong table under each slide title.
      reportDeckBody({
        specIds: selected.map(row => row.id),
        outputs,
        reportDocument,
        name: deckStem,
        template,
        templateName,
        exactDocument,
        // Same respondent picks as Report → Filter (TEN-152).
        reportFilter: reportFilterParamKey || undefined,
      }),
      { onProgress: message => setNote(message) }
    );
    // Live text the export could not bring up to date is said out loud, not left in silently.
    const { staleLiveTextWarning } = await import('@/lib/report-document');
    const warning = staleLiveTextWarning(built?.stale_live_text, reportDocument);
    setNote(warning ? `Deck downloaded. ${warning}` : 'Deck downloaded.');
    setDecksTick(value => value + 1);
  };

  /** The Slides document exactly as shown: same pages, order and edited text, hidden pages left out. */
  const slidesDeck = () => deck(undefined, { exactDocument: true });

  /** Overview → Client deck → Download: the Slides pages when there are any, else the saved tables. */
  const clientDeck = () => deck(undefined, { slidesWhenPresent: true });

  const run = (name: string, action: () => Promise<unknown>) => {
    setBusy(name);
    void action()
      .catch(err => setError(String(err instanceof Error ? err.message : err)))
      .finally(() => setBusy(''));
  };

  const generate = async () => {
    const outputs = deliverableOutputs(reportPins, 'deck');
    if (!exportFileId || (!selected.length && !outputs.length)) {
      setError('Add an output to the report, or save a table, before generating.');
      return;
    }
    setError('');
    setNote('');
    await deck();
    await bannerBook();
    await topline();
    setNote('Deck, banner book, and topline downloaded.');
  };

  const bannerBook = async () => {
    // Card copy is "Every saved table": every table in the report by id —
    // one current copy per title, never the Overview open/picked
    // subset, and never the wave dialog's last audience name as the file stem.
    const exportDatasetId = currentExportDatasetId(
      datasetId,
      selected.map(row => row.datasetId),
      specs.map(row => row.datasetId),
      staleTables.map(table => table.datasetId)
    );
    if (!exportDatasetId) {
      setError('Save a table before building a banner book.');
      return;
    }
    if (!bannerCard.downloadReady) {
      setError(
        bannerTablesLoaded
          ? 'Save a table before building a banner book.'
          : 'Still counting saved tables. Try again in a moment.'
      );
      return;
    }
    setError('');
    setBannerReady(null);
    setNote('Preparing the banner book');
    const { bannerBookFromTables, overviewBannerBookArgs } =
      await import('@/components/flow/export-dialog');
    const { bannerBookReadyLine } = await import('@/lib/banner-book-job');
    const request = overviewBannerBookArgs({
      datasetId: exportDatasetId,
      projectId,
      projectName: project?.name,
      reportFilter: reportFilterParamKey || undefined,
    });
    const ready = await bannerBookFromTables(request.datasetId, request.stem, {
      ...request.opts,
      onProgress: message => setNote(message),
    });
    setBannerReady(ready);
    setNote(bannerBookReadyLine(ready.filename));
  };

  const downloadReadyBannerBook = async () => {
    if (!bannerReady) return;
    setError('');
    const { downloadJobFile } = await import('@/lib/dataset-job');
    await downloadJobFile(
      { download_url: bannerReady.downloadUrl, filename: bannerReady.filename },
      bannerReady.filename
    );
    setNote('Banner book downloaded.');
  };

  const topline = async () => {
    const live = specs.filter(row => row.id);
    const outputs = deliverableOutputs(reportPins, 'topline');
    if (!tablesSettled) {
      // Tables still opening: a topline now would leave them out, or say there is nothing to build.
      setError('Still opening your tables. Try again in a moment.');
      return;
    }
    if (!exportFileId || (!live.length && !outputs.length)) {
      setError('Add an output to the report, or save a table, before building a topline.');
      return;
    }
    setError('');
    await downloadExport(`/datasets/${exportFileId}/export/topline`, 'topline.docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spec_ids: live.map(row => row.id), outputs }),
    });
    setNote('Topline downloaded.');
  };

  const filterSegmentActions = (
    <>
      {exportFileId ? <ReportFilterControl datasetId={exportFileId} projectId={projectId} /> : null}
      {exportFileId && segmentChoices(tables).length ? (
        <ReportSegmentsControl
          datasetId={exportFileId}
          columns={segmentChoices(tables)}
          segmentId={segmentId}
          onSegmentId={next => {
            setSegmentId(next);
            writeFindings(filteredTables ?? tables, next, null);
          }}
        />
      ) : null}
    </>
  );

  if (pane === 'outputs') {
    return (
      <section className="report-page outputs-page">
        <ReportOutputs
          lead={<ReportPaneSwitch pane={pane} onChange={setView} />}
          projectId={projectId}
          openRunId={openRunId}
          refreshKey={lastRun?.nonce || 0}
          ready={ready}
          findings={findings.map(finding => ({ id: finding.id, label: finding.eyebrow }))}
          files={datasets
            .filter(row => row.project_id === projectId)
            .map(row => ({
              id: datasetRowId(row),
              name: datasetFileLabel(row),
            }))
            .filter(file => file.id)}
        />
      </section>
    );
  }

  if (pane === 'history') {
    return (
      <section className="report-page" data-testid="report-history-pane">
        <AnalysisHistoryScreen
          lead={<ReportPaneSwitch pane={pane} onChange={setView} />}
          projectId={projectId}
          ready={ready}
          files={datasets
            .filter(row => row.project_id === projectId)
            .map(row => ({
              id: datasetRowId(row),
              name: datasetFileLabel(row),
            }))
            .filter(file => file.id)}
        />
      </section>
    );
  }

  if (pane === 'scorecard') {
    return (
      <section className="report-page" data-testid="report-scorecard-pane">
        <div className="report-toolbar">
          <ReportPaneSwitch pane={pane} onChange={setView} />
        </div>
        <ConceptScorecardHost projectId={projectId} />
      </section>
    );
  }

  if (pane === 'slides') {
    return (
      <section className="report-page report-slides-page">
        <div className="report-toolbar">
          <ReportPaneSwitch pane={pane} onChange={setView} />
          <div className="report-toolbar-actions">
            {filterSegmentActions}
            <ReportTemplateEntry
              datasetId={exportFileId || ''}
              onBuilt={() => {
                setView('slides');
                setNote('Template pages added to Slides.');
                setDecksTick(value => value + 1);
                setSlidesReload(value => value + 1);
              }}
            />
            <Button
              className="flow-btn primary"
              type="button"
              disabled={busy !== ''}
              onClick={() => run('deck', slidesDeck)}
            >
              {busy === 'deck' ? 'Building…' : 'Download PPTX'}
            </Button>
          </div>
        </div>
        {note ? <p className="flow-muted">{note}</p> : null}
        {error ? <p className="flow-error">{error}</p> : null}
        <ReportFilterBanner datasetId={exportFileId || null} />
        <ReportEditor
          datasetId={exportFileId || null}
          projectId={projectId}
          pins={reportPins}
          labelsRevision={labelsRevision + slidesReload}
          focusRunId={openRunId}
          projectHighlight={projectHighlight || undefined}
          fileListReady={reportLoadKey !== null}
          staleSpecIds={staleTables.map(table => table.id)}
          onUpdateOutdated={() => {
            setWaveNext([]);
            setWaveFileName('');
            setWaveDatasetId('');
            setWaveMovers([]);
            setWaveDifference(null);
            setWaveChoosing(false);
            setWaveOpen(true);
          }}
        />
      </section>
    );
  }

  if (phase === 'error') {
    return (
      <section className="report-page">
        <div className="report-toolbar">
          <ReportPaneSwitch pane={pane} onChange={setView} />
        </div>
        <p className="flow-error">{error || 'Could not load this report.'}</p>
        <Button
          className="flow-btn"
          type="button"
          onClick={() => {
            setError('');
            setFindingsPhase('loading');
            setTablesSettled(false);
            setPhase('loading');
            setRefreshKey(key => key + 1);
          }}
        >
          Try again
        </Button>
      </section>
    );
  }

  return (
    <section className="report-page">
      <div className="report-toolbar">
        <ReportPaneSwitch pane={pane} onChange={setView} />
        <div className="report-toolbar-actions">
          {filterSegmentActions}
          <ReportTemplateEntry
            datasetId={exportFileId || ''}
            onBuilt={() => {
              setView('slides');
              setNote('Template pages added to Slides.');
              setDecksTick(value => value + 1);
              setSlidesReload(value => value + 1);
            }}
          />
        </div>
      </div>
      <ReportFilterBanner datasetId={exportFileId || null} />
      <div className="report-sheet">
        <div className="report-lead">
          <h1>{project?.name || 'Report'}</h1>
          <p className="report-meta">
            <span className="ink">{tableCountLabel}</span>
          </p>
        </div>
        <StudyBriefSummary key={projectId} projectId={projectId} />
        {overviewOpen ? (
          <OverviewDeck
            audience={audienceNames[0] || ''}
            audiences={audienceNames}
            slides={overviewSlides}
            templateName={templateName || undefined}
            templateSummary={templateSummary || undefined}
            datasetId={exportFileId || undefined}
            projectLabel={project?.name || undefined}
            projectHighlight={projectHighlight || undefined}
            dataLabel={
              datasets.find(row => datasetRowId(row) === exportFileId)?.original_filename ||
              undefined
            }
            onReplaceTemplate={() => templateInput.current?.click()}
            onBuild={async (request, buildOpts) => {
              const outcome = await deck(request, buildOpts);
              // A partial build keeps the dialog open: built decks to download, failed to retry.
              if (!outcome?.partial) setOverviewOpen(false);
              return outcome;
            }}
            onClose={() => setOverviewOpen(false)}
          />
        ) : null}
        {waveOpen ? (
          <WaveRefresh
            previous={wavePrevious}
            next={waveNext}
            fileName={waveFileName || undefined}
            deckLabel={
              marketDecks[0]?.name ||
              (refreshSpecIds.length ? `Saved tables (${refreshSpecIds.length})` : undefined)
            }
            audienceLabel={audienceNames[0] || undefined}
            movers={waveMovers}
            difference={waveDifference}
            choosingFile={waveChoosing}
            onPickFile={async file => {
              if (!isAcceptedUploadExtension(file.name)) {
                setError('That file type is not supported for a second wave.');
                return;
              }
              const token = getStytchBearerForTensrApi();
              if (!token) {
                setError('Sign in again to upload a second wave.');
                return;
              }
              setWaveChoosing(true);
              setError('');
              try {
                const reused = rememberedDatasetId(waveUploadMemory.current, file);
                let nextDatasetId = reused || '';
                if (!nextDatasetId) {
                  const uploaded = await uploadDatasetFile(file, token, 'workspace');
                  nextDatasetId = uploaded.dataset_id;
                  waveUploadMemory.current = {
                    name: file.name,
                    size: file.size,
                    lastModified: file.lastModified,
                    datasetId: nextDatasetId,
                  };
                }
                const meta = await flowJson<{
                  columns?: {
                    name?: string;
                    label?: string | null;
                    producing_operation?: string | null;
                  }[];
                }>(`/datasets/${nextDatasetId}/metadata`);
                const columns: WaveColumn[] = (meta.columns || [])
                  .filter(column => {
                    const name = String(column.name || '').trim();
                    return Boolean(name) && !isInternalColumn(name, column);
                  })
                  .map(column => ({
                    name: String(column.name || '').trim(),
                    label: String(column.label || column.name || '').trim(),
                  }));
                setWaveNext(columns);
                setWaveFileName(file.name);
                setWaveDatasetId(nextDatasetId);
                setWaveMovers([]);
                setWaveDifference(null);
                waveResumeJobId.current = '';
                // Pre-build movers from matched tables on both waves (Paper 8b sidebar).
                if (exportFileId && nextDatasetId) {
                  const preview = await flowJson<{
                    movers?: WaveMover[];
                    build_ready?: boolean;
                    difference?: WaveDifference | null;
                  }>(`/datasets/${exportFileId}/export/deck/movers-preview`, {
                    method: 'POST',
                    body: JSON.stringify({
                      wave_dataset_id: nextDatasetId,
                      spec_ids: refreshSpecIds.length ? refreshSpecIds : undefined,
                    }),
                  }).catch(() => null);
                  if (preview && Array.isArray(preview.movers)) {
                    setWaveMovers(preview.movers);
                  }
                  if (preview?.difference) setWaveDifference(preview.difference);
                }
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'Could not read that second-wave file.'
                );
                throw err;
              } finally {
                setWaveChoosing(false);
              }
            }}
            onBuild={async (
              request: WaveRefreshBuildRequest,
              helpers
            ): Promise<WaveRefreshBuildResult> => {
              if (!exportFileId) {
                throw new Error('Open a dataset on Report before refreshing a wave.');
              }
              if (!waveDatasetId) {
                throw new Error('Choose a second-wave file before building a new version.');
              }
              // Adopt the uploaded wave as a child tip, remap the recipe, retab there.
              // The open tip and its prior deck export stay as they are.
              // Name / label matches, Keep / Change, hand picks and drops (Paper 8b).
              const { columnMap, excludePrevious, variables: wanted } = request.plan;
              const deckId = marketDecks[0]?.id || '';
              const specIds = refreshSpecIds;
              if (!waveRefreshCanBuild({ deckId, specIds })) {
                throw new Error('Save a deck or tables before building a new wave version.');
              }
              let refreshed;
              try {
                refreshed = await runWaveDeckRefresh(
                  exportFileId,
                  {
                    deck_spec_id: deckId || undefined,
                    spec_ids: deckId ? undefined : specIds,
                    variables: wanted,
                    wave_dataset_id: waveDatasetId,
                    column_map: columnMap,
                    exclude_previous: excludePrevious,
                  },
                  {
                    onProgress: helpers.onProgress,
                    resumeJobId: waveResumeJobId.current || undefined,
                  }
                );
              } catch (err) {
                const jobId = (err as Error & { jobId?: string }).jobId;
                if (jobId) waveResumeJobId.current = jobId;
                throw err;
              }
              waveResumeJobId.current = String(refreshed.job_id || waveResumeJobId.current || '');
              const nextMovers = Array.isArray(refreshed.movers)
                ? (refreshed.movers as WaveMover[])
                : [];
              setWaveMovers(nextMovers);
              const childId = String(refreshed.dataset_id || '').trim();
              if (childId && childId !== exportFileId && projectId) {
                await flowJson(`/api/projects/${projectId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ active_dataset_id: childId }),
                });
                await queryClient.invalidateQueries({ queryKey: projectQueryKeys.root });
                setRefreshKey(value => value + 1);
              }
              const unmatched = (refreshed.unmatched || []).filter(Boolean) as string[];
              const summary = String(refreshed.movers_summary || '').trim();
              setNote(
                [
                  'Built a new deck version on the new wave. The original stays as it is.',
                  waveFileName ? `Matched against ${waveFileName}.` : '',
                  summary,
                  unmatched.length
                    ? `${unmatched.length} question${unmatched.length === 1 ? '' : 's'} still unmatched.`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')
              );
              setDecksTick(value => value + 1);
              const efficiency = efficiencyPercent(refreshed.weight?.efficiency);
              return {
                reviewMoved: true,
                movers: nextMovers,
                weightNote: efficiency ? `New weight efficiency ${efficiency}` : '',
              };
            }}
            onClose={() => {
              setWaveOpen(false);
              setWaveChoosing(false);
              setWaveDatasetId('');
              waveResumeJobId.current = '';
            }}
          />
        ) : null}
        <div className="report-block">
          <div className="report-head">
            <div>
              <h2>Deliverables</h2>
              <p className="flow-muted">
                Built from saved tables and outputs added to the report. Generate makes a new deck,
                banner book and topline. Download PPTX in Slides exports the pages as you edited
                them.
              </p>
            </div>
            <Button
              className="flow-btn"
              type="button"
              disabled={busy !== ''}
              onClick={() => run('generate', generate)}
            >
              Generate new deck
            </Button>
          </div>
          {error ? <p className="flow-error">{error}</p> : null}
          {note ? <p className="flow-muted">{note}</p> : null}
          <MarketDecksPanel
            decks={marketDecks}
            onDownload={async deck => {
              if (!deck.download_url) return;
              const stem = (deck.group_label || deck.name || 'audience-overview')
                .replace(/[^\w\s-]+/g, '')
                .trim()
                .replace(/\s+/g, '-');
              const { downloadJobFile } = await import('@/lib/dataset-job');
              await downloadJobFile(
                {
                  download_url: deck.download_url,
                  filename: `${stem || 'audience-overview'}.pptx`,
                },
                `${stem || 'audience-overview'}.pptx`
              );
            }}
            busy={busy === 'refresh-decks'}
            onRefresh={() =>
              new Promise<void>((resolve, reject) => {
                setBusy('refresh-decks');
                void refreshMarketDecks()
                  .then(() => resolve())
                  .catch(err => {
                    setError(String(err instanceof Error ? err.message : err));
                    reject(err);
                  })
                  .finally(() => setBusy(''));
              })
            }
          />
          <div className="report-cards">
            <Card>
              <div className="report-tags">
                <span>.PPTX</span>
              </div>
              <div>
                <h3>Client deck</h3>
                <p>
                  {templateName ? `${templateName} · ` : 'Default layout · '}
                  <Button
                    className="report-template-link"
                    type="button"
                    onClick={() => templateInput.current?.click()}
                  >
                    {templateName ? 'Change' : 'Use a template'}
                  </Button>
                </p>
                {templateSummary ? <p className="flow-muted">{templateSummary}</p> : null}
              </div>
              <Button type="button" disabled={busy !== ''} onClick={() => run('deck', clientDeck)}>
                Download
              </Button>
              <Button
                type="button"
                className="flow-btn"
                onClick={() => {
                  const fromFindings = findings
                    .filter(finding => finding.lowBase)
                    .map(finding => ({
                      title: finding.eyebrow || finding.headline || '',
                      note: 'shown with a low-base note',
                    }));
                  setOverviewSlides(
                    OVERVIEW_SLIDES.map(slide => {
                      const hit = fromFindings.find(item =>
                        item.title.toLowerCase().includes(slide.title.toLowerCase().slice(0, 10))
                      );
                      return hit ? { ...slide, lowBase: true, lowBaseNote: hit.note } : slide;
                    })
                  );
                  if (exportFileId) {
                    void flowJson<{ audiences?: { name?: string; label?: string }[] }>(
                      `/datasets/${exportFileId}/audiences`
                    )
                      .then(page =>
                        setAudienceNames(
                          (page.audiences || [])
                            .map(row => String(row.label || row.name || '').trim())
                            .filter(Boolean)
                        )
                      )
                      .catch(() => setAudienceNames([]));
                  }
                  setOverviewOpen(true);
                }}
              >
                Audience overview
              </Button>
              <Button
                type="button"
                className="flow-btn"
                onClick={() => {
                  setWaveNext([]);
                  setWaveFileName('');
                  setWaveDatasetId('');
                  setWaveMovers([]);
                  setWaveDifference(null);
                  setWaveChoosing(false);
                  if (exportFileId) {
                    void flowJson<{
                      columns?: {
                        name?: string;
                        label?: string | null;
                        producing_operation?: string | null;
                      }[];
                    }>(`/datasets/${exportFileId}/metadata`)
                      .then(meta =>
                        setWavePrevious(
                          (meta.columns || [])
                            .filter(column => {
                              const name = String(column.name || '').trim();
                              return Boolean(name) && !isInternalColumn(name, column);
                            })
                            .map(column => ({
                              name: String(column.name || '').trim(),
                              label: String(column.label || column.name || '').trim(),
                            }))
                        )
                      )
                      .catch(() => setWavePrevious([]));
                    void flowJson<{ audiences?: { name?: string; label?: string }[] }>(
                      `/datasets/${exportFileId}/audiences`
                    )
                      .then(page =>
                        setAudienceNames(
                          (page.audiences || [])
                            .map(row => String(row.label || row.name || '').trim())
                            .filter(Boolean)
                        )
                      )
                      .catch(() => undefined);
                  } else {
                    setWavePrevious([]);
                  }
                  setWaveOpen(true);
                }}
              >
                Refresh wave
              </Button>
            </Card>
            <Card>
              <div className="report-tags">
                <span>.XLSX</span>
                <span>{bannerCard.countLabel}</span>
              </div>
              <div>
                <h3>Banner book</h3>
                <p>
                  {busy === 'banner' && note
                    ? note
                    : error && !busy
                      ? error
                      : bannerReady
                        ? note || 'Ready · Download'
                        : 'Every saved table'}
                </p>
              </div>
              <Button
                type="button"
                disabled={busy !== '' || (!bannerReady && !bannerCard.downloadReady)}
                onClick={() =>
                  bannerReady && !busy
                    ? run('banner-ready', downloadReadyBannerBook)
                    : run('banner', bannerBook)
                }
              >
                {busy === 'banner'
                  ? 'Preparing…'
                  : busy === 'banner-ready'
                    ? 'Downloading…'
                    : 'Download'}
              </Button>
            </Card>
            <Card>
              <div className="report-tags">
                <span>.DOCX</span>
              </div>
              <div>
                <h3>Topline summary</h3>
                <p>Every live table</p>
              </div>
              <Button type="button" disabled={busy !== ''} onClick={() => run('topline', topline)}>
                Download
              </Button>
            </Card>
          </div>
          <Input
            ref={templateInput}
            className="sr-only"
            type="file"
            accept=".pptx"
            aria-label="Deck template"
            tabIndex={-1}
            onChange={event => {
              const file = event.target.files?.[0];
              if (!file) {
                setTemplate('');
                setTemplateName('');
                setTemplateSummary('');
                if (exportFileId) {
                  void flowJson(`/datasets/${exportFileId}/export/deck/template`, {
                    method: 'DELETE',
                  }).catch(() => undefined);
                }
                return;
              }
              setTemplateName(file.name);
              void fileToBase64(file).then(encoded => {
                setTemplate(encoded);
                if (!exportFileId) return;
                void flowJson(`/datasets/${exportFileId}/export/deck/template`, {
                  method: 'PUT',
                  body: JSON.stringify({ template_base64: encoded, template_name: file.name }),
                }).catch(err =>
                  setError(
                    err instanceof Error
                      ? err.message
                      : 'Could not keep this template on the project.'
                  )
                );
              });
              void file.arrayBuffer().then(async buffer => {
                try {
                  const { inspectPptxTemplate } = await import('@/lib/report-theme');
                  const inspected = await inspectPptxTemplate(buffer);
                  setTemplateSummary(inspected.summary);
                } catch {
                  setTemplateSummary('');
                }
              });
            }}
          />
        </div>
        <div className="report-findings">
          <div className="report-head">
            <h2>Key findings</h2>
          </div>
          {findingsPhase === 'loading' ? (
            <>
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
            </>
          ) : findingsPhase === 'error' ? (
            <p className="flow-error">{findingsError || 'Could not write the findings.'}</p>
          ) : findings.length === 0 && reportPins.length === 0 && !staleTables.length ? (
            <p className="report-empty">
              Add an output from Outputs, or save a table, to generate findings.
            </p>
          ) : (
            <>
              {(() => {
                // TEN-130 C7: story from the survey-pass Key findings page sits above the list.
                const overviewStory = keyFindingsStoryFromDocument(
                  bannerReportDocument.data?.has_document
                    ? bannerReportDocument.data.document
                    : null
                );
                const staleFindings = staleTables.map(table => findingFromStale(table));
                const { live, outdated } = partitionLiveAndStale(findings, staleFindings);
                const renderFinding = (
                  finding: ReportFinding,
                  stale: (typeof staleTables)[0] | undefined,
                  key: string
                ) => {
                  const inUse = versionLabel(datasets, datasetId || '', '');
                  const builtOn = stale
                    ? versionLabel(datasets, stale.datasetId, stale.filename)
                    : '';
                  const headline = stale?.label || finding.headline;
                  const support = stale ? outOfDateLine(builtOn, inUse) : finding.support;
                  return (
                    <article key={key} className="report-finding">
                      <div className="report-finding-copy">
                        {finding.eyebrow ? <p className="flow-muted">{finding.eyebrow}</p> : null}
                        <div className="report-finding-title">
                          <h3>{headline}</h3>
                          {stale ? (
                            <OutdatedOutputBadge
                              disabled={busy !== ''}
                              onUpdate={() => {
                                // TEN-150 C7: Update opens the wave swap so unmatched
                                // questions can be mapped, then every output re-runs.
                                setWaveNext([]);
                                setWaveFileName('');
                                setWaveDatasetId('');
                                setWaveMovers([]);
                                setWaveDifference(null);
                                setWaveChoosing(false);
                                if (exportFileId) {
                                  void flowJson<{
                                    columns?: {
                                      name?: string;
                                      label?: string | null;
                                      producing_operation?: string | null;
                                    }[];
                                  }>(`/datasets/${exportFileId}/metadata`)
                                    .then(meta =>
                                      setWavePrevious(
                                        (meta.columns || [])
                                          .filter(column => {
                                            const name = String(column.name || '').trim();
                                            return Boolean(name) && !isInternalColumn(name, column);
                                          })
                                          .map(column => ({
                                            name: String(column.name || '').trim(),
                                            label: String(column.label || column.name || '').trim(),
                                          }))
                                      )
                                    )
                                    .catch(() => setWavePrevious([]));
                                } else {
                                  setWavePrevious([]);
                                }
                                setWaveOpen(true);
                              }}
                              note={
                                rebuildOffers[stale.id]
                                  ? `Still showing the prior file · Update maps questions then re-runs on ${rebuildOffers[stale.id].filename}`
                                  : support || undefined
                              }
                            />
                          ) : null}
                        </div>
                        {finding.pending && !stale && !tablesSettled ? (
                          <p className="flow-muted" aria-busy="true">
                            Reading this table…
                          </p>
                        ) : null}
                        {support && !stale ? <p>{support}</p> : null}
                        {stale && staleErrors[stale.id] ? (
                          <p className="flow-error">{staleErrors[stale.id]}</p>
                        ) : null}
                        <div className="report-chips">
                          {finding.citation ? (
                            <span className="report-chip accent">{finding.citation}</span>
                          ) : null}
                          {finding.significant ? (
                            <span className="report-chip">Sig 95%</span>
                          ) : null}
                          {finding.lowBase ? (
                            <span className="report-chip warn">Low base</span>
                          ) : null}
                        </div>
                      </div>
                      {finding.bars.length ? (
                        <div className="report-bars">
                          {finding.bars.map((bar, barIndex) => (
                            <div key={`${key}-${barIndex}-${bar.label}`}>
                              <div className="report-bar-label">
                                <span>{bar.label}</span>
                                <span>{shownPercent(bar.percent, finding.decimals)}</span>
                              </div>
                              <div className="report-bar-track">
                                <div
                                  className="report-bar"
                                  style={{ width: `${Math.max(0, Math.min(100, bar.percent))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  );
                };
                return (
                  <>
                    {overviewStory ? (
                      <p
                        className="report-key-findings-story"
                        data-testid="report-key-findings-story"
                      >
                        {overviewStory}
                      </p>
                    ) : null}
                    {placePins(live, reportPins).map((entry, index) => {
                      if (entry.kind === 'pin') {
                        return <OutputPin key={`pin-${entry.item.id}-${index}`} pin={entry.item} />;
                      }
                      return renderFinding(
                        entry.item,
                        undefined,
                        `finding-${entry.item.id}-${index}`
                      );
                    })}
                    {outdated.length ? (
                      <details className="report-stale">
                        <summary>
                          Needs rebuild · {outdated.length}{' '}
                          {outdated.length === 1 ? 'table' : 'tables'}
                        </summary>
                        <div className="report-stale-list">
                          {outdated.map((finding, index) => {
                            const stale = staleTables.find(
                              table => table.id === finding.id || table.id === finding.tableId
                            );
                            return renderFinding(finding, stale, `stale-${finding.id}-${index}`);
                          })}
                        </div>
                      </details>
                    ) : null}
                  </>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
