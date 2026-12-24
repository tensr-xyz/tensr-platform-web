'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { DropdownMenuItem, Skeleton } from '@/components/ui/rest';
import { Textarea } from '@/components/ui/textarea';
import { datasetRowId, WeightPanel } from '@/components/flow/survey-screens';
import { moveDatasetToProject } from '@/components/flow/move-dataset';
import { StackWaves } from '@/components/flow/stack-waves';
import { JoinFiles } from '@/components/flow/join-files';
import { CopyFromProject } from '@/components/flow/copy-from-project';
import { mergeSourceChoices } from '@/lib/project-merge';
import { DatasetMenu } from '@/components/flow/dataset-actions';
import {
  SourcesWaveOfferBanner,
  SourcesWaveUpdateDialog,
  SourcesWaveUpdateMenuItem,
  maybeWaveOfferAfterUpload,
  openSourcesWaveUpdate,
  type SourcesWaveSession,
  type WaveUpdateOffer,
} from '@/components/flow/sources-wave-update';
import {
  ACCEPTED_UPLOAD_ACCEPT,
  ACCEPTED_UPLOAD_SHORT_LABEL,
  SETUP_FILE_ACCEPT,
  isAcceptedUploadExtension,
  isSetupFileName,
  setupFileNeedsDataMessage,
  uploadRejectionMessage,
} from '@/lib/accepted-upload-types';
import { importNoteFrom, type ImportNote } from '@/lib/import-note';
import {
  shouldSkipUploadPrepForNote,
  structureCanAttachAnswers,
  structureFileCanAttachAnswers,
} from '@/lib/attach-answers';
import {
  STRUCTURE_PAIR_ACCEPT,
  canUploadAlone,
  isCaseDataFileName,
  resolveUploadSelection,
} from '@/lib/pair-structure-upload';
import { ImportNoteCard } from '@/components/flow/import-note-card';
import { AttachAnswersDialog } from '@/components/flow/attach-answers-dialog';
import {
  exportDatasetFormat,
  exportDatasetSavAndSps,
  exportDatasetScripts,
  exportStemFromVersion,
} from '@/lib/dataset-data-export';
import { flowJson, type FlowProject } from '@/lib/flow-api';
import {
  applyUploadPrep,
  pendingUploadPrep,
  skipUploadPrep,
  uploadDatasetFile,
  UploadTooLargeError,
} from '@/lib/upload-dataset';
import { UploadPrepCard } from '@/components/flow/upload-prep-card';
import { UploadLimitCard, UploadProgressCard } from '@/components/flow/upload-progress-card';
import { TextEncodingPicker } from '@/components/flow/text-encoding-picker';
import { fileMark, fileMarkFromSources } from '@/lib/upload-file-mark';
import { detectTextEncoding, needsEncodingPicker, readFileHead } from '@/lib/text-encoding';
import type { PrepProposal } from '@/components/flow/upload-prep';

export { fileMark, fileMarkFromSources };
import { ResponseQualityPanel } from '@/components/flow/response-quality-panel';
import { TabSpecDialog } from '@/components/flow/tab-spec-dialog';
import type { TabSpecBuildResult } from '@/lib/tab-spec-panel';
import { ConnectSurveyDialog } from '@/components/flow/connect-survey-dialog';
import { RefreshSurveyDialog } from '@/components/flow/refresh-survey-dialog';
import { SavedConnectorLogins } from '@/components/flow/saved-connector-logins';
import { TeamFilesPanel } from '@/components/flow/team-files-panel';
import { AddInterviewsDialog } from '@/components/flow/add-interviews-dialog';
import {
  SourcesInterviewsConnectedCard,
  SourcesInterviewsConnectTile,
} from '@/components/flow/sources-interviews';
import { connectorLabel } from '@/lib/survey-connectors';
import { refreshLinkedDataset } from '@/lib/data-import';
import { markTeamFile } from '@/lib/data-sources';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { useAuthStore } from '@/stores/auth-store';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { showDatasetVersionUndoToast, useDatasetVersion } from '@/lib/dataset-version-undo';
import {
  sourceVersionTitle as sharedSourceVersionTitle,
  versionWhen as sharedVersionWhen,
} from '@/components/flow/version-title';
import { useProjectContextDocs } from '@/hooks/api/use-project-data';
import {
  invalidateDatasetTables,
  invalidateReportDocument,
  projectQueryKeys,
} from '@/lib/project-query-cache';
import { useQueryClient } from '@tanstack/react-query';
import { isWorkingVersion, mergeLineage } from '@/components/flow/merge-lineage';
import { efficiencyPercent } from '@/lib/flow-survey';

export type WeightVersionSummary = {
  efficiency?: number | null;
  effective_base?: number | null;
  min?: number | null;
  max?: number | null;
};

export type SourceFile = {
  dataset_id?: string;
  id?: string;
  original_filename?: string;
  n_rows?: number;
  n_cols?: number;
  project_id?: string;
  parent_dataset_id?: string | null;
  lineage_label?: string | null;
  producing_operation?: string | null;
  source_filenames?: string[] | null;
  origin_dataset_id?: string | null;
  offer_switch_back?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  /** Organisation vs personal owner — Team files only apply to organisation files. */
  owner_type?: string | null;
  /** Shared in Sources → Team files for the organisation (TEN-160 C7). */
  team_library?: boolean;
  /** Efficiency / ESS / min–max for a weight version (Sources row). */
  weight_summary?: WeightVersionSummary | null;
  survey_connector?: {
    platform?: string;
    label?: string;
    survey_name?: string;
    last_pulled_at?: string;
  } | null;
  /** A file brought in from a link or cloud drive; Refresh fetches it again. */
  linked_source?: { label?: string; provider?: string } | null;
};

/** True when the open workspace is a team organisation (not personal). */
export function organisationWorkspaceOpen(): boolean {
  if (typeof window === 'undefined') return false;
  const orgId = localStorage.getItem('activeOrganizationId');
  return Boolean(orgId && orgId !== PERSONAL_ACCOUNT_KEY);
}

/** Newest version first. The list is every version of one upload, not only the latest edit. */
export function orderedVersionGroup(files: SourceFile[]): SourceFile[] {
  return [...files].sort((left, right) =>
    String(right.updated_at || right.created_at || '').localeCompare(
      String(left.updated_at || left.created_at || '')
    )
  );
}

/**
 * Files on the project, plus a working version saved without a project id when its
 * parent or origin is already on the project. Matches the API `files_in_project` rule.
 */
/** What the Sources screen says once a setup file has been brought in. */
export function setupBuiltNote(result: TabSpecBuildResult): string {
  const built = result.n_built ?? 0;
  const labels = result.labels_applied ?? 0;
  const parts: string[] = [];
  if (built > 0) {
    parts.push(
      built === 1
        ? 'Built 1 table from your setup file. Open Tables to see it.'
        : `Built ${built} tables from your setup file. Open Tables to see them.`
    );
  }
  if (labels > 0) {
    parts.push(
      labels === 1
        ? 'Carried 1 label across.'
        : `Carried ${labels.toLocaleString('en-GB')} labels across.`
    );
  }
  const repeats = result.n_repeats ?? 0;
  if (repeats > 0) {
    parts.push(
      repeats === 1
        ? '1 table repeated another and was built once.'
        : `${repeats} tables repeated others and were built once.`
    );
  }
  return parts.join(' ') || 'Nothing was built from your setup file.';
}

export function filesInProject(rows: SourceFile[], projectId: string): SourceFile[] {
  const project = String(projectId || '');
  const chosen = rows.filter(row => String(row.project_id || '') === project && project);
  const ids = new Set(chosen.map(row => datasetRowId(row)).filter(Boolean));
  let pending = true;
  let guard = 0;
  while (pending && guard < 8) {
    guard += 1;
    pending = false;
    for (const row of rows) {
      if (!['', project].includes(String(row.project_id || ''))) continue;
      const rowId = datasetRowId(row);
      if (!rowId || ids.has(rowId)) continue;
      const parent = String(row.parent_dataset_id || '');
      const origin = String(row.origin_dataset_id || '');
      if (ids.has(parent) || ids.has(origin)) {
        chosen.push(row);
        ids.add(rowId);
        pending = true;
      }
    }
  }
  return chosen;
}

/**
 * Root uploads on Sources (TEN-253): one row per dataset id, and the same
 * filename + shape listed twice (e.g. after a refresh) collapses to the first.
 */
export function uniqueSourceUploads(rows: SourceFile[]): SourceFile[] {
  const byId = new Set<string>();
  const byShape = new Set<string>();
  const out: SourceFile[] = [];
  for (const row of rows) {
    const id = datasetRowId(row);
    if (id) {
      if (byId.has(id)) continue;
      byId.add(id);
    }
    const name = sourceFileName(row).trim().toLowerCase();
    const shape = `${name}|${row.n_rows ?? ''}|${row.n_cols ?? ''}`;
    if (name && byShape.has(shape)) continue;
    if (name) byShape.add(shape);
    out.push(row);
  }
  return out;
}

export type ContextDoc = {
  id: string;
  name: string;
  kind?: string;
  excerpt?: string;
};

const CONTEXT_KINDS = [
  { value: 'brief', label: 'Brief' },
  { value: 'questionnaire', label: 'Questionnaire' },
  { value: 'report', label: 'Report' },
];

const FILE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function looksLikeFileId(value: string): boolean {
  const text = value.trim();
  const stem = text.replace(/\.[^.]+$/, '');
  return FILE_UUID.test(text) || FILE_UUID.test(stem);
}

const FILE_NAME_KEY = 'tensr.openingFile';

export function rememberFileName(id: string, name: string): void {
  if (!id || !name || looksLikeFileId(name) || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${FILE_NAME_KEY}:${id}`, name);
  } catch {
    // The picker can still use the name once the file list arrives.
  }
}

export function rememberedFileName(id: string): string {
  if (!id || typeof window === 'undefined') return '';
  try {
    const name = window.sessionStorage.getItem(`${FILE_NAME_KEY}:${id}`) || '';
    return name && !looksLikeFileId(name) ? name : '';
  } catch {
    return '';
  }
}

export function sourceFileName(file: SourceFile): string {
  const names = [file.original_filename, ...(file.source_filenames || [])];
  for (const name of names) {
    const text = String(name || '').trim();
    if (text && !looksLikeFileId(text)) return text;
  }
  if (file.lineage_label && !looksLikeFileId(file.lineage_label)) return file.lineage_label;
  return 'Untitled file';
}

export const versionWhen = sharedVersionWhen;

export function sourceVersionTitle(file: SourceFile): string {
  return sharedSourceVersionTitle(file);
}

/** Newest tip per lineage group, then every older version in one shared fold. */
export function workingVersionSections(versions: SourceFile[]): {
  tips: SourceFile[];
  older: SourceFile[];
  tipIdFor: (file: SourceFile) => string;
} {
  const lineageGroups = new Map<string, SourceFile[]>();
  for (const file of versions) {
    const key = file.origin_dataset_id || file.parent_dataset_id || datasetRowId(file);
    const group = lineageGroups.get(key) || [];
    group.push(file);
    lineageGroups.set(key, group);
  }
  const tips: SourceFile[] = [];
  const older: SourceFile[] = [];
  const tipByOlderId = new Map<string, string>();
  for (const group of lineageGroups.values()) {
    const ordered = orderedVersionGroup(group);
    const newest = ordered[0];
    if (!newest) continue;
    const tipId = datasetRowId(newest);
    tips.push(newest);
    for (const file of ordered.slice(1)) {
      older.push(file);
      tipByOlderId.set(datasetRowId(file), tipId);
    }
  }
  return {
    tips: orderedVersionGroup(tips),
    older: orderedVersionGroup(older),
    tipIdFor: file => tipByOlderId.get(datasetRowId(file)) || datasetRowId(file),
  };
}

/** A stacked parent listed by name: open it when the file is in the library, else say why not. */
export function resolveStackedSource(
  name: string,
  datasets: SourceFile[]
): { file: SourceFile | null; note: string } {
  const needle = name.trim().toLowerCase();
  if (!needle) return { file: null, note: 'Used in a stacked file' };
  const match =
    datasets.find(row => {
      if (row.parent_dataset_id) return false;
      return sourceFileName(row).trim().toLowerCase() === needle;
    }) || null;
  if (match) return { file: match, note: 'Used in a stacked file' };
  return { file: null, note: 'Used in a stacked file · not on this project' };
}

/** Platforms with a live pull, in the order the chips show them (Paper 10c). */
export const SURVEY_PLATFORM_CHIPS = ['qualtrics', 'surveymonkey', 'forsta', 'alchemer'] as const;

/** Refresh builds on the newest version of an upload, so coding made since stays in the new one. */
export function refreshTarget(files: SourceFile[], root: SourceFile): SourceFile {
  const rootId = datasetRowId(root);
  const lineage = files.filter(
    row => datasetRowId(row) === rootId || String(row.origin_dataset_id || '') === rootId
  );
  return orderedVersionGroup(lineage.length ? lineage : [root])[0] || root;
}

export function sourceFileNote(file: SourceFile): string {
  if (file.parent_dataset_id) return file.lineage_label || 'New version';
  const connector = file.survey_connector;
  if (connector?.label) return connector.label;
  if (file.linked_source?.label) return file.linked_source.label;
  if (
    file.lineage_label &&
    (file.producing_operation === 'upload' || file.producing_operation === 'entered_table')
  ) {
    return file.lineage_label;
  }
  const producing = String(file.producing_operation || '');
  const fromOperation = producing.endsWith('_pull') ? producing.slice(0, -5) : '';
  const knownPull = SURVEY_PLATFORM_CHIPS.includes(
    fromOperation as (typeof SURVEY_PLATFORM_CHIPS)[number]
  )
    ? fromOperation
    : fromOperation === 'unicom'
      ? fromOperation
      : '';
  const platform = connector?.platform || knownPull;
  if (platform) {
    const name = connectorLabel(platform);
    return (
      file.lineage_label || (connector?.survey_name ? `${name} · ${connector.survey_name}` : name)
    );
  }
  return 'Raw upload';
}

export function sourceRowCount(file: SourceFile): string {
  return file.n_rows ? `${file.n_rows.toLocaleString('en-GB')} rows` : 'No rows';
}

/** Efficiency · effective base · min–max for a weight version on Sources. */
export function weightVersionSummaryNote(file: SourceFile): string {
  const summary = file.weight_summary;
  if (!summary || typeof summary !== 'object') return '';
  const parts: string[] = [];
  const efficiency = efficiencyPercent(summary.efficiency);
  if (efficiency) parts.push(`efficiency ${efficiency}`);
  const ess = Number(summary.effective_base);
  if (Number.isFinite(ess)) {
    parts.push(`effective base ${Math.round(ess).toLocaleString('en-GB')}`);
  }
  const minimum = Number(summary.min);
  const maximum = Number(summary.max);
  if (Number.isFinite(minimum) && Number.isFinite(maximum)) {
    parts.push(`${minimum.toFixed(2)}–${maximum.toFixed(2)}`);
  }
  return parts.join(' · ');
}

/** Kind badge for a Sources row. A raked copy keeps the parent's .sav mark, not FILE. */
export function sourceFileMark(file: SourceFile, datasets: SourceFile[] = []): string {
  const own = fileMarkFromSources(String(file.original_filename || ''), [
    ...(file.source_filenames || []),
    file.original_filename,
  ]);
  if (own !== 'FILE') return own;
  const parent = datasets.find(row => datasetRowId(row) === file.parent_dataset_id);
  if (parent) {
    const fromParent = fileMarkFromSources(sourceFileName(parent), [
      ...(parent.source_filenames || []),
      parent.original_filename,
    ]);
    if (fromParent !== 'FILE') return fromParent;
  }
  return fileMark(sourceFileName(file));
}

export function contextMark(kind?: string): string {
  const value = (kind || '').toLowerCase();
  if (value === 'questionnaire' || value === 'pdf') return 'PDF';
  if (value === 'report' || value === 'ppt') return 'PPT';
  return 'DOC';
}

export function SourcesScreen({
  project,
  datasets,
  onChanged,
  projectNames = {},
}: {
  project?: FlowProject;
  datasets: SourceFile[];
  onChanged: () => void;
  projectNames?: Record<string, string>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const projectId = project?.id || '';
  const files = filesInProject(datasets, projectId).filter(row => datasetRowId(row));
  const fileInput = useRef<HTMLInputElement>(null);
  const docsQuery = useProjectContextDocs(projectId || null);
  const docs =
    docsQuery.isPending && !docsQuery.data ? null : ((docsQuery.data || []) as ContextDoc[]);
  const [addOpen, setAddOpen] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [docName, setDocName] = useState('');
  const [docKind, setDocKind] = useState('brief');
  const [docText, setDocText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{
    name: string;
    size: number;
    pct: number;
    resumedFraction?: number;
    stalled?: boolean;
    onRetry?: () => void;
  } | null>(null);
  const [overLimit, setOverLimit] = useState<{ name: string; message: string } | null>(null);
  const [olderOpen, setOlderOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectMode, setConnectMode] = useState<'platform' | 'request'>('platform');
  const [connectPlatform, setConnectPlatform] = useState('qualtrics');
  const [interviewsOpen, setInterviewsOpen] = useState(false);
  const [interviewCount, setInterviewCount] = useState(0);
  const [savedLoginsKey, setSavedLoginsKey] = useState(0);
  const [teamFilesKey, setTeamFilesKey] = useState(0);
  const [refreshing, setRefreshing] = useState<{
    id: string;
    platform: string;
    label: string;
  } | null>(null);
  const [refreshingLink, setRefreshingLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<{
    fileName: string;
    note: ImportNote;
    datasetId: string;
  } | null>(null);
  const [attachAnswersOpen, setAttachAnswersOpen] = useState(false);
  const [setupFile, setSetupFile] = useState<File | null>(null);
  const [setupNote, setSetupNote] = useState('');
  const [encodingPick, setEncodingPick] = useState<{
    file: File;
    detected: string;
    encoding: string;
  } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [proposal, setProposal] = useState<{ id: string; prep: PrepProposal } | null>(null);
  const [waveOffer, setWaveOffer] = useState<WaveUpdateOffer | null>(null);
  const [waveSession, setWaveSession] = useState<SourcesWaveSession | null>(null);
  const activeId = project?.active_dataset_id || '';
  const skippedPrep = useRef<Set<string>>(new Set());
  const activeBeforeStack = useRef(activeId);
  const activeFile = files.find(row => datasetRowId(row) === activeId);

  const startWaveUpdate = (file: SourceFile, next?: { id: string; name: string }) => {
    const id = datasetRowId(file);
    if (!id || !projectId) return;
    setError(null);
    void openSourcesWaveUpdate({
      projectId,
      parentId: id,
      parentName: sourceFileName(file),
      nextId: next?.id,
      nextName: next?.name,
    })
      .then(session => {
        setWaveOffer(null);
        setWaveSession(session);
      })
      .catch(err =>
        setError(err instanceof Error ? err.message : 'Could not open Update with a new wave.')
      );
  };

  useEffect(() => {
    if (!activeId || proposal || skippedPrep.current.has(activeId)) return;
    const bearer = getStytchBearerForTensrApi();
    if (!bearer) return;
    let cancelled = false;
    void pendingUploadPrep(activeId, bearer).then(prep => {
      if (!cancelled && prep) setProposal({ id: activeId, prep: prep as PrepProposal });
    });
    return () => {
      cancelled = true;
    };
  }, [activeId, proposal]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    void flowJson<{ interviews?: unknown[] }>(`/api/projects/${projectId}/interviews`)
      .then(page => {
        if (!cancelled) setInterviewCount((page.interviews || []).length);
      })
      .catch(() => {
        if (!cancelled) setInterviewCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, interviewsOpen]);

  const openFile = (id: string, name = '', stay = false) => {
    setError(null);
    rememberFileName(id, name);
    void flowJson(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ active_dataset_id: id }),
    })
      .then(() => {
        onChanged();
        if (!stay) router.push(`/flow/p/${projectId}/responses`);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The file did not open.'));
  };

  const useThisVersion = (file: SourceFile, tipId?: string) => {
    const id = datasetRowId(file);
    if (!id || !projectId) return;
    setError(null);
    rememberFileName(id, sourceFileName(file));
    void useDatasetVersion({
      projectId,
      versionId: id,
      tipDatasetId: tipId || activeId || id,
    })
      .then(() => onChanged())
      .catch(err =>
        setError(err instanceof Error ? err.message : 'That version was not restored.')
      );
  };

  const entitlements = useAuthStore(state => state.entitlements);

  async function fileToBase64(file: File): Promise<string> {
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error || new Error('Could not read that file.'));
      reader.readAsArrayBuffer(file);
    });
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  const runUpload = (file: File, encoding?: string) => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to upload a file.');
      return;
    }
    setEncodingPick(null);
    setUploading(true);
    setError(null);
    setOverLimit(null);
    setImportNote(null);
    setWaveOffer(null);
    setProgress({ name: file.name, size: file.size, pct: 5 });
    const priorId = activeId;
    const priorName = activeFile ? sourceFileName(activeFile) : '';
    void uploadDatasetFile(
      file,
      token,
      'workspace',
      (pct, info) =>
        setProgress(prev => ({
          name: file.name,
          size: file.size,
          pct: info?.stalled ? (prev?.pct ?? pct) : Math.max(prev?.pct ?? 0, pct),
          resumedFraction: info?.resumedFraction ?? prev?.resumedFraction,
          stalled: info?.stalled,
          onRetry: info?.onRetry,
        })),
      undefined,
      encoding,
      entitlements
    )
      .then(async result => {
        const note = importNoteFrom(result.import_note);
        if (note) {
          setImportNote({ fileName: file.name, note, datasetId: result.dataset_id });
          if (structureCanAttachAnswers(note)) setAttachAnswersOpen(true);
        }
        const prep = result.prep;
        // Structure-only uploads are questions, not respondents — skip the tidy card.
        if (prep && typeof prep === 'object' && !shouldSkipUploadPrepForNote(note)) {
          setProposal({ id: result.dataset_id, prep: prep as PrepProposal });
        }
        await moveDatasetToProject(projectId, result.dataset_id);
        // Org uploads also join Team files so another project can reuse them (TEN-160 C7).
        const orgId =
          typeof window !== 'undefined' ? localStorage.getItem('activeOrganizationId') : null;
        if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) {
          await markTeamFile(token, result.dataset_id).catch(() => undefined);
        }
        // A Q/Displayr table book is Report tables on the open respondent file, not a 1-row dataset.
        const qTables =
          note?.kind === 'structure' &&
          String(note.format || '').toLowerCase() === 'displayr_q_excel' &&
          Boolean(priorId);
        if (qTables && priorId) {
          const contentBase64 = await fileToBase64(file);
          await flowJson(`/datasets/${priorId}/import/displayr-tables`, {
            method: 'POST',
            body: JSON.stringify({ filename: file.name, content_base64: contentBase64 }),
          });
          await flowJson(`/api/projects/${projectId}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: priorId }),
          });
        } else {
          await flowJson(`/api/projects/${projectId}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: result.dataset_id }),
          });
        }
        // TEN-150 C1: when the upload looks like the same study, offer Update as new wave.
        if (priorId && priorId !== result.dataset_id) {
          const offer = await maybeWaveOfferAfterUpload({
            previousId: priorId,
            previousName: priorName || 'the open file',
            nextId: result.dataset_id,
            nextName: file.name,
          }).catch(() => null);
          if (offer) setWaveOffer(offer);
        }
      })
      .then(() => onChanged())
      .catch(err => {
        if (err instanceof UploadTooLargeError) {
          setOverLimit({ name: file.name, message: err.message });
          return;
        }
        setError(err instanceof Error ? err.message : 'The file did not upload.');
      })
      .finally(() => {
        setUploading(false);
        setProgress(null);
      });
  };

  const upload = (file: File) => {
    // A WinCross job, Quantum axis or SPSS syntax holds tables, not responses: read it against the open file.
    if (isSetupFileName(file.name)) {
      if (!activeId) {
        setError(setupFileNeedsDataMessage(file.name));
        return;
      }
      setError(null);
      setSetupNote('');
      setSetupFile(file);
      return;
    }
    if (!isAcceptedUploadExtension(file.name)) {
      setError(
        isCaseDataFileName(file.name)
          ? 'Pick the matching .sss or .mdd with this answers file in one go, or zip them first.'
          : uploadRejectionMessage(file.name)
      );
      return;
    }
    void (async () => {
      const head = await readFileHead(file);
      if (needsEncodingPicker(file.name, head)) {
        const detected = detectTextEncoding(head);
        setEncodingPick({
          file,
          detected,
          encoding: detected === 'utf-8-sig' ? 'utf-8' : detected,
        });
        setError(null);
        return;
      }
      runUpload(file);
    })();
  };

  /** Multi-file picks pair .sss/.mdd with answers by stem into a zip (TEN-158 C1). */
  const pickUploadFiles = (list: FileList | File[] | null) => {
    void (async () => {
      const resolved = await resolveUploadSelection(list);
      if (resolved.kind === 'empty') return;
      if (resolved.kind === 'paired' || resolved.kind === 'single') {
        upload(resolved.file);
        return;
      }
      const uploadable = resolved.files.filter(
        file => canUploadAlone(file) || file.name.toLowerCase().endsWith('.zip')
      );
      if (!uploadable.length) {
        setError(
          'Pick a structure file (.sss or .mdd) together with its answers (.asc / .dat / .ddf), or one data file.'
        );
        return;
      }
      if (uploadable.length < resolved.files.length) {
        setError(
          'Some files need a matching structure or answers file. Uploading the ones that can go in alone.'
        );
      }
      upload(uploadable[0]);
    })();
  };

  const refreshLink = async (target: SourceFile) => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to refresh this file.');
      return;
    }
    setRefreshingLink(true);
    setError(null);
    try {
      const result = await refreshLinkedDataset(token, datasetRowId(target));
      await moveDatasetToProject(projectId, result.dataset_id);
      await flowJson(`/api/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active_dataset_id: result.dataset_id }),
      });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The refresh did not finish.');
    } finally {
      setRefreshingLink(false);
    }
  };

  const saveDoc = () => {
    const text = docText.trim();
    if (!text) {
      setError('Write the document before saving.');
      return;
    }
    setError(null);
    void flowJson(`/api/projects/${projectId}/context-docs`, {
      method: 'POST',
      body: JSON.stringify({
        name: docName.trim() || 'Document',
        text,
        kind: docKind,
      }),
    })
      .then(() => flowJson<{ docs?: ContextDoc[] }>(`/api/projects/${projectId}/context-docs`))
      .then(page => {
        queryClient.setQueryData(projectQueryKeys.contextDocs(projectId), page.docs || []);
        setDocName('');
        setDocText('');
        setAddOpen(false);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The document did not save.'));
  };

  if (docs === null) {
    return (
      <section className="sources-page">
        <div className="sources-wrap">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </section>
    );
  }

  const uploads = uniqueSourceUploads(files.filter(file => !isWorkingVersion(file)));
  const versions = files.filter(file => isWorkingVersion(file));
  const uploadNames = new Set(uploads.map(sourceFileName));
  const fusedNames = versions
    .flatMap(file => file.source_filenames || [])
    .map(name => name.trim())
    .filter(name => name && !uploadNames.has(name))
    .filter((name, index, all) => all.indexOf(name) === index);
  const { tips: versionTips, older: olderVersions, tipIdFor } = workingVersionSections(versions);
  const versionNote = (file: SourceFile) => {
    const label = sourceFileNote(file);
    // Strip a trailing " · 5 Nov 15:42:01" so the note does not repeat the title stamp.
    const plain =
      label.replace(/\s·\s+\d{1,2}\s+\w{3}\s+\d{2}:\d{2}(?::\d{2})?\s*$/, '').trim() || label;
    const made = plain.charAt(0).toUpperCase() + plain.slice(1);
    const sources = (file.source_filenames || []).map(name => name.trim()).filter(Boolean);
    const base = sources.length
      ? `${made} from ${sources.join(', ')}`
      : (() => {
          const parent = datasets.find(row => datasetRowId(row) === file.parent_dataset_id);
          return parent ? `${made} from ${sourceFileName(parent)}` : made;
        })();
    const weightNote = weightVersionSummaryNote(file);
    return weightNote ? `${base} · ${weightNote}` : base;
  };
  const exportFile = (file: SourceFile, action: () => Promise<void>) => {
    setError('');
    void action().catch(err =>
      setError(err instanceof Error ? err.message : 'The download did not start.')
    );
  };

  const fileRow = (file: SourceFile, note: string, action: ReactNode) => {
    const id = datasetRowId(file);
    const inUse = id === project?.active_dataset_id;
    const stem = exportStemFromVersion(file);
    return (
      <div key={id} className="sources-dataset" data-active={inUse}>
        <span className="sources-kind">{sourceFileMark(file, datasets)}</span>
        <span>
          <span className="sources-file-name">{sourceVersionTitle(file)}</span>
          <span className="flow-muted">{note}</span>
        </span>
        <span className="flow-muted sources-rows">{sourceRowCount(file)}</span>
        {inUse ? <span className="sources-in-use">In use</span> : null}
        {action}
        <DatasetMenu datasetId={id} name={sourceFileName(file)} inUse={inUse} onChanged={onChanged}>
          <SourcesWaveUpdateMenuItem onSelect={() => startWaveUpdate(file)} />
          {file.parent_dataset_id && projectId ? (
            <DropdownMenuItem
              onSelect={() => {
                const previous = String(file.parent_dataset_id || '');
                if (!previous) return;
                void useDatasetVersion({
                  projectId,
                  tipDatasetId: id,
                  versionId: previous,
                })
                  .then(() => onChanged())
                  .catch(() => setError('Could not undo. The previous version was not restored.'));
              }}
            >
              Undo
            </DropdownMenuItem>
          ) : null}
          {structureFileCanAttachAnswers(file.original_filename) ? (
            <DropdownMenuItem
              onSelect={() => {
                setImportNote({
                  fileName: sourceFileName(file),
                  note: {
                    kind: 'structure',
                    format: 'triple_s',
                    headline: 'Attach the answers file for this Triple-S structure.',
                    cameAcross: [],
                    notIncluded: [],
                  },
                  datasetId: id,
                });
                setAttachAnswersOpen(true);
              }}
            >
              Attach the answers
            </DropdownMenuItem>
          ) : null}
          {file.team_library ? (
            <DropdownMenuItem disabled>In Team files</DropdownMenuItem>
          ) : organisationWorkspaceOpen() ? (
            <DropdownMenuItem
              onSelect={() => {
                const token = getStytchBearerForTensrApi();
                if (!token) {
                  setError('Sign in again.');
                  return;
                }
                setError(null);
                void markTeamFile(token, id)
                  .then(() => {
                    setTeamFilesKey(key => key + 1);
                    onChanged();
                  })
                  .catch(err =>
                    setError(err instanceof Error ? err.message : 'Could not mark as a Team file.')
                  );
              }}
            >
              Mark as a Team file
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled>
              Mark as a Team file (organisation workspace only)
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => exportFile(file, () => exportDatasetSavAndSps(id, stem))}
          >
            Export as SPSS (.sav + .sps)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              exportFile(file, () => exportDatasetFormat(id, stem, 'csv', { headers: 'labels' }))
            }
          >
            Export as CSV (labels)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              exportFile(file, () => exportDatasetFormat(id, stem, 'csv', { headers: 'names' }))
            }
          >
            Export as CSV (names)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => exportFile(file, () => exportDatasetFormat(id, stem, 'xlsx'))}
          >
            Export as Excel (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              exportFile(file, () => exportDatasetFormat(id, stem, 'xlsx', { values: 'labels' }))
            }
          >
            Export as Excel (labels, to read)
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => exportFile(file, () => exportDatasetFormat(id, stem, 'dta'))}
          >
            Export as Stata (.dta)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => exportFile(file, () => exportDatasetScripts(id, stem))}>
            Export steps as R, Python and SPSS scripts
          </DropdownMenuItem>
        </DatasetMenu>
      </div>
    );
  };

  if (qualityOpen && activeId) {
    return (
      <section className="sources-page">
        <div className="sources-wrap sources-wrap-wide">
          <ResponseQualityPanel
            datasetId={activeId}
            projectName={project?.name || ''}
            fileLabel={activeFile ? sourceFileName(activeFile) : rememberedFileName(activeId)}
            completes={activeFile?.n_rows}
            onClose={() => setQualityOpen(false)}
            onUploadNewer={() => fileInput.current?.click()}
            onApplied={nextId => {
              setQualityOpen(false);
              if (!projectId || !nextId) {
                onChanged();
                return;
              }
              void flowJson(`/api/projects/${projectId}`, {
                method: 'PATCH',
                body: JSON.stringify({ active_dataset_id: nextId }),
              }).then(() => {
                showDatasetVersionUndoToast({
                  projectId,
                  previousDatasetId: activeId,
                  currentDatasetId: nextId,
                  title: 'Quality-cleaned as a new version',
                  onRestored: () => onChanged(),
                });
                onChanged();
              });
            }}
          />
          <Input
            ref={fileInput}
            className="sources-file-input"
            type="file"
            multiple
            accept={`${ACCEPTED_UPLOAD_ACCEPT},${SETUP_FILE_ACCEPT},${STRUCTURE_PAIR_ACCEPT}`}
            aria-label="Upload file"
            onChange={event => {
              // Snapshot before clearing — FileList is live and empties with value='' (TEN-158 C1).
              const list = event.target.files ? Array.from(event.target.files) : [];
              event.target.value = '';
              pickUploadFiles(list);
            }}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="sources-page">
      <div className="sources-wrap">
        <div className="sources-head">
          <div>
            <h1 className="sources-title">Sources</h1>
            <p className="flow-muted sources-lede">
              Everything this project works from: your files, the versions Tensr made from them, and
              the documents the agent reads.
            </p>
          </div>
          <span className="sources-actions">
            <Button
              className="flow-btn"
              type="button"
              disabled={uploading}
              onClick={() => {
                setConnectMode('platform');
                setConnectOpen(true);
              }}
            >
              Add data from elsewhere
            </Button>
            <Button
              className="sources-ink"
              type="button"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? 'Uploading…' : '+ Upload file'}
            </Button>
          </span>
        </div>
        {encodingPick ? (
          <TextEncodingPicker
            fileName={encodingPick.file.name}
            detected={encodingPick.detected}
            value={encodingPick.encoding}
            busy={uploading}
            onChange={encoding =>
              setEncodingPick(current => (current ? { ...current, encoding } : current))
            }
            onCancel={() => setEncodingPick(null)}
            onConfirm={() => runUpload(encodingPick.file, encodingPick.encoding)}
          />
        ) : null}

        {waveOffer ? (
          <SourcesWaveOfferBanner
            offer={waveOffer}
            onKeepSeparate={() => setWaveOffer(null)}
            onUpdateAsWave={() => {
              const parent = files.find(row => datasetRowId(row) === waveOffer.previousId);
              if (!parent) {
                setWaveOffer(null);
                return;
              }
              startWaveUpdate(parent, { id: waveOffer.nextId, name: waveOffer.nextName });
            }}
          />
        ) : null}

        {waveSession && projectId ? (
          <SourcesWaveUpdateDialog
            projectId={projectId}
            session={waveSession}
            onClose={() => setWaveSession(null)}
            onBuilt={info => {
              // Keep the dialog open so step 3 "Review what moved" can show.
              // Drop cached report/page tables on the old and new tip (TEN-150 C1/C7).
              setWaveOffer(null);
              const tips = [info.parentId, info.childId].filter(Boolean);
              for (const tipId of tips) {
                void invalidateDatasetTables(queryClient, tipId, { projectId });
                void invalidateReportDocument(queryClient, tipId);
              }
              void queryClient.invalidateQueries({ queryKey: projectQueryKeys.root });
              onChanged();
            }}
          />
        ) : null}

        {proposal ? (
          <UploadPrepCard
            proposal={proposal.prep}
            applying={preparing}
            fileName={(() => {
              const match = files.find(row => datasetRowId(row) === proposal.id);
              return match ? sourceFileName(match) : rememberedFileName(proposal.id);
            })()}
            onApply={kept => {
              const bearer = getStytchBearerForTensrApi();
              if (!bearer) {
                setError('Sign in again to prepare the file.');
                return;
              }
              setError(null);
              setPreparing(true);
              void applyUploadPrep(proposal.id, bearer, kept)
                .then(saved =>
                  moveDatasetToProject(projectId, saved.dataset_id).then(() => saved.dataset_id)
                )
                .then(async datasetId => {
                  await flowJson(`/api/projects/${projectId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ active_dataset_id: datasetId }),
                  });
                  setProposal(null);
                  onChanged();
                })
                .catch(err =>
                  setError(err instanceof Error ? err.message : 'The file was not prepared.')
                )
                .finally(() => setPreparing(false));
            }}
            onSkip={() => {
              if (preparing) return;
              skippedPrep.current.add(proposal.id);
              const bearer = getStytchBearerForTensrApi();
              if (bearer) void skipUploadPrep(proposal.id, bearer);
              setProposal(null);
            }}
          />
        ) : null}

        {progress ? (
          <UploadProgressCard
            fileName={progress.name}
            mark={fileMark(progress.name)}
            size={progress.size}
            pct={progress.pct}
            resumedFraction={progress.resumedFraction}
            stalled={progress.stalled}
            onRetry={progress.onRetry}
          />
        ) : null}
        {overLimit ? (
          <UploadLimitCard
            fileName={overLimit.name}
            mark={fileMark(overLimit.name)}
            message={overLimit.message}
            onDismiss={() => setOverLimit(null)}
          />
        ) : null}

        <div className="sources-block">
          <div className="sources-block-head">
            <h2>Your data</h2>
            <p className="flow-muted">
              Files you uploaded. Open one to analyse it; the agent and Tables use the file in use.
            </p>
          </div>
          <SourcesInterviewsConnectedCard
            projectId={projectId}
            count={interviewCount}
            onOpen={() => setInterviewsOpen(true)}
          />
          {uploads.length || fusedNames.length ? (
            <div className="sources-datasets">
              {uploads.map(file =>
                fileRow(
                  file,
                  file.survey_connector || file.linked_source || file.lineage_label
                    ? sourceFileNote(file)
                    : 'Uploaded',
                  <>
                    {file.linked_source ? (
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={uploading || refreshingLink}
                        onClick={() => void refreshLink(refreshTarget(files, file))}
                      >
                        {refreshingLink ? 'Refreshing…' : 'Refresh'}
                      </Button>
                    ) : null}
                    {file.survey_connector?.platform ? (
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={uploading}
                        onClick={() => {
                          const target = refreshTarget(files, file);
                          setRefreshing({
                            id: datasetRowId(target),
                            platform: String(file.survey_connector?.platform || ''),
                            label: file.survey_connector?.survey_name || sourceFileName(file),
                          });
                        }}
                      >
                        Refresh
                      </Button>
                    ) : null}
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() =>
                        openFile(
                          datasetRowId(file),
                          sourceFileName(file),
                          Boolean(file.offer_switch_back)
                        )
                      }
                    >
                      {file.offer_switch_back ? 'Switch back' : 'Open'}
                    </Button>
                  </>
                )
              )}
              {fusedNames.map(name => {
                const resolved = resolveStackedSource(name, datasets);
                const match = resolved.file;
                const matchId = match ? datasetRowId(match) : '';
                return (
                  <div key={name} className="sources-dataset">
                    <span className="sources-kind">{fileMark(name)}</span>
                    <span>
                      <span className="sources-file-name">{name}</span>
                      <span className="flow-muted">{resolved.note}</span>
                    </span>
                    {matchId ? (
                      <Button
                        className="flow-btn"
                        type="button"
                        onClick={() => openFile(matchId, name, Boolean(match?.offer_switch_back))}
                      >
                        Open
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <Button
              className="sources-drop"
              type="button"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              <strong>{uploading ? 'Uploading…' : 'Upload your first file'}</strong>
              <span className="flow-muted">{ACCEPTED_UPLOAD_SHORT_LABEL}</span>
            </Button>
          )}
          <Input
            ref={fileInput}
            className="sources-file-input"
            type="file"
            multiple
            accept={`${ACCEPTED_UPLOAD_ACCEPT},${SETUP_FILE_ACCEPT},${STRUCTURE_PAIR_ACCEPT}`}
            aria-label="Upload file"
            onChange={event => {
              // Snapshot before clearing — FileList is live and empties with value='' (TEN-158 C1).
              const list = event.target.files ? Array.from(event.target.files) : [];
              event.target.value = '';
              pickUploadFiles(list);
            }}
          />
        </div>

        {setupNote ? (
          <p className="flow-muted" role="status">
            {setupNote}
          </p>
        ) : null}

        {importNote ? (
          <ImportNoteCard
            fileName={importNote.fileName}
            note={importNote.note}
            onDismiss={() => setImportNote(null)}
            onAttachAnswers={
              structureCanAttachAnswers(importNote.note)
                ? () => setAttachAnswersOpen(true)
                : undefined
            }
          />
        ) : null}

        <div className="sources-block">
          <div className="sources-block-head">
            <h2>Working versions</h2>
            <p className="flow-muted">
              Stacked, weighted or coded copies Tensr made. Export any as .sav with an .sps weight
              file. Your uploads stay unchanged.
            </p>
            {files.length >= 1 ? (
              <span className="sources-actions">
                {activeId ? (
                  <>
                    <Button className="flow-btn" type="button" onClick={() => setQualityOpen(true)}>
                      Response quality
                    </Button>
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => {
                        activeBeforeStack.current = activeId;
                        setWeightOpen(true);
                      }}
                    >
                      Weight this file
                    </Button>
                    {mergeSourceChoices(projectNames, projectId).length ? (
                      <Button className="flow-btn" type="button" onClick={() => setCopyOpen(true)}>
                        Bring in from another project
                      </Button>
                    ) : null}
                  </>
                ) : null}
                {files.length >= 2 ? (
                  <>
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => {
                        activeBeforeStack.current = activeId;
                        setJoinOpen(true);
                      }}
                    >
                      Join files
                    </Button>
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => {
                        activeBeforeStack.current = activeId;
                        setStackOpen(true);
                      }}
                    >
                      Stack files
                    </Button>
                  </>
                ) : null}
              </span>
            ) : null}
          </div>
          {versionTips.length ? (
            <div className="sources-datasets">
              {versionTips.map(newest => {
                const lineage = mergeLineage(
                  newest,
                  files.filter(file => !isWorkingVersion(file))
                );
                const row = fileRow(
                  newest,
                  lineage ? lineage.how : versionNote(newest),
                  <span className="sources-actions">
                    {lineage || /stack|merge|join|fuse/i.test(sourceFileNote(newest)) ? (
                      <Button className="flow-btn" type="button" onClick={() => setStackOpen(true)}>
                        Review mapping
                      </Button>
                    ) : null}
                    {datasetRowId(newest) === activeId ? null : (
                      <Button
                        className="flow-btn"
                        type="button"
                        onClick={() => useThisVersion(newest, datasetRowId(newest))}
                      >
                        Use this version
                      </Button>
                    )}
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => openFile(datasetRowId(newest), sourceFileName(newest))}
                    >
                      Open
                    </Button>
                  </span>
                );
                if (!lineage) return row;
                return (
                  <div key={datasetRowId(newest)} className="sources-lineage-group">
                    {row}
                    <ul
                      className="sources-lineage"
                      aria-label={`Made from ${lineage.parts.length} files`}
                    >
                      {lineage.parts.map(part => (
                        <li key={part.name}>
                          <span>{part.name}</span>
                          <span className="flow-muted">
                            {part.rows === null ? '' : `${part.rows.toLocaleString('en-US')} rows`}
                          </span>
                        </li>
                      ))}
                      {lineage.sumText ? (
                        <li className="sources-lineage-sum">
                          <span className="flow-muted">{lineage.sumText}</span>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                );
              })}
              {olderVersions.length ? (
                <>
                  <Button
                    className="flow-btn"
                    type="button"
                    aria-expanded={olderOpen}
                    onClick={() => setOlderOpen(open => !open)}
                  >
                    Older versions
                  </Button>
                  {olderOpen
                    ? olderVersions.map(file =>
                        fileRow(
                          file,
                          versionNote(file),
                          <span className="sources-actions">
                            {datasetRowId(file) === activeId ? null : (
                              <Button
                                className="flow-btn"
                                type="button"
                                onClick={() => useThisVersion(file, tipIdFor(file))}
                              >
                                Use this version
                              </Button>
                            )}
                            <Button
                              className="flow-btn"
                              type="button"
                              onClick={() => openFile(datasetRowId(file), sourceFileName(file))}
                            >
                              Open
                            </Button>
                          </span>
                        )
                      )
                    : null}
                </>
              ) : null}
            </div>
          ) : (
            <p className="flow-muted sources-none">
              None yet. Stacking waves, weighting or coding open ends creates one here.
            </p>
          )}
        </div>

        <TeamFilesPanel
          projectId={projectId}
          reloadToken={teamFilesKey}
          onUsed={() => onChanged()}
        />

        <div className="sources-block">
          <div className="sources-block-head">
            <h2>Context for the agent</h2>
            <p className="flow-muted">
              Questionnaires, briefs and past reports. The agent reads them; they aren&apos;t
              analysed as data.
            </p>
          </div>
          <div className="sources-docs">
            {docs.map(doc => (
              <div key={doc.id} className="sources-doc">
                <span className="sources-kind">{contextMark(doc.kind)}</span>
                <span>
                  <span className="sources-file-name">{doc.name}</span>
                  <span className="flow-muted">{doc.excerpt || doc.kind || 'Context'}</span>
                </span>
              </div>
            ))}
            <Button className="sources-add" type="button" onClick={() => setAddOpen(true)}>
              + Add document
            </Button>
          </div>
        </div>

        {error ? <p className="flow-error">{error}</p> : null}

        <div className="sources-soon-row" aria-label="Survey platform connectors">
          {SURVEY_PLATFORM_CHIPS.map(id => (
            <Button
              key={id}
              type="button"
              className="sources-soon-chip sources-soon-action"
              onClick={() => {
                setConnectPlatform(id);
                setConnectMode('platform');
                setConnectOpen(true);
              }}
            >
              {connectorLabel(id)}
            </Button>
          ))}
          <SourcesInterviewsConnectTile onOpen={() => setInterviewsOpen(true)} />
          <Button
            type="button"
            className="sources-soon-more"
            onClick={() => {
              setConnectMode('request');
              setConnectOpen(true);
            }}
          >
            Ask for another connector →
          </Button>
          <Link className="sources-soon-more" href="/flow/plugins">
            More in Plugins →
          </Link>
        </div>

        <SavedConnectorLogins
          refreshKey={savedLoginsKey}
          onChanged={() => setSavedLoginsKey(key => key + 1)}
        />
      </div>

      <AddInterviewsDialog
        projectId={projectId}
        open={interviewsOpen}
        onOpenChange={setInterviewsOpen}
        onAdded={() => {
          void flowJson<{ interviews?: unknown[] }>(`/api/projects/${projectId}/interviews`)
            .then(page => setInterviewCount((page.interviews || []).length))
            .catch(() => undefined);
          onChanged();
        }}
      />

      <ConnectSurveyDialog
        key={`${connectMode}:${connectPlatform}`}
        open={connectOpen}
        onOpenChange={setConnectOpen}
        initialMode={connectMode}
        initialPlatform={connectPlatform}
        onChooseFile={() => window.setTimeout(() => fileInput.current?.click(), 0)}
        onPulled={async result => {
          setError(null);
          if (result.prep && typeof result.prep === 'object') {
            setProposal({ id: result.dataset_id, prep: result.prep as PrepProposal });
          }
          // Same as file upload: attach, then open the file. Without active_dataset_id a
          // pasted set can join the project yet stay off Sources when owner scopes differ.
          await moveDatasetToProject(projectId, result.dataset_id);
          await flowJson(`/api/projects/${projectId}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: result.dataset_id }),
          });
          setSavedLoginsKey(key => key + 1);
          onChanged();
        }}
      />

      {refreshing ? (
        <RefreshSurveyDialog
          open
          onOpenChange={next => {
            if (!next) setRefreshing(null);
          }}
          datasetId={refreshing.id}
          platformId={refreshing.platform}
          surveyLabel={refreshing.label}
          onRefreshed={async result => {
            setError(null);
            await moveDatasetToProject(projectId, result.dataset_id);
            await flowJson(`/api/projects/${projectId}`, {
              method: 'PATCH',
              body: JSON.stringify({ active_dataset_id: result.dataset_id }),
            });
            onChanged();
          }}
        />
      ) : null}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add context</DialogTitle>
            <DialogDescription>
              The agent reads this before it answers. It is not analysed as data.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={docName}
            onChange={event => setDocName(event.target.value)}
            aria-label="Document name"
            placeholder="Document name"
          />
          <ChoiceSelect
            aria-label="Document kind"
            value={docKind}
            onValueChange={setDocKind}
            options={CONTEXT_KINDS}
          />
          <Textarea
            value={docText}
            onChange={event => setDocText(event.target.value)}
            aria-label="Document text"
            placeholder="Questionnaire wording, objectives, or a prior report"
          />
          <div className="flow-row">
            <Button className="flow-btn primary" type="button" onClick={saveDoc}>
              Save for the agent
            </Button>
            <Button className="flow-btn" type="button" onClick={() => setAddOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={stackOpen} onOpenChange={setStackOpen}>
        <DialogContent className="sources-stack-dialog">
          <StackWaves
            projectId={projectId}
            datasets={datasets}
            projectNames={projectNames}
            activeDatasetId={activeId}
            onChanged={onChanged}
            onStacked={nextId => {
              showDatasetVersionUndoToast({
                projectId,
                previousDatasetId: activeBeforeStack.current,
                currentDatasetId: nextId,
                title: 'Stacked as a new file',
                onRestored: () => onChanged(),
              });
            }}
            onDone={() => setStackOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
        <DialogContent className="sources-stack-dialog">
          <JoinFiles
            projectId={projectId}
            datasets={datasets}
            activeDatasetId={activeId}
            onChanged={onChanged}
            onDone={() => setJoinOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent className="sources-copy-dialog">
          <CopyFromProject
            projectId={projectId}
            projectName={project?.name || ''}
            projectNames={projectNames}
            activeDatasetId={activeId}
            onChanged={onChanged}
            onDone={() => setCopyOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {weightOpen && activeId ? (
        <WeightPanel
          datasetId={activeId}
          datasets={files}
          onClose={() => setWeightOpen(false)}
          onAdopted={nextId => {
            setWeightOpen(false);
            if (!projectId || !nextId) {
              onChanged();
              return;
            }
            void flowJson(`/api/projects/${projectId}`, {
              method: 'PATCH',
              body: JSON.stringify({ active_dataset_id: nextId }),
            }).then(() => {
              showDatasetVersionUndoToast({
                projectId,
                previousDatasetId: activeBeforeStack.current,
                currentDatasetId: nextId,
                title: 'Weighted as a new version',
                onRestored: () => onChanged(),
              });
              onChanged();
            });
          }}
        />
      ) : null}

      {importNote && structureCanAttachAnswers(importNote.note) ? (
        <AttachAnswersDialog
          open={attachAnswersOpen}
          datasetId={importNote.datasetId}
          structureFileName={importNote.fileName}
          questionCount={
            /^Read (\d[\d,]*) question/i.exec(importNote.note.headline)
              ? Number(
                  /^Read (\d[\d,]*) question/i.exec(importNote.note.headline)![1].replace(/,/g, '')
                )
              : null
          }
          onClose={() => setAttachAnswersOpen(false)}
          onAttached={async result => {
            setAttachAnswersOpen(false);
            // Drop any stale prep card from the structure-only upload (QA: header stayed on
            // "brands.sss is in · 4 respondents").
            setProposal(null);
            const note = importNoteFrom(result.import_note);
            if (note) {
              setImportNote({
                fileName: result.original_filename || importNote.fileName,
                note,
                datasetId: result.dataset_id,
              });
            } else {
              setImportNote(null);
            }
            await moveDatasetToProject(projectId, result.dataset_id);
            await flowJson(`/api/projects/${projectId}`, {
              method: 'PATCH',
              body: JSON.stringify({ active_dataset_id: result.dataset_id }),
            });
            showDatasetVersionUndoToast({
              projectId,
              previousDatasetId: result.parent_dataset_id,
              currentDatasetId: result.dataset_id,
              title: 'Answers attached as a new version',
              onRestored: () => onChanged(),
            });
            onChanged();
          }}
        />
      ) : null}

      <TabSpecDialog
        datasetId={activeId || undefined}
        open={Boolean(setupFile)}
        initialFile={setupFile}
        onOpenChange={next => {
          if (!next) setSetupFile(null);
        }}
        onLabelsApplied={async (nextId, previousId) => {
          if (!projectId) return;
          await flowJson(`/api/projects/${projectId}`, {
            method: 'PATCH',
            body: JSON.stringify({ active_dataset_id: nextId }),
          });
          showDatasetVersionUndoToast({
            projectId,
            previousDatasetId: previousId,
            currentDatasetId: nextId,
            title: 'Labels saved as a new version',
            onRestored: () => onChanged(),
          });
        }}
        onBuilt={result => {
          setSetupNote(setupBuiltNote(result));
          onChanged();
        }}
      />
    </section>
  );
}
