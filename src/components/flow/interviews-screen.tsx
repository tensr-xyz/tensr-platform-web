'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/flow/side-panel';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/rest';
import { flowFetch, flowJson } from '@/lib/flow-api';
import { wsService } from '@/hooks/ui/use-session';
import { CodingAuditPanel } from '@/components/flow/coding-audit-panel';
import { FrameVersionsPanel } from '@/components/flow/frame-versions-panel';
import { InterviewCodeCountsPanel } from '@/components/flow/interview-code-counts-panel';
import { InterviewUncodedPanel } from '@/components/flow/interview-uncoded-panel';
import { InterviewCheckSample } from '@/components/flow/interview-check-sample';
import { InterviewGridsScreen } from '@/components/flow/interview-grids-screen';
import { InterviewContentReportScreen } from '@/components/flow/interview-content-report-screen';
import { InterviewExportDialog } from '@/components/flow/interview-export-dialog';
import { ParticipantsSegmentsScreen } from '@/components/flow/participants-segments-screen';
import { ImportFormatsPanel } from '@/components/flow/import-formats-panel';
import { TranscriptToolsPanel } from '@/components/flow/transcript-tools-panel';
import { AddInterviewsDialog } from '@/components/flow/add-interviews-dialog';
import {
  EmptyInterviewsState,
  InterviewEdgeFailures,
  InterviewsLoadingState,
  parseInterviewUploadError,
  unsupportedFileEdge,
  type EmptyInterviewsEdge,
  type InterviewEdgeFailure,
} from '@/components/flow/interview-edge-states';
import { ConceptScorecardHost } from '@/components/flow/concept-scorecard-host';
import { QuoteFinderPanel } from '@/components/flow/quote-finder-panel';
import { ConceptsScreen } from '@/components/flow/concepts-screen';
import { ParticipantQualityScreen } from '@/components/flow/participant-quality-screen';
import {
  InterviewSummaryLead,
  InterviewSummaryPanel,
  guideMarkdownFromSections,
  type InterviewSummary,
} from '@/components/flow/interview-summary-panel';
import { DeleteInterviewDialog } from '@/components/flow/delete-interview-dialog';
import {
  InterviewsMediaPlayer,
  interviewClockSeconds,
} from '@/components/flow/interviews-media-player';
import './interviews-coding-audit.css';
import './interviews-side-layout.css';
import {
  LanguageToggle,
  SideBySidePassages,
  offersMachineTranslation,
  passageSectionLabel,
  TranscriptionProgressBar,
  isMediaFilename,
  isTranscriptFilename,
  type TranscriptViewMode,
  type TranscriptionProgress,
} from '@/components/flow/interviews-transcribe';
import {
  InterviewsPrivacyPanel,
  defaultPrivacyPayload,
  type InterviewPrivacyPayload,
  type InterviewPrivacySettings,
} from '@/components/flow/interviews-privacy';
import {
  TranscribeOptionsDialog,
  type TranscribeOptionsConfirm,
} from '@/components/flow/interviews-transcribe-options';
import { InterviewsTranscriptEditor } from '@/components/flow/interviews-transcript-editor';
import { InterviewsMarketsPanel } from '@/components/flow/interviews-markets';
import {
  InterviewsEdgeStatesPanel,
  type InterviewEdgeState,
} from '@/components/flow/interviews-edge-states';
import './delete-interview-dialog.css';
import './participant-quality-screen.css';

type PassageIndex = {
  passage_id: string;
  speaker?: string;
  start?: string | null;
  end?: string | null;
  has_translation?: boolean;
};

type InterviewCode = { passage_id?: string; code?: string };

export type InterviewRow = {
  id: string;
  filename?: string;
  display_label?: string;
  pseudonym?: string;
  passage_count?: number;
  passages_index?: PassageIndex[];
  codes?: InterviewCode[];
  updated_at?: string;
  speakers?: Array<{
    name?: string;
    role?: string;
    segments?: Record<string, string>;
    survey_label?: string;
  }>;
  survey_summary?: string;
  segments_summary?: string;
  label_style?: string;
  label_style_label?: string;
  read_status?: string;
  read_status_tone?: string;
  counts_unreliable?: boolean;
  language?: string;
  media_kind?: string;
  has_media?: boolean;
  status?: string;
  transcription_job_id?: string;
  speakers_found?: number;
  /** Participant-quality reason keys or labels from the API list payload. */
  quality_reasons?: string[];
  /** Optional pre-mapped labels when the API stamps them. */
  quality_labels?: string[];
};

/** Known C95 / participant_quality reason keys → rail labels. */
const QUALITY_REASON_LABELS: Record<string, string> = {
  low_effort: 'One-word or low-effort answers',
  off_topic: 'Off-topic answers',
  copy_paste: 'Copy-pasted answers',
  duplicate: 'Same answers as another participant',
  ai_written: 'Likely AI-written answer',
  bot: 'Likely bot or copy-pasted answers',
  survey_contradiction: 'Interview contradicts own survey answers',
  survey_speeder: 'Speeder in the survey',
};

/** Map quality reason keys (or pass through labels) for the Interviews rail. */
export function qualityLabelsForInterview(reasons: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const reason of reasons || []) {
    const key = String(reason || '').trim();
    if (!key) continue;
    const label = QUALITY_REASON_LABELS[key] || key;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

export function interviewsAgeBandOptions(values: string[]): { value: string; label: string }[] {
  return [{ value: '', label: 'Age band' }, ...values.map(value => ({ value, label: value }))];
}

type Passage = PassageIndex & {
  text?: string;
  text_en?: string | null;
  section_id?: string | null;
  section_index?: number | null;
  section_title?: string | null;
};

export function passageCodes(codes: InterviewCode[] | undefined, passageId: string): string[] {
  return (codes || [])
    .filter(row => row.passage_id === passageId && row.code)
    .map(row => String(row.code));
}

export function interviewListLabel(row: InterviewRow): string {
  return row.display_label || row.pseudonym || row.filename || row.id;
}

/** Heading shown on the open interview. Prefer the P-code so a file stem cannot show a name. */
export function interviewHeading(row: InterviewRow): string {
  if (row.display_label || row.pseudonym) return interviewListLabel(row);
  return (row.filename || 'Transcript').replace(/\.[^.]+$/, '');
}

export function InterviewsScreen({
  projectId,
  datasetId,
  canEdit = true,
  guideText: guideTextProp = '',
  onAskInChat,
}: {
  projectId: string;
  datasetId?: string | null;
  /** False for Can ask / viewers — they read with pseudonyms, never edit codes. */
  canEdit?: boolean;
  guideText?: string;
  onAskInChat?: (prompt: string) => void;
}) {
  const searchParams = useSearchParams();
  const fileInput = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<InterviewRow[] | null>(null);
  const [themes, setThemes] = useState<string[]>([]);
  const [countLabel, setCountLabel] = useState('');
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState('');
  const [ageBand, setAgeBand] = useState('');
  const [ageBandOptions, setAgeBandOptions] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [passages, setPassages] = useState<Passage[] | null>(null);
  const [passageId, setPassageId] = useState('');
  const [playNonce, setPlayNonce] = useState(0);
  const [speaker, setSpeaker] = useState('');
  const [showCodes, setShowCodes] = useState(true);
  const [mainView, setMainView] = useState<
    | 'transcript'
    | 'history'
    | 'check-sample'
    | 'grids'
    | 'content-report'
    | 'scorecard'
    | 'concepts'
    | 'participant-quality'
    | 'quote-finder'
  >('transcript');
  const [auditTick, setAuditTick] = useState(0);
  const [frameTick, setFrameTick] = useState(0);
  const [gridY, setGridY] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [guideText, setGuideText] = useState(guideTextProp);
  const [hasProjectGuide, setHasProjectGuide] = useState(Boolean(guideTextProp.trim()));
  const [summary, setSummary] = useState<InterviewSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryRetryNonce, setSummaryRetryNonce] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [citing, setCiting] = useState(false);
  const [view, setView] = useState<'interviews' | 'participants'>('interviews');
  const [showTools, setShowTools] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [emptyEdge, setEmptyEdge] = useState<EmptyInterviewsEdge | null>(null);
  const [edgeFailures, setEdgeFailures] = useState<InterviewEdgeFailure[]>([]);
  const [localFailures, setLocalFailures] = useState<InterviewEdgeFailure[]>([]);
  const [dismissedKinds, setDismissedKinds] = useState<Set<string>>(() => new Set());
  const [viewMode, setViewMode] = useState<TranscriptViewMode>('side_by_side');
  const [txProgress, setTxProgress] = useState<TranscriptionProgress | null>(null);
  const [privacy, setPrivacy] = useState<InterviewPrivacyPayload>(defaultPrivacyPayload());
  const [sideMode, setSideMode] = useState<'privacy' | 'evidence'>('privacy');
  const [txOptionsOpen, setTxOptionsOpen] = useState(false);
  const [txOptionsMode, setTxOptionsMode] = useState<'transcribe' | 'redo'>('transcribe');
  const [pendingMedia, setPendingMedia] = useState<File[]>([]);
  const [redoSourceIds, setRedoSourceIds] = useState<string[]>([]);
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [section, setSection] = useState<'interviews' | 'markets'>(() =>
    searchParams?.get('section') === 'markets' ? 'markets' : 'interviews'
  );
  const [marketCount, setMarketCount] = useState(0);
  const [edgeStates, setEdgeStates] = useState<InterviewEdgeState[]>([]);
  const [edgeHeading, setEdgeHeading] = useState('When things go wrong');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetMessage, setSheetMessage] = useState<string | null>(null);
  const surveySheetInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchParams?.get('section') === 'markets') setSection('markets');
  }, [searchParams]);

  // TEN-305 C16: deep-link from a checked quote → transcript at that passage.
  // TEN-305 C47: ?view=quote-finder opens the Quote Finder tab.
  useEffect(() => {
    const interviewParam = searchParams?.get('interview') || '';
    const passageParam = searchParams?.get('passage') || '';
    const viewParam = searchParams?.get('view') || '';
    if (viewParam === 'quote-finder') {
      setMainView('quote-finder');
      setView('interviews');
      setSection('interviews');
    }
    if (interviewParam) {
      setSelectedId(interviewParam);
      setMainView('transcript');
      setView('interviews');
      setSection('interviews');
    }
    if (passageParam) setPassageId(passageParam);
  }, [searchParams]);

  const uploadSurveyLinkSheet = async (file: File) => {
    setSheetBusy(true);
    setSheetMessage(null);
    setError(null);
    const body = new FormData();
    body.append('upload', file);
    try {
      const response = await flowFetch(
        `/api/projects/${projectId}/interviews/survey-link-from-sheet`,
        { method: 'POST', body }
      );
      if (!response.ok) {
        throw new Error((await response.text()) || 'Could not link from sheet');
      }
      const payload = (await response.json()) as {
        linked_count?: number;
        message?: string;
      };
      setSheetMessage(payload.message || `Linked ${payload.linked_count ?? 0} participants.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link from sheet');
    } finally {
      setSheetBusy(false);
    }
  };

  const leaveSurveyUnlinked = () => {
    void flowJson<{ edge_failures?: InterviewEdgeFailure[] }>(
      `/api/projects/${projectId}/interviews/leave-unlinked`,
      { method: 'POST', body: JSON.stringify({}) }
    )
      .then(() => {
        setDismissedKinds(current => new Set(current).add('no_survey_match'));
        setEdgeFailures(current => current.filter(item => item.kind !== 'no_survey_match'));
        setEdgeStates(current => current.filter(item => item.kind !== 'no_survey_match'));
        load();
      })
      .catch(err =>
        setError(err instanceof Error ? err.message : 'Could not leave people unlinked.')
      );
  };

  const onNoSurveyMatchAction = (actionId: string) => {
    if (actionId === 'upload_sheet') {
      surveySheetInput.current?.click();
      return;
    }
    if (actionId === 'link_by_hand') {
      setView('participants');
      return;
    }
    if (actionId === 'leave_unlinked') {
      leaveSurveyUnlinked();
    }
  };

  const loadPrivacy = () => {
    void flowJson<InterviewPrivacyPayload>(`/api/projects/${projectId}/interview-privacy`)
      .then(page => setPrivacy({ ...defaultPrivacyPayload(), ...page }))
      .catch(() => setPrivacy(defaultPrivacyPayload()));
  };

  const loadEdgeStates = () => {
    void flowJson<{ heading?: string; edge_states?: InterviewEdgeState[] }>(
      `/api/projects/${projectId}/interviews/edge-states`
    )
      .then(page => {
        setEdgeHeading(page.heading || 'When things go wrong');
        setEdgeStates(page.edge_states || []);
      })
      .catch(() => setEdgeStates([]));
  };

  const load = (nextTheme = theme, nextAge = ageBand) => {
    const params = new URLSearchParams();
    if (nextTheme) params.set('theme', nextTheme);
    if (nextAge) {
      params.set('segment', 'Age band');
      params.set('value', nextAge);
    }
    const search = params.toString() ? `?${params.toString()}` : '';
    void flowJson<{
      interviews?: InterviewRow[];
      themes?: string[];
      count_label?: string;
      interview_count?: number;
      y?: number;
      segment_values?: { 'Age band'?: string[] };
      edge_failures?: InterviewEdgeFailure[];
      empty_edge?: EmptyInterviewsEdge;
    }>(`/api/projects/${projectId}/interviews${search}`)
      .then(page => {
        const interviews = page.interviews || [];
        setRows(interviews);
        setThemes(page.themes || []);
        setCountLabel(page.count_label || '');
        setGridY(
          typeof page.y === 'number'
            ? page.y
            : typeof page.interview_count === 'number'
              ? page.interview_count
              : interviews.length
        );
        setEdgeFailures(page.edge_failures || []);
        setEmptyEdge(page.empty_edge || null);
        const ages = page.segment_values?.['Age band'] || [];
        if (ages.length) setAgeBandOptions(ages);
        setSelectedId(current =>
          interviews.some(row => row.id === current) ? current : interviews[0]?.id || ''
        );
        loadEdgeStates();
      })
      .catch(err => {
        setRows([]);
        setEdgeFailures([]);
        setEmptyEdge(null);
        setError(err instanceof Error ? err.message : 'Could not load interviews');
      });
  };

  useEffect(() => {
    load(theme, ageBand);
    loadPrivacy();
    loadEdgeStates();
    void flowJson<{ market_count?: number }>(`/api/projects/${projectId}/markets`)
      .then(page => setMarketCount(page.market_count || 0))
      .catch(() => setMarketCount(0));
    // Reload when theme or Age band filter changes. load closes over projectId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, theme, ageBand]);

  useEffect(() => {
    if (searchParams.get('view') === 'grids') setMainView('grids');
  }, [searchParams]);

  useEffect(() => {
    wsService.joinProject(projectId, 'Interviews');
    const stop = wsService.onInterviewUpdated(event => {
      if (event.projectId !== projectId) return;
      load(theme, ageBand);
    });
    return () => {
      stop();
    };
    // Reload the list when another editor changes a speaker or a code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, theme, ageBand]);

  const patchPrivacy = (key: keyof InterviewPrivacySettings, value: boolean) => {
    if (!canEdit) return;
    setPrivacy(current => ({
      ...current,
      settings: { ...(current.settings || {}), [key]: value },
    }));
    void flowJson<InterviewPrivacyPayload>(`/api/projects/${projectId}/interview-privacy`, {
      method: 'PATCH',
      body: JSON.stringify({ [key]: value }),
    })
      .then(page => {
        setPrivacy({ ...defaultPrivacyPayload(), ...page });
        loadEdgeStates();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Privacy setting did not save.'));
  };

  useEffect(() => {
    setGuideText(guideTextProp);
    if (guideTextProp.trim()) setHasProjectGuide(true);
  }, [guideTextProp]);

  useEffect(() => {
    if (guideTextProp.trim()) return;
    let cancelled = false;
    void (async () => {
      // Prefer the project discussion guide (Details upload) over grid paste text.
      const discussion = await flowJson<{
        guide?: {
          sections?: {
            index?: number;
            title?: string;
            blurb?: string;
            questions?: string[];
            objectives?: string[];
          }[];
        } | null;
      }>(`/api/projects/${projectId}/discussion-guide`).catch(() => null);
      if (cancelled) return;
      const fromUpload = guideMarkdownFromSections(discussion?.guide?.sections);
      if (fromUpload.trim()) {
        setHasProjectGuide(true);
        setGuideText(fromUpload);
        return;
      }
      setHasProjectGuide(false);

      const [gridsPage, reportsPage] = await Promise.all([
        flowJson<{ grids?: { id?: string; guide_text?: string }[] }>(
          `/api/projects/${projectId}/interview-grids`
        ).catch(() => ({ grids: [] as { id?: string; guide_text?: string }[] })),
        flowJson<{ reports?: { id?: string }[] }>(
          `/api/projects/${projectId}/interview-content-report`
        ).catch(() => ({ reports: [] as { id?: string }[] })),
      ]);
      if (cancelled) return;
      const gridId = gridsPage.grids?.[0]?.id;
      if (gridId) {
        const grid = await flowJson<{ grid?: { guide_text?: string }; view?: unknown }>(
          `/api/projects/${projectId}/interview-grids/${gridId}`
        ).catch(() => null);
        const guide = grid?.grid?.guide_text || '';
        if (guide && !cancelled) {
          setGuideText(guide);
          return;
        }
      }
      const reportId = reportsPage.reports?.[0]?.id;
      if (!reportId) return;
      const report = await flowJson<{ view?: { guide_text?: string } }>(
        `/api/projects/${projectId}/interview-content-report/${reportId}`
      ).catch(() => null);
      const guide = report?.view?.guide_text || '';
      if (guide && !cancelled) setGuideText(guide);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, guideTextProp]);

  const selected = (rows || []).find(row => row.id === selectedId);

  useEffect(() => {
    if (!selectedId) {
      setSummary(null);
      setSummaryLoading(false);
      return;
    }
    // Always hit the summary route: empty guide_text still resolves the
    // project's uploaded discussion guide on the API (QA 12 Dec C19).
    let cancelled = false;
    setSummaryLoading(true);
    void flowJson<{ summary?: InterviewSummary | null; guide_missing?: boolean }>(
      `/api/projects/${projectId}/interviews/${selectedId}/summary`,
      {
        method: 'POST',
        body: JSON.stringify({
          guide_text: guideText,
          interviewer_names: ['Interviewer', 'Sarah', 'Moderator', 'Host'],
          interview_label: interviewHeading(
            selected || { id: selectedId || 'Interview', display_label: 'Interview' }
          ),
        }),
      }
    )
      .then(page => {
        if (cancelled) return;
        if (page.guide_missing === false) setHasProjectGuide(true);
        if (page.guide_missing === true) setHasProjectGuide(Boolean(guideText.trim()));
        setSummary(page.summary || null);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    projectId,
    selectedId,
    guideText,
    selected?.filename,
    selected?.display_label,
    summaryRetryNonce,
  ]);

  useEffect(() => {
    if (!selected) {
      setPassages([]);
      return;
    }
    const index = selected.passages_index || [];
    if (!index.length) {
      setPassages([]);
      return;
    }
    let cancelled = false;
    setPassages(null);
    // Bulk load keeps every turn's text even when a later Lambda lost /tmp parquet
    // (TEN-302 C29). Fall back to per-passage GETs only if the list route is old.
    void flowJson<{ passages?: Passage[] }>(
      `/api/projects/${projectId}/interviews/${selected.id}/passages`
    )
      .then(page => {
        const rows = page.passages || [];
        if (rows.length) return rows;
        return Promise.all(
          index.map(item =>
            flowJson<{ passage?: Passage }>(
              `/api/projects/${projectId}/interviews/${selected.id}/passages/${item.passage_id}`
            )
              .then(one => one.passage || item)
              .catch(() => item)
          )
        );
      })
      .catch(() =>
        Promise.all(
          index.map(item =>
            flowJson<{ passage?: Passage }>(
              `/api/projects/${projectId}/interviews/${selected.id}/passages/${item.passage_id}`
            )
              .then(one => one.passage || item)
              .catch(() => item)
          )
        )
      )
      .then(loaded => {
        if (!cancelled) setPassages(loaded);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, selected]);

  useEffect(() => {
    if (!selected?.id) {
      setTxProgress(null);
      return;
    }
    const needsPoll =
      selected.status === 'transcribing' ||
      selected.status === 'needs_transcription' ||
      Boolean(selected.transcription_job_id);
    // The interview row can be Ready while the job record is still on Translate 92%.
    // Prefer the interview status so the live view matches a reload (TEN-302 C5).
    if (selected.status === 'ready') {
      setTxProgress(current =>
        current && current.status !== 'complete'
          ? {
              ...current,
              status: 'complete',
              progress_pct: 100,
              phase: 'complete',
              message: current.message || 'Saved',
            }
          : current
      );
      return;
    }
    if (!needsPoll) return;
    let cancelled = false;
    const poll = () => {
      void flowJson<TranscriptionProgress>(
        `/api/projects/${projectId}/interviews/${selected.id}/transcription`
      )
        .then(page => {
          if (cancelled) return;
          setTxProgress(page);
          if (page.status === 'complete' || page.status === 'failed') {
            load();
          }
        })
        .catch(() => {
          /* keep last progress */
        });
      // Refresh the interview list so a finished job updates the live view
      // even when /transcription is still reporting an earlier phase.
      load();
    };
    poll();
    const timer = window.setInterval(poll, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, selected?.id, selected?.status, selected?.transcription_job_id]);

  const speakers = Array.from(
    new Set((passages || []).map(item => item.speaker).filter((item): item is string => !!item))
  );
  const shown = (passages || []).filter(item => !speaker || item.speaker === speaker);
  const active = shown.find(item => item.passage_id === passageId) || shown[0];
  const activeCodes = active ? passageCodes(selected?.codes, active.passage_id) : [];
  const filtered = (rows || []).filter(row =>
    interviewListLabel(row).toLowerCase().includes(query.trim().toLowerCase())
  );
  const showDual = offersMachineTranslation(selected?.language, passages || []);

  const citeInReport = () => {
    if (!selected || !active || !datasetId) {
      setError('Open a survey file in this project before citing a quote.');
      return;
    }
    setCiting(true);
    setError(null);
    void flowJson(`/api/projects/${projectId}/interviews/${selected.id}/cite`, {
      method: 'POST',
      body: JSON.stringify({ passage_id: active.passage_id, dataset_id: datasetId }),
    })
      .then(() => {
        window.location.href = `/flow/p/${projectId}/report`;
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not cite this quote.'))
      .finally(() => setCiting(false));
  };

  const pushLocalFailure = (failure: InterviewEdgeFailure) => {
    setLocalFailures(current => {
      const without = current.filter(
        row => !(row.kind === failure.kind && row.title === failure.title)
      );
      return [...without, failure];
    });
    setDismissedKinds(current => {
      const next = new Set(current);
      next.delete(failure.kind);
      return next;
    });
  };

  const uploadFile = async (file: File) => {
    const body = new FormData();
    body.append('upload', file);
    const response = await flowFetch(`/api/projects/${projectId}/interviews`, {
      method: 'POST',
      body,
    });
    if (!response.ok) {
      const text = await response.text();
      const edge = parseInterviewUploadError(response.status, text, file.name);
      if (edge) {
        pushLocalFailure(edge);
        return;
      }
      throw new Error(text || 'Upload failed');
    }
    const payload = (await response.json()) as {
      interview?: InterviewRow;
      transcription?: TranscriptionProgress;
      y?: number;
      interview_count?: number;
    };
    if (typeof payload.y === 'number') setGridY(payload.y);
    else if (typeof payload.interview_count === 'number') setGridY(payload.interview_count);
    if (payload.transcription) setTxProgress(payload.transcription);
    if (payload.interview?.id) setSelectedId(payload.interview.id);
  };

  const upload = (file: File) => {
    const name = file.name;
    if (!isTranscriptFilename(name) && !/\.srt$/i.test(name) && !isMediaFilename(name)) {
      pushLocalFailure(unsupportedFileEdge(file.name));
      setError(null);
      return;
    }
    if (isMediaFilename(name)) {
      setPendingMedia([file]);
      setRedoSourceIds([]);
      setTxOptionsMode('transcribe');
      setTxOptionsOpen(true);
      return;
    }
    setUploading(true);
    setError(null);
    void uploadFile(file)
      .then(() => {
        setFrameTick(tick => tick + 1);
        setAuditTick(tick => tick + 1);
        load();
        loadPrivacy();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The transcript did not upload.'))
      .finally(() => setUploading(false));
  };

  // K1 · When things go wrong lives in the side panel only. Centre inline cards
  // keep upload/local failures — never paint no_survey_match twice (TEN-301 C96).
  const visibleFailures = [...edgeFailures, ...localFailures].filter(
    failure => !dismissedKinds.has(failure.kind) && failure.kind !== 'no_survey_match'
  );

  const openRedoDialog = (ids: string[]) => {
    const mediaIds = ids.filter(id => {
      const row = (rows || []).find(item => item.id === id);
      return row && isMediaFilename(row.filename || '');
    });
    if (!mediaIds.length) {
      setError('Only audio or video interviews can be re-transcribed.');
      return;
    }
    setPendingMedia([]);
    setRedoSourceIds(mediaIds);
    setTxOptionsMode('redo');
    setTxOptionsOpen(true);
  };

  const confirmTranscribeOptions = async (_opts: TranscribeOptionsConfirm) => {
    setUploading(true);
    setError(null);
    try {
      if (txOptionsMode === 'redo') {
        if (redoSourceIds.length === 1) {
          const response = await flowJson<{
            interview?: InterviewRow;
            transcription?: TranscriptionProgress;
          }>(`/api/projects/${projectId}/interviews/${redoSourceIds[0]}/redo-transcription`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          if (response.transcription) setTxProgress(response.transcription);
          if (response.interview?.id) setSelectedId(response.interview.id);
        } else {
          const response = await flowJson<{
            results?: Array<{
              interview?: InterviewRow;
              transcription?: TranscriptionProgress;
            }>;
          }>(`/api/projects/${projectId}/interviews/redo-transcription`, {
            method: 'POST',
            body: JSON.stringify({ source_ids: redoSourceIds }),
          });
          const last = response.results?.[response.results.length - 1];
          if (last?.transcription) setTxProgress(last.transcription);
          if (last?.interview?.id) setSelectedId(last.interview.id);
        }
      } else {
        for (const file of pendingMedia) {
          await uploadFile(file);
        }
      }
      setPendingMedia([]);
      setRedoSourceIds([]);
      load();
      loadPrivacy();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcription did not start.');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  const saveCode = () => {
    if (!selected || !active || !code.trim()) return;
    void flowJson(`/api/projects/${projectId}/interviews/${selected.id}/codes`, {
      method: 'POST',
      body: JSON.stringify({ passage_id: active.passage_id, code: code.trim() }),
    })
      .then(() => {
        setCode('');
        setAuditTick(tick => tick + 1);
        load();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'The code did not save.'));
  };

  if (view === 'participants') {
    return (
      <section className="interviews-page">
        <ParticipantsSegmentsScreen
          projectId={projectId}
          interviewCount={(rows || []).length}
          canEdit={canEdit}
          onBackToInterviews={() => setView('interviews')}
          onOpenSection={section => {
            setView('interviews');
            setMainView(section);
          }}
        />
      </section>
    );
  }

  if (rows === null) {
    return (
      <section className="interviews-page interviews-page-empty">
        <div className="interviews-edge-layout">
          <InterviewsLoadingState />
        </div>
      </section>
    );
  }

  if (!rows.length && section !== 'markets') {
    return (
      <section className="interviews-page interviews-page-empty">
        <div className="interviews-edge-layout">
          <EmptyInterviewsState edge={emptyEdge} onUpload={() => setAddOpen(true)} />
          {visibleFailures.length ? (
            <InterviewEdgeFailures
              failures={visibleFailures}
              onAction={(failure, actionId) => {
                onNoSurveyMatchAction(actionId || failure.kind);
              }}
            />
          ) : null}
          <Input
            ref={surveySheetInput}
            className="add-interviews-file"
            style={{ display: 'none' }}
            type="file"
            accept=".csv,.tsv,.xlsx,.xlsm,.xls,text/csv"
            aria-label="Upload name to respondent ID sheet"
            data-testid="survey-link-sheet-input"
            disabled={sheetBusy}
            onChange={event => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              const file = files[0];
              if (file) void uploadSurveyLinkSheet(file);
            }}
          />
          {sheetMessage ? <p className="flow-muted">{sheetMessage}</p> : null}
        </div>
        <AddInterviewsDialog
          projectId={projectId}
          open={addOpen}
          onOpenChange={setAddOpen}
          onAdded={() => load()}
        />
      </section>
    );
  }

  const selectedIndex = filtered.findIndex(row => row.id === selectedId);
  const totalPassages = rows.reduce((sum, row) => sum + (row.passage_count || 0), 0);
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  const uploaded = (value?: string) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ''
      : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  const codedHere = (codeName: string) =>
    (passages || []).filter(item =>
      passageCodes(selected?.codes, item.passage_id).includes(codeName)
    ).length;

  const subnav = (
    <nav className="im-subnav" aria-label="Interviews sections">
      <Button
        type="button"
        data-active={section === 'interviews'}
        onClick={() => setSection('interviews')}
      >
        <span>Interviews</span>
        <span>{rows.length}</span>
      </Button>
      <Button
        type="button"
        data-active={section === 'markets'}
        onClick={() => setSection('markets')}
      >
        <span>Markets</span>
        <span>{marketCount}</span>
      </Button>
    </nav>
  );

  if (section === 'markets') {
    return (
      <section className="interviews-page">
        {subnav}
        <InterviewsMarketsPanel
          projectId={projectId}
          onBulkTranslate={async sourceIds => {
            await flowJson(`/api/projects/${projectId}/markets/bulk-translate`, {
              method: 'POST',
              body: JSON.stringify({ source_ids: sourceIds }),
            });
            load();
          }}
          onBulkTranscribe={async sourceIds => {
            openRedoDialog(sourceIds);
          }}
        />
      </section>
    );
  }

  return (
    <section className="interviews-page" data-editing={editingTranscript ? 'true' : 'false'}>
      {subnav}
      <aside className="interviews-rail">
        <Input
          value={query}
          onChange={event => setQuery(event.target.value)}
          aria-label="Search interviews"
          placeholder={rows.length ? `Search ${rows.length} interviews` : 'Search interviews'}
        />
        <div className="interviews-rail-head">
          <span className="flow-muted">Depth interviews</span>
          <span className="flow-muted">{rows.length}</span>
        </div>
        <Button className="interviews-chip" type="button" onClick={() => setView('participants')}>
          Participants and segments
        </Button>
        {canEdit ? (
          <Button
            className="interviews-chip"
            type="button"
            data-active={showTools}
            onClick={() => setShowTools(current => !current)}
          >
            Transcript tools
          </Button>
        ) : null}
        {filtered.length ? (
          <div
            className="interviews-rail-list"
            role="listbox"
            aria-label="Interviews"
            tabIndex={0}
            onKeyDown={event => {
              if (!filtered.length) return;
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              const current = Math.max(
                0,
                filtered.findIndex(row => row.id === selectedId)
              );
              const next =
                event.key === 'ArrowDown'
                  ? Math.min(filtered.length - 1, current + 1)
                  : Math.max(0, current - 1);
              const row = filtered[next];
              if (!row) return;
              setSelectedId(row.id);
              setPassageId('');
              setSpeaker('');
              setEditingTranscript(false);
            }}
          >
            {filtered.map((row, index) => {
              const qualityLabels =
                row.quality_labels && row.quality_labels.length
                  ? row.quality_labels
                  : qualityLabelsForInterview(row.quality_reasons || []);
              return (
                <Button
                  key={row.id}
                  className="interviews-item"
                  type="button"
                  role="option"
                  aria-selected={row.id === selectedId}
                  data-active={row.id === selectedId}
                  onClick={() => {
                    setSelectedId(row.id);
                    setPassageId('');
                    setSpeaker('');
                    setEditingTranscript(false);
                  }}
                >
                  <span className="interviews-item-top">
                    <span className="interviews-item-name">
                      {twoDigits(index + 1)} · {interviewListLabel(row)}
                    </span>
                    <span className="flow-muted">{row.passage_count || 0}p</span>
                  </span>
                  <span className="interviews-item-codes">
                    {(row.codes || [])
                      .map(item => item.code)
                      .filter(Boolean)
                      .slice(0, 3)
                      .join(' · ') || `${row.passage_count || 0} passages`}
                  </span>
                  {qualityLabels.length ? (
                    <span className="interviews-item-quality flow-muted">
                      {qualityLabels.join(' · ')}
                    </span>
                  ) : null}
                </Button>
              );
            })}
          </div>
        ) : (
          <p className="flow-muted">No transcripts yet.</p>
        )}
        {canEdit ? (
          <Button
            className="interviews-add"
            type="button"
            disabled={uploading}
            onClick={() => setAddOpen(true)}
          >
            <span>{uploading ? 'Uploading…' : '+ Add transcripts'}</span>
            <span className="flow-muted">
              .docx .txt .vtt .srt · conversation .xlsx/.csv · audio ≤5 GB · video ≤8 GB
            </span>
          </Button>
        ) : null}
        {canEdit ? (
          <Input
            ref={fileInput}
            className="sources-file-input"
            type="file"
            multiple
            accept=".txt,.vtt,.srt,.docx,.mp3,.wav,.m4a,.mp4,.mov,.webm,audio/*,video/*"
            aria-label="Upload transcript or media"
            onChange={event => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              if (!files.length) return;
              if (files.length === 1) {
                upload(files[0]);
                return;
              }
              const media = files.filter(file => isMediaFilename(file.name));
              const textFiles = files.filter(
                file => isTranscriptFilename(file.name) || /\.srt$/i.test(file.name)
              );
              const rejected = files.filter(
                file =>
                  !isMediaFilename(file.name) &&
                  !isTranscriptFilename(file.name) &&
                  !/\.srt$/i.test(file.name)
              );
              for (const file of rejected) {
                pushLocalFailure(unsupportedFileEdge(file.name));
              }
              if (media.length) {
                setPendingMedia(media);
                setRedoSourceIds([]);
                setTxOptionsMode('transcribe');
                setTxOptionsOpen(true);
              }
              if (textFiles.length) {
                setUploading(true);
                setError(null);
                void (async () => {
                  try {
                    for (const file of textFiles) await uploadFile(file);
                    setFrameTick(tick => tick + 1);
                    setAuditTick(tick => tick + 1);
                    load();
                    loadPrivacy();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'The transcript did not upload.');
                  } finally {
                    setUploading(false);
                  }
                })();
              }
            }}
          />
        ) : null}
        <Button
          className="flow-btn"
          type="button"
          onClick={() => setExportOpen(true)}
          title="Export interviews"
        >
          Export interviews
        </Button>
        {themes.length ? (
          <ChoiceSelect
            aria-label="Theme"
            value={theme}
            onValueChange={setTheme}
            options={[
              { value: '', label: 'All themes' },
              ...themes.map(item => ({ value: item, label: item })),
            ]}
          />
        ) : null}
        <ChoiceSelect
          aria-label="Age band"
          value={ageBand}
          onValueChange={setAgeBand}
          options={interviewsAgeBandOptions(ageBandOptions)}
        />
      </aside>
      <div className="interviews-main">
        <div className="interviews-toolbar">
          <Link className="interviews-back" href={`/flow/p/${projectId}/sources`}>
            ← Sources
          </Link>
          <div className="interviews-view-toggle" role="group" aria-label="Interviews view">
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'transcript'}
              onClick={() => setMainView('transcript')}
            >
              Transcript
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'history'}
              onClick={() => setMainView('history')}
            >
              Coding history
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'check-sample'}
              onClick={() => setMainView('check-sample')}
              data-testid="interviews-check-sample-tab"
            >
              Check 10%
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'grids'}
              onClick={() => setMainView('grids')}
              data-testid="interviews-grids-tab"
            >
              Grids
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'content-report'}
              onClick={() => setMainView('content-report')}
              data-testid="interviews-content-report-tab"
            >
              Content report
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'scorecard'}
              onClick={() => setMainView('scorecard')}
              data-testid="interviews-scorecard-tab"
            >
              Scorecard
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'concepts'}
              onClick={() => setMainView('concepts')}
              data-testid="interviews-concepts-tab"
            >
              Concepts
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'participant-quality'}
              onClick={() => setMainView('participant-quality')}
              data-testid="interviews-participant-quality-tab"
            >
              Participant quality
            </Button>
            <Button
              className="interviews-chip"
              type="button"
              data-active={mainView === 'quote-finder'}
              onClick={() => setMainView('quote-finder')}
              data-testid="interviews-quote-finder-tab"
            >
              Quote Finder
            </Button>
          </div>
          {mainView !== 'grids' &&
          mainView !== 'content-report' &&
          mainView !== 'scorecard' &&
          mainView !== 'concepts' &&
          mainView !== 'check-sample' &&
          mainView !== 'participant-quality' &&
          mainView !== 'quote-finder' ? (
            <>
              <Button
                className="interviews-chip"
                type="button"
                data-active={showCodes}
                onClick={() => setShowCodes(current => !current)}
              >
                <i />
                {showCodes ? 'Codes shown' : 'Codes hidden'}
              </Button>
              {speakers.length > 1 ? (
                <ChoiceSelect
                  aria-label="Speaker"
                  value={speaker}
                  onValueChange={setSpeaker}
                  options={[
                    { value: '', label: 'All speakers' },
                    ...speakers.map(item => ({ value: item, label: `Only ${item}` })),
                  ]}
                />
              ) : null}
              {selected ? (
                <InterviewsMediaPlayer
                  projectId={projectId}
                  interviewId={selected.id}
                  hasMedia={Boolean(selected.has_media) || isMediaFilename(selected.filename || '')}
                  seekSeconds={interviewClockSeconds(active?.start)}
                  playNonce={playNonce}
                />
              ) : null}
              {canEdit ? (
                <Button
                  className="interviews-chip"
                  type="button"
                  data-testid="delete-interview-toolbar"
                  title="Delete interview"
                  disabled={!selected}
                  onClick={() => setDeleteOpen(true)}
                >
                  Delete
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
        {mainView === 'grids' ? (
          <InterviewGridsScreen projectId={projectId} guideText={guideText} canEdit={canEdit} />
        ) : mainView === 'content-report' ? (
          <InterviewContentReportScreen
            projectId={projectId}
            guideText={guideText}
            canEdit={canEdit}
          />
        ) : mainView === 'quote-finder' ? (
          <QuoteFinderPanel projectId={projectId} onAskInChat={onAskInChat} />
        ) : mainView === 'scorecard' ? (
          <ConceptScorecardHost projectId={projectId} />
        ) : mainView === 'concepts' ? (
          <ConceptsScreen
            projectId={projectId}
            guideText={guideText}
            canEdit={canEdit}
            interviews={(rows || []).map(row => ({
              id: row.id,
              filename: row.filename,
              display_label: row.display_label,
              pseudonym: row.pseudonym,
            }))}
          />
        ) : mainView === 'participant-quality' ? (
          <ParticipantQualityScreen
            projectId={projectId}
            onYChange={y => {
              setGridY(y);
              // Same path as delete: refresh the interview list so removed people
              // drop out of the aside immediately (QA 13 Dec: list/y only changed on reload).
              load();
            }}
          />
        ) : mainView === 'check-sample' ? (
          <InterviewCheckSample
            projectId={projectId}
            open
            onClose={() => setMainView('transcript')}
            onOpenPassage={(sourceId, pid) => {
              setSelectedId(sourceId);
              setPassageId(pid);
              setMainView('transcript');
            }}
          />
        ) : mainView === 'history' ? (
          <CodingAuditPanel
            projectId={projectId}
            title="Coding history"
            subtitle="Every change to codes, newest first"
            refreshKey={auditTick}
          />
        ) : selected ? (
          canEdit && editingTranscript && passages && passages.length ? (
            <InterviewsTranscriptEditor
              projectId={projectId}
              interviewId={selected.id}
              title={interviewHeading(selected)}
              language={selected.language || 'English'}
              passages={passages}
              onClose={() => setEditingTranscript(false)}
              onSaved={() => {
                load();
                setEditingTranscript(false);
              }}
              hasMedia={Boolean(selected.has_media) || isMediaFilename(selected.filename || '')}
              onRedo={
                isMediaFilename(selected.filename || '')
                  ? () => openRedoDialog([selected.id])
                  : undefined
              }
            />
          ) : (
            <div className="interviews-read">
              <p className="interviews-eyebrow">
                Depth interview {twoDigits(selectedIndex + 1)} of {twoDigits(rows.length)}
                {uploaded(selected.updated_at) ? ` · ${uploaded(selected.updated_at)}` : ''} ·
                {selected.media_kind || 'transcript'}
                {selected.language ? ` · ${selected.language}` : ''}
              </p>
              <h1 className="interviews-title">{interviewHeading(selected)}</h1>
              <div className="interviews-tags">
                <span>
                  {selected.passage_count || 0}{' '}
                  {(selected.passage_count || 0) === 1 ? 'passage' : 'passages'}
                </span>
                <span>Counts only, not a survey share</span>
                {selected.speakers_found ? (
                  <span>{selected.speakers_found} speakers</span>
                ) : speakers.length ? (
                  <span>{speakers.length} speakers</span>
                ) : null}
                {canEdit && passages && passages.length ? (
                  <Button
                    className="interviews-chip"
                    type="button"
                    data-testid="open-transcript-editor"
                    onClick={() => setEditingTranscript(true)}
                  >
                    Edit transcript
                  </Button>
                ) : null}
                {canEdit && isMediaFilename(selected.filename || '') ? (
                  <Button
                    className="interviews-chip"
                    type="button"
                    disabled={uploading}
                    onClick={() => openRedoDialog([selected.id])}
                  >
                    Redo transcription
                  </Button>
                ) : null}
                {showDual ? (
                  <LanguageToggle
                    language={selected.language}
                    mode={viewMode}
                    onChange={setViewMode}
                  />
                ) : null}
              </div>
              {txProgress ? <TranscriptionProgressBar progress={txProgress} /> : null}
              {passages === null ? (
                <Skeleton className="h-40 w-full" />
              ) : showDual ? (
                <SideBySidePassages
                  passages={shown}
                  language={selected.language}
                  mode={viewMode}
                  activeId={active?.passage_id}
                  onSelect={setPassageId}
                />
              ) : (
                shown.map(item => {
                  const codes = passageCodes(selected.codes, item.passage_id);
                  const coded = showCodes && codes.length > 0;
                  const section = passageSectionLabel(item);
                  return (
                    <Button
                      key={item.passage_id}
                      className="interviews-passage"
                      type="button"
                      data-active={item.passage_id === active?.passage_id}
                      data-coded={coded || undefined}
                      data-testid={`transcript-row-${item.passage_id}`}
                      onClick={() => {
                        setPassageId(item.passage_id);
                        setPlayNonce(current => current + 1);
                      }}
                    >
                      <span className="interviews-stamp">{item.start || '—'}</span>
                      <span className="interviews-passage-body">
                        {section ? (
                          <span
                            className="interviews-sbs-section"
                            data-testid="passage-guide-section"
                          >
                            {section}
                          </span>
                        ) : null}
                        <span className="interviews-speaker">{item.speaker || 'Speaker'}</span>
                        <span className="interviews-quote">
                          <span>{item.text || 'Passage text is not stored on this index.'}</span>
                          {coded ? (
                            <span className="interviews-codes">
                              {codes.map(itemCode => (
                                <span key={itemCode} className="interviews-code">
                                  {itemCode}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </Button>
                  );
                })
              )}
              <InterviewSummaryLead
                lead={summary?.lead}
                hasGuide={hasProjectGuide || Boolean(guideText.trim())}
                loading={summaryLoading}
                onRetry={() => setSummaryRetryNonce(n => n + 1)}
              />
              <ImportFormatsPanel rows={rows} />
              {canEdit && showTools ? (
                <TranscriptToolsPanel
                  projectId={projectId}
                  interviewId={selected.id}
                  onChanged={() => load()}
                />
              ) : null}
            </div>
          )
        ) : (
          <p className="flow-muted interviews-empty">
            Upload a transcript or recording to read it here.
          </p>
        )}
        {visibleFailures.length ? (
          <div className="interviews-edge-inline">
            <InterviewEdgeFailures
              failures={visibleFailures}
              onAction={(_failure, actionId) => {
                onNoSurveyMatchAction(actionId);
              }}
            />
          </div>
        ) : null}
        <Input
          ref={surveySheetInput}
          className="add-interviews-file"
          style={{ display: 'none' }}
          type="file"
          accept=".csv,.tsv,.xlsx,.xlsm,.xls,text/csv"
          aria-label="Upload name to respondent ID sheet"
          data-testid="survey-link-sheet-input"
          disabled={sheetBusy}
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            const file = files[0];
            if (file) void uploadSurveyLinkSheet(file);
          }}
        />
        {sheetMessage ? <p className="flow-muted">{sheetMessage}</p> : null}
        {mainView !== 'grids' &&
        mainView !== 'content-report' &&
        mainView !== 'scorecard' &&
        mainView !== 'concepts' &&
        mainView !== 'participant-quality' ? (
          <div className="interviews-foot">
            <span data-testid="interview-grid-y">
              {countLabel || `${gridY ?? rows.length} interviews`}
              {gridY != null ? ` · y = ${gridY}` : ''}
            </span>
            <span>{totalPassages} passages</span>
            <span>
              {active
                ? `Passage ${active.start ? `${active.start} ` : ''}selected`
                : 'No passage selected'}
            </span>
            <span className="interviews-foot-right">Counts only</span>
          </div>
        ) : null}
      </div>
      {mainView === 'grids' ||
      mainView === 'content-report' ||
      mainView === 'scorecard' ||
      mainView === 'concepts' ||
      mainView === 'check-sample' ||
      mainView === 'participant-quality' ? null : mainView === 'history' ? (
        <SidePanel id="interviews-frame" defaultWidth={320} className="interviews-side">
          <FrameVersionsPanel
            projectId={projectId}
            refreshKey={frameTick}
            onLocked={() => setFrameTick(value => value + 1)}
          />
        </SidePanel>
      ) : (
        <SidePanel id="interviews" defaultWidth={320} className="interviews-side">
          <InterviewCodeCountsPanel
            projectId={projectId}
            refreshKey={frameTick}
            canEdit={canEdit}
            onCoded={() => {
              setFrameTick(value => value + 1);
              load();
            }}
            onUseNewer={nextId => {
              void flowJson(`/api/projects/${projectId}`, {
                method: 'PATCH',
                body: JSON.stringify({ active_dataset_id: nextId }),
              }).then(() => {
                setFrameTick(value => value + 1);
                load();
              });
            }}
          />
          <InterviewsEdgeStatesPanel
            heading={edgeHeading}
            edgeStates={edgeStates.filter(edge => !dismissedKinds.has(edge.kind))}
            onAction={(action, edge) => {
              if (edge.kind === 'no_survey_match') {
                if (action === 'Leave unlinked') {
                  onNoSurveyMatchAction('leave_unlinked');
                  return;
                }
                if (action === 'Upload sheet') {
                  onNoSurveyMatchAction('upload_sheet');
                  return;
                }
                if (action === 'Link by hand') {
                  onNoSurveyMatchAction('link_by_hand');
                  return;
                }
              }
              if (action === 'Retry' && edge.source_id) {
                openRedoDialog([edge.source_id]);
              }
              if (action === 'Replace file') {
                fileInput.current?.click();
              }
              if (action === 'Remove' && edge.source_id) {
                setRows(current => (current || []).filter(row => row.id !== edge.source_id));
                setEdgeStates(current =>
                  current.filter(
                    item => !(item.kind === edge.kind && item.source_id === edge.source_id)
                  )
                );
              }
            }}
          />
          <div className="interviews-side-tabs">
            <Button
              type="button"
              data-active={sideMode === 'privacy'}
              onClick={() => setSideMode('privacy')}
            >
              Privacy
            </Button>
            <Button
              type="button"
              data-active={sideMode === 'evidence'}
              onClick={() => setSideMode('evidence')}
            >
              Evidence
            </Button>
          </div>
          {sideMode === 'privacy' ? (
            <InterviewsPrivacyPanel privacy={privacy} onToggle={patchPrivacy} readOnly={!canEdit} />
          ) : (
            <InterviewSummaryPanel
              summary={summary}
              loading={summaryLoading}
              hasGuide={hasProjectGuide || Boolean(guideText.trim())}
              guideText={guideText}
              onGuideTextChange={
                canEdit
                  ? value => {
                      setGuideText(value);
                      if (value.trim()) setHasProjectGuide(true);
                    }
                  : undefined
              }
              onJumpToPassages={ids => {
                if (ids[0]) setPassageId(ids[0]);
              }}
              onRetrySummary={() => setSummaryRetryNonce(n => n + 1)}
              codesPanel={
                <>
                  <InterviewUncodedPanel
                    projectId={projectId}
                    sourceId={selected?.id}
                    refreshKey={frameTick}
                    canEdit={canEdit}
                    onChanged={() => {
                      setFrameTick(value => value + 1);
                      load();
                    }}
                    onJumpToPassage={id => setPassageId(id)}
                  />
                  <div className="interviews-side-body">
                    {active ? (
                      <>
                        <div className="interviews-side-block">
                          <span className="flow-muted">
                            Selected passage{activeCodes[0] ? ` · ${activeCodes[0]}` : ''}
                          </span>
                          <div className="interviews-big">
                            <strong>{activeCodes[0] ? codedHere(activeCodes[0]) : 0}</strong>
                            <span>
                              {activeCodes[0]
                                ? `passage${codedHere(activeCodes[0]) === 1 ? '' : 's'} in this interview have this code`
                                : 'This passage has no code yet'}
                            </span>
                          </div>
                          <p className="interviews-note">
                            Interviews are a count. They are not added to survey percentages.
                          </p>
                        </div>
                        <div className="interviews-side-block">
                          <span className="flow-muted">This passage</span>
                          <dl className="interviews-kv">
                            <dt>Time</dt>
                            <dd>
                              {active.start || '—'}
                              {active.end ? ` – ${active.end}` : ''}
                            </dd>
                            <dt>Speaker</dt>
                            <dd>{active.speaker || '—'}</dd>
                            <dt>Codes</dt>
                            <dd>{activeCodes.join(', ') || 'None'}</dd>
                          </dl>
                        </div>
                        {canEdit ? (
                          <div className="interviews-side-block">
                            <span className="flow-muted">Code this passage</span>
                            <Input
                              value={code}
                              onChange={event => setCode(event.target.value)}
                              aria-label="Code"
                              placeholder="Theme name"
                            />
                          </div>
                        ) : (
                          <p className="flow-muted">
                            Can ask can read interviews but cannot edit codes.
                          </p>
                        )}
                        <div className="interviews-side-block interviews-passage-audit">
                          <CodingAuditPanel
                            projectId={projectId}
                            passageId={active.passage_id}
                            title="Passage log"
                            subtitle="Who changed this passage, and from what to what"
                            refreshKey={auditTick}
                          />
                        </div>
                      </>
                    ) : (
                      <p className="flow-muted">Select a passage.</p>
                    )}
                    {error ? <p className="flow-error">{error}</p> : null}
                  </div>
                  <div className="interviews-side-actions">
                    {canEdit ? (
                      <Button
                        className="flow-btn"
                        type="button"
                        onClick={saveCode}
                        disabled={!active}
                      >
                        Recode
                      </Button>
                    ) : null}
                    <Button
                      className="flow-btn"
                      type="button"
                      disabled
                      title="Clips are coming soon"
                    >
                      Play clip
                    </Button>
                    {canEdit ? (
                      <>
                        <Button
                          className="flow-btn primary"
                          type="button"
                          disabled={!active || citing}
                          onClick={citeInReport}
                        >
                          {citing ? 'Citing…' : 'Cite in report'}
                        </Button>
                        <Button
                          className="flow-btn"
                          type="button"
                          data-testid="delete-interview-open"
                          title="Delete interview"
                          disabled={!selected}
                          onClick={() => setDeleteOpen(true)}
                        >
                          Delete
                        </Button>
                      </>
                    ) : (
                      <Link className="flow-btn" href={`/flow/p/${projectId}/report`}>
                        Open report
                      </Link>
                    )}
                  </div>
                </>
              }
            />
          )}
        </SidePanel>
      )}
      <InterviewExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        projectId={projectId}
        interviewCount={rows.length}
      />
      <AddInterviewsDialog
        projectId={projectId}
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdded={() => load()}
      />
      <TranscribeOptionsDialog
        open={txOptionsOpen}
        onOpenChange={open => {
          setTxOptionsOpen(open);
          if (!open) {
            setPendingMedia([]);
            setRedoSourceIds([]);
          }
        }}
        projectId={projectId}
        fileCount={txOptionsMode === 'redo' ? redoSourceIds.length : pendingMedia.length}
        mode={txOptionsMode}
        privacyTranslateOn
        privacyRedactOn={privacy.settings?.redact_names_phones_emails !== false}
        privacyFileCodesOn={privacy.settings?.anonymise_from_file_codes === true}
        onConfirm={confirmTranscribeOptions}
      />
      {selected ? (
        <DeleteInterviewDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          projectId={projectId}
          interviewId={selected.id}
          onDeleted={result => {
            if (typeof result.y === 'number') setGridY(result.y);
            else if (typeof result.interview_count === 'number') {
              setGridY(result.interview_count);
            }
            setDeleteOpen(false);
            setAuditTick(tick => tick + 1);
            load();
          }}
        />
      ) : null}
    </section>
  );
}
