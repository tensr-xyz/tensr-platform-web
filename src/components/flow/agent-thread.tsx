'use client';

import { chosenOutputStyle } from '@/lib/output-preferences';
import { displayFooter, displayLead, displayTitle } from '@/lib/api-result-copy';
import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import {
  composerRecipeOptions,
  recipesUsedLines,
  recipeSentLabels,
} from '@/lib/recipe-instructions';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { openOutputLabel, openOutputSpec, type OpenOutputSpec } from '@/lib/open-output';
import {
  hasModelChoice,
  loadModelChoices,
  sentContextLabels,
  sentWithLabels,
  validChoice,
  type ModelChoices,
} from '@/lib/model-choice';
import { rememberedFileName } from '@/components/flow/sources-screen';
import { useQueryClient } from '@tanstack/react-query';
import {
  useDatasetAudiences,
  useDatasetColumns,
  useMe,
  useProjectMembers,
  useProjectSessions,
} from '@/hooks/api/use-project-data';
import { qualChatInScope, type FlowColumn } from '@/lib/flow-columns';
import {
  invalidateAfterAgentTurn,
  invalidateProjectSessions,
  projectQueryKeys,
} from '@/lib/project-query-cache';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/atoms/empty';
import { Button } from '@/components/ui/button';
import { archiveChatTurn, type ChatExchange } from '@/components/flow/chat-thread';
import {
  chatRunInFlight,
  liveChatRun,
  livePublishMatches,
  publishLiveChatRun,
  subscribeLiveChatRun,
} from '@/components/flow/chat-live-run';
import { answerIsAskerWriteRefusal, answerIsNotInData } from '@/components/flow/asker-answer';
import { AskerAnswerActions } from '@/components/flow/asker-answer-actions';
import { clarificationOffersAskerModeSwitch } from '@/components/flow/asker-mode-switch';
import { FlowComposer, readChatAttachments } from '@/components/flow/chat-composer';
import { ChatScopePicker, type ChatScope } from '@/components/flow/chat-scope-picker';
import { AnalysisResult } from '@/components/flow/analysis-result';
import { QualMixedAnswer } from '@/components/flow/qual-mixed-answer';
import { QualGroupComparison } from '@/components/flow/qual-group-comparison';
import { QualSuggestedPrompts } from '@/components/flow/qual-suggested-prompts';
import { CheckedQuotes } from '@/components/flow/checked-quotes';
import type { ProvenanceQuote } from '@/lib/quote-provenance';
import {
  pickStandoutCompareAudience,
  standoutAddProfileSlidePrompt,
  standoutAudienceForFollowUp,
  standoutCompareRequestBody,
  standoutProfileSlideRequestBody,
  type StandoutPanelData,
} from '@/components/flow/standout-stats-panel';
import { runDatasetAnalysis } from '@/lib/workspace-analysis';
import {
  answerTables,
  analysisFailureMessage,
  analysisProgressMessage,
  pendingAnalysisKind,
  outputCardReady,
  outputChecks,
  hasSummaryTable,
  isAnalysisPending,
  isClientStub,
  threadProseText,
  isClientDeckResult,
  analysisReportHref,
  analysisSlideHref,
  clientDeckReportHref,
  isProcedurePlaceholder,
  keptModelAnswer,
  readableTurnAnswer,
  EMPTY_TURN_ANSWER,
  CONTINUING_TURN_ANSWER,
  RUN_TOOK_TOO_LONG_ANSWER,
  UNFINISHED_TURN_ANSWER,
  outputKind,
  outputRunIds,
  outputStat,
  guardUserText,
  isDeferredResultProse,
  titledWithQuestion,
} from '@/components/flow/chat-output';
import { BuildingTableCard } from '@/components/organisms/agent-panel/agent-chat-chrome';
import { ThreadResult, useEnrichedToolResults } from '@/components/flow/use-enriched-results';
import { ChatTurnExtras, SharedChatEvidence } from '@/components/flow/chat-turn-extras';
import {
  answerResultTables,
  resultFootnote,
  resultViewFromToolResults,
  type ColumnLabels,
} from '@/components/flow/result-tables';
import { FlowMarkdown } from '@/components/flow/flow-markdown';
import { savePin, useProjectPins } from '@/components/flow/report-pins';
import {
  answeredTurnCount,
  restoredChatAnswer,
  turnEndedWithoutAnswer,
  savedChatTurn,
  type StoredChatSession,
  type StoredChatTurn,
} from '@/lib/chat-session-turn';
import { AGENT_TURN_MAX_MS } from '@/lib/agent-turn-limits';
import { flowJson } from '@/lib/flow-api';
import { clientDeckFinishedSummary, clientDeckNeedsLiveResolve } from '@/lib/client-deck-job';
import {
  downloadsFromToolResults,
  openSignedDownload,
  type ExportDownload,
} from '@/lib/excel-download';
import { formatApiErrorMessage } from '@/lib/api-error';
import {
  AGENT_LOOP_RETRYING_MESSAGE,
  runAgentLoop,
  type AgentLoopAttachment,
  type AgentLoopResponse,
  type AgentLoopToolResult,
} from '@/lib/run-agent-loop';
import { visibleAgentStep } from '@/lib/agent-step-copy';
import {
  chatRunFinishedWhileAway,
  chatTurnChangesFromToolResults,
  ensureChatNotificationPermission,
  notifyChatRunFinished,
  clarificationOptionsFromTurn,
  numberedNextStepsFromTurn,
  questionWithoutOptionsLine,
  serverDecidedNextSteps,
  turnOffersNextSteps,
  summarizeChatSteps,
  type NumberedNextStep,
} from '@/lib/chat-turn-parity';
import { ChatTurnChangesPanel } from '@/components/flow/chat-turn-changes';
import { TableCheckDialog } from '@/components/flow/table-check-dialog';
import { refusedAttachmentNote } from '@/lib/accepted-upload-types';
import { DATASET_VERSION_RESTORED_NOTE } from '@/lib/dataset-version-undo';
import { keepFirstSessionTitle, sortSessionsByRecency } from '@/components/flow/chat-sessions';

export type AgentChatSession = {
  session_id: string;
  title?: string;
  updated_at?: string;
  /** An asker asked the owner to check this chat. */
  check_requested?: boolean;
  check_requested_by?: string;
};

/** A finished run from another screen must not replace the chat that is already open. */
/**
 * A saved-session load may only land if it is still the latest load and the screen still
 * shows that session. New chat, a send, or opening another session all move on, so a slow
 * reply for an older session must never paint over them.
 */
export function openedSessionStillCurrent(
  loadToken: number,
  currentToken: number,
  loadedSessionId: string,
  shownSessionId: string | null
): boolean {
  return loadToken === currentToken && loadedSessionId === (shownSessionId || '');
}

/**
 * Opening a saved chat. A chat that picked from the rail always shows that chat or says it
 * could not be opened; it never lands on a different one.
 */
export type OpenChatOptions = {
  /** A finished live run that cannot reload keeps what is on screen. */
  keepOnError?: boolean;
  /** Restoring the chat remembered for this project, so a chat that is gone starts empty. */
  restore?: boolean;
};

export const CHAT_NOT_OPENED_MESSAGE = 'That chat could not be opened. Click it again to retry.';

/** A load worth one more try: the network dropped or the server hiccuped, not "not found". */
export function sessionLoadIsTransient(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return false;
  const status = (err as { status?: number } | null)?.status;
  if (typeof status !== 'number') return true;
  return status >= 500 || status === 408 || status === 429;
}

export function sessionLoadIsGone(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  return status === 404 || status === 403;
}

export function liveRunShouldReplaceChat(openSessionId: string, liveSessionId: string): boolean {
  if (!liveSessionId) return false;
  if (!openSessionId) return true;
  return openSessionId === liveSessionId;
}

function draftKey(projectId: string): string {
  return `tensr-chat-draft:${projectId}`;
}

type Mode = 'ask' | 'plan' | 'agent';

export type AgentThreadOptions = {
  projectId: string;
  datasetId?: string | null;
  columnNames: string[] | null;
  columnLabels: ColumnLabels[];
  syncAddress?: boolean;
  pendingAsk?: string | null;
  onAsked?: () => void;
  onSession?: (session: AgentChatSession) => void;
  onFinished?: (result: AgentLoopResponse) => void;
  /** Report pages/tables changed mid-deck — bump Report reload. */
  onReportUpdated?: () => void;
  /** TEN-205: Can ask is locked to Ask mode (no Plan/Agent, no write Approve). */
  askOnly?: boolean;
  /** Chat source picker on a stacked file (TEN-257 C2). */
  sourceScope?: {
    column: string;
    values: string[];
    side_by_side: boolean;
  } | null;
  /** Qual scope and suggested prompts. Omit to decide from interviews and open ends. */
  qualChat?: boolean;
  /** The table open on Tables, as printed columns and rows (TEN-147, TEN-174). */
  tablesOutput?: OpenOutputSpec | null;
};

/** A list key. The same step name can run twice, so the index keeps the rows apart. */
export function stepRowKey(index: number, step: string): string {
  return `${index}:${step}`;
}

export function stepLines(steps: { name?: string; message?: string }[] | undefined): string[] {
  return (steps || []).flatMap(step => {
    const line = visibleAgentStep(step.name || '', step.message || '');
    return line ? [line] : [];
  });
}

function traceField(item: Record<string, unknown>, key: string): string {
  const value = item[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** Step lines from a finished reply. Prefer the procedure the person saw over wrapper tool names. */
export function replyLines(result: AgentLoopResponse): string[] {
  const summary = result.execution_summary?.trim();
  if (summary) {
    return summary.split('\n').flatMap(line => {
      const visible = visibleAgentStep('', line.replace(/^[\s\-*•]+/, '').trim());
      return visible ? [visible] : [];
    });
  }
  return (result.tool_trace || []).flatMap(item => {
    const nested =
      item.result && typeof item.result === 'object'
        ? (item.result as Record<string, unknown>)
        : {};
    const args =
      item.args && typeof item.args === 'object' ? (item.args as Record<string, unknown>) : {};
    const message =
      traceField(item, 'message') ||
      traceField(item, 'summary') ||
      traceField(nested, 'message') ||
      '';
    const wrapper = traceField(item, 'name') || traceField(item, 'tool');
    const procedure = traceField(args, 'analysis_type');
    const name =
      (wrapper === 'run_analysis' || wrapper === 'run_operations') && procedure
        ? procedure
        : wrapper || procedure;
    const line = visibleAgentStep(name, message);
    return line ? [line] : [];
  });
}

/** A heartbeat that held the connection open while the turn ran; it is not a step. */
const HEARTBEAT_STEP = /^still (?:working|running)(?:…|\.\.\.)?$/i;

/** True for the keepalive status line (Still working… / Still running…). */
export function isHeartbeatStatus(status: string | null | undefined): boolean {
  return HEARTBEAT_STEP.test(String(status || '').trim());
}

/**
 * Keep the lines shown while the turn ran; only fall back to the finished trace. The
 * "Still working…" heartbeat belongs to a turn in flight, so a finished reply drops it.
 */
export function stepsAfterReply(live: string[], traced: string[]): string[] {
  const done = live.filter(line => !HEARTBEAT_STEP.test(line.trim()));
  return done.length ? done : traced;
}

/**
 * TEN-295 C1: heartbeat status is only for a turn in flight. Once the reply lands
 * (runBusy false), clear it so "Still working…" never sits under the final answer.
 */
export function statusAfterReply(
  status: string | null | undefined,
  { runBusy }: { runBusy: boolean }
): string | null {
  const raw = String(status || '').trim();
  if (!raw) return null;
  if (!runBusy && isHeartbeatStatus(raw)) return null;
  if (runBusy && raw === 'Thinking…') return 'Still working…';
  return raw;
}

function turnIsOpen(status: string | null | undefined): boolean {
  return status === 'Thinking…' || status === 'Still working…';
}

function nextStepsForResult(
  result: AgentLoopResponse,
  columnLabels: ColumnLabels[],
  hasReportPins = false,
  askOnly = false
): NumberedNextStep[] {
  if (!turnOffersNextSteps(result.status)) return [];
  // A deck still being built is not a finished reply. Next steps wait for it.
  if (clientDeckNeedsLiveResolve(result.tool_results)) return [];
  // A turn that ended with no table and no usable reply has nothing to follow up on.
  if (turnEndedWithoutAnswer(result)) return [];
  // TEN-205 C3: Can ask write refusals never pad Explain/Check chips for a missing result.
  if (askOnly && answerIsAskerWriteRefusal(result.answer_markdown)) return [];
  const fromServer = serverDecidedNextSteps(result.next_steps);
  if (fromServer) {
    // TEN-205 C2: Can ask never keeps write chips the server suggested.
    if (!askOnly) return fromServer;
    return fromServer.filter(
      step =>
        !/add to the report|board version|short version|refine for an audience|add to a banner book/i.test(
          step.label
        )
    );
  }
  return numberedNextStepsFromTurn({
    toolResults: result.tool_results,
    steps: replyLines(result),
    hasOutput: outputCardReady(result, false),
    columnLabels: columnLabels.map(column => column.label || column.name).filter(Boolean),
    hasReportPins,
    hasReportDocument: reportPagesFromResult(result) > 0,
    askOnly,
  });
}

function notifyFinishedTurn(result: AgentLoopResponse, startedAt: number): boolean {
  const body = (result.answer_markdown || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const away = chatRunFinishedWhileAway({ startedAt });
  notifyChatRunFinished({
    title: 'Tensr finished a chat reply',
    body: body || undefined,
    startedAt,
  });
  // In-thread banner whenever a long run finished in a hidden tab (Paper 9e),
  // even if the OS blocked the desktop notification.
  return away;
}

function downloadEntries(result: AgentLoopResponse): ExportDownload[] {
  const entries = (result.tool_results || []).flatMap(item => {
    const nested =
      item.result && typeof item.result === 'object'
        ? [item.result as Record<string, unknown>]
        : [];
    return [item as unknown as Record<string, unknown>, ...nested];
  });
  return downloadsFromToolResults(entries);
}

function clientDeckStillPending(result: AgentLoopResponse): boolean {
  return clientDeckNeedsLiveResolve(result.tool_results);
}

function reportPagesFromResult(result: AgentLoopResponse): number {
  for (const item of result.tool_results || []) {
    const pages = item.result?.report_pages;
    if (typeof pages === 'number' && pages > 0) return pages;
  }
  return 0;
}

/** The pills under a sent message: what it went out with (TEN-174). */
function SentWithLine({ labels }: { labels: string[] }) {
  const shown = labels.filter(Boolean);
  if (!shown.length) return null;
  return (
    <div className="chat-files chat-sent-line" aria-label="Sent with this message">
      <span className="chat-sent-label">Sent with</span>
      {shown.map(name => (
        <span key={name} className="chat-file chat-sent-pill">
          {name}
        </span>
      ))}
    </div>
  );
}

export function useAgentThread({
  projectId,
  datasetId,
  columnNames,
  columnLabels,
  syncAddress = false,
  pendingAsk,
  onAsked,
  onSession,
  onFinished,
  onReportUpdated,
  askOnly = false,
  sourceScope = null,
  qualChat: qualChatOverride,
  tablesOutput = null,
}: AgentThreadOptions) {
  const columnsQuery = useDatasetColumns(datasetId);
  const [interviewCount, setInterviewCount] = useState<number | null>(projectId ? null : 0);
  useEffect(() => {
    if (!projectId) {
      setInterviewCount(0);
      return;
    }
    let cancelled = false;
    setInterviewCount(null);
    void flowJson<{ interviews?: unknown[] }>(`/api/projects/${projectId}/interviews`)
      .then(page => {
        if (!cancelled) {
          setInterviewCount(Array.isArray(page.interviews) ? page.interviews.length : 0);
        }
      })
      .catch(() => {
        if (!cancelled) setInterviewCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);
  const scopeColumns: FlowColumn[] = (columnsQuery.data?.columns || [])
    .filter(column => column.name)
    .map(column => ({
      name: column.name || '',
      label: column.label,
      type: column.type,
      measure: column.measure,
      role: column.role,
      value_labels: column.value_labels,
      n_unique: column.n_unique,
      n_rows: column.n_rows,
      multi_response: column.multi_response,
    }));
  const columnsKnown = !datasetId || columnsQuery.isFetched || columnsQuery.isError;
  const qualChat =
    qualChatOverride ??
    (interviewCount != null &&
      (interviewCount > 0 || (columnsKnown && qualChatInScope(0, scopeColumns))));
  const [question, setQuestion] = useState('');
  const [chatScope, setChatScope] = useState<ChatScope>({ segments: [], concepts: [] });
  const [sent, setSent] = useState('');
  // TEN-174: what the latest message went out with, shown as pills under it.
  const [sentContext, setSentContext] = useState<{ labels: string[]; recipeId: string | null }>({
    labels: [],
    recipeId: null,
  });
  const sentContextRef = useRef(sentContext);
  sentContextRef.current = sentContext;
  const [past, setPast] = useState<ChatExchange[]>([]);
  const [mode, setMode] = useState<Mode>(askOnly ? 'ask' : 'agent');
  const askOnlyRef = useRef(askOnly);
  askOnlyRef.current = askOnly;
  const [answer, setAnswer] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  /** Composer lock for the whole send/approve flight (status alone clears on first token). */
  const [runBusy, setRunBusy] = useState(false);
  const [downloads, setDownloads] = useState<ExportDownload[]>([]);
  const [plan, setPlan] = useState<AgentLoopResponse | null>(null);
  const [approving, setApproving] = useState(false);
  const [turn, setTurn] = useState<AgentLoopResponse | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState<NumberedNextStep[]>([]);
  const [awayNote, setAwayNote] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [attachments, setAttachments] = useState<AgentLoopAttachment[]>([]);
  // TEN-174: the model and effort for the next messages. Unlisted picks are never sent.
  const [modelChoices, setModelChoices] = useState<ModelChoices | null>(null);
  const [modelPick, setModelPick] = useState<{ model: string | null; effort: string | null }>({
    model: null,
    effort: null,
  });
  const modelPickRef = useRef(modelPick);
  modelPickRef.current = modelPick;
  const modelChoicesRef = useRef<ModelChoices | null>(null);
  modelChoicesRef.current = modelChoices;
  useEffect(() => {
    let live = true;
    loadModelChoices()
      .then(next => {
        if (live) setModelChoices(next);
      })
      .catch(() => {
        // No picker when the list cannot be read; the server default applies.
      });
    return () => {
      live = false;
    };
  }, []);
  const turnModelPick = () =>
    modelChoicesRef.current
      ? validChoice(modelChoicesRef.current, modelPickRef.current)
      : { model: null, effort: null };
  // The output open beside the chat goes with each message (TEN-174). Set once it is known.
  // The composer × chip can drop it for the next send without closing the panel.
  const openOutputRef = useRef<OpenOutputSpec | null>(null);
  const [omittedOpenOutputKey, setOmittedOpenOutputKey] = useState<string | null>(null);
  const turnOpenOutput = () => ({ openTableSpec: openOutputRef.current ?? {} });
  const dismissOpenOutput = () => {
    const current = openOutputRef.current;
    if (!current) return;
    setOmittedOpenOutputKey(openOutputLabel(current.title));
  };
  const [attachError, setAttachError] = useState<string | null>(null);
  const [attachedNote, setAttachedNote] = useState('');
  const [sessions, setSessions] = useState<AgentChatSession[] | null>(null);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const attachmentsRef = useRef<AgentLoopAttachment[]>([]);
  attachmentsRef.current = attachments;
  const attachErrorRef = useRef<string | null>(null);
  attachErrorRef.current = attachError;
  const sessionRef = useRef<string | null>(null);
  const sentRef = useRef('');
  const questionRef = useRef('');
  const answerRef = useRef('');
  const stepsRef = useRef<string[]>([]);
  const nextStepsRef = useRef<NumberedNextStep[]>([]);
  const noteRef = useRef('');
  const toolResultsRef = useRef(turn?.tool_results);
  toolResultsRef.current = turn?.tool_results;
  sentRef.current = sent;
  questionRef.current = question;
  answerRef.current = answer;
  stepsRef.current = steps;
  nextStepsRef.current = nextSteps;
  noteRef.current = attachedNote;
  const askedRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  /** A recipe picked for the next turn only; its instructions guide that answer. */
  const recipeRef = useRef<string | null>(null);
  /** The recipe picked in the chat box for the next message (Paper TEN-139). */
  const [recipePick, setRecipePickState] = useState<string | null>(null);
  const setRecipePick = (recipeId: string | null) => {
    recipeRef.current = recipeId;
    setRecipePickState(recipeId);
  };
  const approvingRef = useRef(false);
  const turnTokenRef = useRef(0);
  const streamedRef = useRef('');
  const aliveRef = useRef(true);
  const statusRef = useRef<string | null>(null);
  const modeRef = useRef<Mode>('agent');
  const openToken = useRef(0);
  const openAbort = useRef<AbortController | null>(null);
  const onSessionRef = useRef(onSession);
  const onFinishedRef = useRef(onFinished);
  const onReportUpdatedRef = useRef(onReportUpdated);
  const onAskedRef = useRef(onAsked);
  const deckWatchAbort = useRef<AbortController | null>(null);
  const openChatRef = useRef<(sessionId: string, opts?: OpenChatOptions) => void>(() => undefined);
  /** Drop any saved-session load still in flight; the thread is moving to another session. */
  const cancelSessionLoad = useCallback(() => {
    openToken.current += 1;
    openAbort.current?.abort();
    openAbort.current = null;
  }, []);
  const reportPins = useProjectPins(projectId || '', datasetId ? [datasetId] : []);
  const reportPinsRef = useRef(reportPins);
  reportPinsRef.current = reportPins;
  const datasetIdRef = useRef(datasetId);
  datasetIdRef.current = datasetId;
  const sourceScopeRef = useRef(sourceScope);
  sourceScopeRef.current = sourceScope;
  const chatScopeRef = useRef(chatScope);
  chatScopeRef.current = chatScope;
  statusRef.current = status;
  modeRef.current = mode;
  onSessionRef.current = onSession;
  onFinishedRef.current = onFinished;
  onReportUpdatedRef.current = onReportUpdated;
  onAskedRef.current = onAsked;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      openToken.current += 1;
      openAbort.current?.abort();
      deckWatchAbort.current?.abort();
    };
  }, []);

  const shown = useCallback((update: () => void) => {
    if (aliveRef.current) update();
  }, []);

  const showThread = Boolean(past.length || sent || answer || plan || status);

  const rememberChat = useCallback(
    (sessionId: string | null) => {
      if (!projectId || typeof window === 'undefined') return;
      const key = `tensr-open-chat:${projectId}`;
      if (sessionId) window.sessionStorage.setItem(key, sessionId);
      else window.sessionStorage.removeItem(key);
      setOpenSessionId(sessionId);
      if (!syncAddress) return;
      const url = new URL(window.location.href);
      if (!url.pathname.endsWith('/chat')) return;
      if (sessionId) url.searchParams.set('session', sessionId);
      else url.searchParams.delete('session');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    },
    [projectId, syncAddress]
  );

  const queryClient = useQueryClient();
  const sessionsQuery = useProjectSessions(projectId || null);
  useEffect(() => {
    if (!sessionsQuery.data) {
      if (sessionsQuery.isError) setSessions(current => current || []);
      return;
    }
    setSessions(sortSessionsByRecency(sessionsQuery.data));
  }, [sessionsQuery.data, sessionsQuery.isError]);

  const noteSession = useCallback(
    (sessionId: string, title: string) => {
      if (sessionRef.current !== sessionId) cancelSessionLoad();
      sessionRef.current = sessionId;
      rememberChat(sessionId);
      const clipped = title.length > 80 ? `${title.slice(0, 77)}…` : title;
      if (!aliveRef.current) return;
      let row: AgentChatSession = {
        session_id: sessionId,
        title: clipped,
        updated_at: new Date().toISOString(),
      };
      setSessions(current => {
        const existing = (current || []).find(item => item.session_id === sessionId);
        row = {
          session_id: sessionId,
          title: keepFirstSessionTitle(existing?.title, clipped),
          updated_at: new Date().toISOString(),
        };
        const rest = (current || []).filter(item => item.session_id !== row.session_id);
        const next = sortSessionsByRecency([row, ...rest]);
        if (projectId) queryClient.setQueryData(projectQueryKeys.sessions(projectId), next);
        return next;
      });
      onSessionRef.current?.(row);
    },
    [cancelSessionLoad, rememberChat, projectId, queryClient]
  );

  const loadRail = useCallback(() => {
    if (!projectId) return;
    void invalidateProjectSessions(queryClient, projectId);
  }, [projectId, queryClient]);

  const startDeckWatch = useCallback(
    (result: AgentLoopResponse, watchToken: number) => {
      if (!clientDeckStillPending(result)) return;
      deckWatchAbort.current?.abort();
      const watch = new AbortController();
      deckWatchAbort.current = watch;
      void import('@/lib/client-deck-job').then(({ watchClientDeckJobInBackground }) =>
        watchClientDeckJobInBackground(result, {
          datasetId: datasetIdRef.current,
          signal: watch.signal,
          onProgress: (_step, message) => {
            // Keep polling until the job finishes even if a follow-up turn bumped
            // turnToken — otherwise status questions orphan the progress card.
            if (!aliveRef.current) return;
            shown(() => {
              setSteps(current => (current.includes(message) ? current : [...current, message]));
            });
          },
          onReportPages: () => {
            if (aliveRef.current) onReportUpdatedRef.current?.();
          },
          onUpdate: next => {
            if (!aliveRef.current) return;
            // Follow-up turns bump turnToken; still refresh mid-build and always
            // apply a finished hydrate (slide count / Download). Dropping the
            // complete snapshot left a permanent thin card (TEN-240).
            const nextAnswer = readableTurnAnswer(
              next.status,
              keptModelAnswer('', next.answer_markdown || ''),
              next.tool_results
            );
            shown(() => {
              setAnswer(nextAnswer);
              setTurn(next);
              setDownloads(downloadEntries(next));
              if (clientDeckStillPending(next)) {
                setRunBusy(true);
                setStatus('Still working…');
              } else {
                setSteps(replyLines(next));
                setRunBusy(false);
                setStatus(null);
              }
              if (watchToken === turnTokenRef.current) {
                setNextSteps(
                  nextStepsForResult(
                    next,
                    columnLabels,
                    reportPinsRef.current.length > 0,
                    askOnlyRef.current
                  )
                );
              }
            });
            onFinishedRef.current?.(next);
          },
        })
      );
    },
    [columnLabels, shown]
  );

  const attachFiles = (list: FileList | null) => {
    void readChatAttachments(list).then(result => {
      setAttachError(result.rejected.length ? result.rejected.join(' ') : null);
      if (result.accepted.length) {
        setAttachments(current => [...current, ...result.accepted]);
      }
    });
  };

  const loadSavedTurn = useCallback(
    async (question: string, nextMode: Mode, alreadyAnswered: number) => {
      const sessionId = sessionRef.current;
      if (!projectId || !sessionId) return null;
      try {
        const page = await flowJson<StoredChatSession>(
          `/api/projects/${projectId}/sessions/${sessionId}`
        );
        const saved = savedChatTurn(page.turns, question, nextMode, alreadyAnswered, page);
        if (saved) saved.session_id = sessionId;
        return saved;
      } catch {
        return null;
      }
    },
    [projectId]
  );

  const sendText = useCallback(
    async (rawText: string, nextMode: Mode = modeRef.current) => {
      const text = rawText;
      if (!text.trim() || sendingRef.current || approvingRef.current) return false;
      if (askOnlyRef.current) nextMode = 'ask';
      // TEN-241: a finished turn that left running=true (early return / stream race)
      // made next-step chips and typing "1" silently no-op. Clear a stale idle run
      // so Board / numbered follow-ups can start.
      if (projectId && chatRunInFlight(projectId)) {
        const idle = !sendingRef.current && !approvingRef.current && !turnIsOpen(statusRef.current);
        if (idle) {
          const stuck = liveChatRun();
          if (stuck?.projectId === projectId) {
            publishLiveChatRun({ ...stuck, running: false, status: null });
          }
        } else {
          return false;
        }
      }
      if (turnIsOpen(statusRef.current)) return false;
      // Lock before bumping the turn token so a second Enter cannot slip through.
      sendingRef.current = true;
      // This turn is the thread now. A slow load of a saved session must not land on it.
      cancelSessionLoad();
      setRunBusy(true);
      const turnToken = ++turnTokenRef.current;
      ensureChatNotificationPermission();
      const startedAt = Date.now();
      let publishedFinished = false;
      const publish = (patch: Partial<NonNullable<ReturnType<typeof liveChatRun>>>) => {
        if (!projectId) return;
        const prior = liveChatRun();
        // Only this turn's own run carries over. A finished run from another session must
        // not lend this new turn its session id.
        const ours = prior?.projectId === projectId && prior.running;
        if (patch.running === false) publishedFinished = true;
        publishLiveChatRun({
          projectId,
          sessionId: ours ? prior.sessionId : sessionRef.current,
          question: text,
          answer: ours ? prior.answer : '',
          steps: ours ? prior.steps : [],
          status: 'Still working…',
          running: true,
          ...patch,
        });
      };
      publish({ answer: '', steps: [], status: 'Still working…', running: true });
      const turnFiles = attachmentsRef.current;
      // Files the composer refused never reach the agent. Say so, so it never answers
      // "nothing is attached" without naming what was turned away.
      const refusedNote = refusedAttachmentNote(
        attachErrorRef.current ? [attachErrorRef.current] : []
      );
      const agentText = refusedNote ? `${text}\n\n${refusedNote}` : text;
      const turnRecipeId = recipeRef.current;
      recipeRef.current = null;
      setRecipePickState(null);
      if (refusedNote) setAttachError(null);
      setPast(current =>
        archiveChatTurn(
          current,
          sentRef.current
            ? {
                user: sentRef.current,
                sentWith: sentContextRef.current.labels,
                recipeId: sentContextRef.current.recipeId,
                note: noteRef.current,
                answer: answerRef.current,
                toolResults: toolResultsRef.current,
              }
            : null
        )
      );
      setSent(text);
      setSentContext({
        labels: sentWithLabels(
          datasetId ? rememberedFileName(datasetId) : '',
          modelChoicesRef.current,
          modelPickRef.current,
          openOutputRef.current ? openOutputLabel(openOutputRef.current.title) : null
        ),
        recipeId: turnRecipeId,
      });
      setAttachedNote(
        [
          turnFiles.length ? `Attached: ${turnFiles.map(item => item.filename).join(', ')}` : '',
          refusedNote,
        ]
          .filter(Boolean)
          .join('\n')
      );
      setQuestion('');
      if (projectId) window.sessionStorage.removeItem(draftKey(projectId));
      setMode(nextMode);
      setPlan(null);
      setTurn(null);
      setSteps([]);
      setNextSteps([]);
      setAwayNote(false);
      setDownloads([]);
      setStatus('Still working…');
      setApproving(false);
      setAnswer('');
      streamedRef.current = '';
      let draft = '';
      const alreadyAnswered =
        answeredTurnCount(past, text) +
        (sentRef.current.trim() === text.trim() &&
        (answerRef.current.trim() || (toolResultsRef.current || []).length)
          ? 1
          : 0);
      const recover = () => loadSavedTurn(text, nextMode, alreadyAnswered);
      try {
        let previewResults: AgentLoopResponse['tool_results'] | undefined;
        const result = await runAgentLoop({
          message: agentText,
          mode: nextMode,
          datasetId: datasetId || null,
          projectId: projectId || null,
          attachments: turnFiles,
          agentVersion: 'v2',
          recipeId: turnRecipeId,
          // A style asked for here, else the one chosen for the project. None when nobody chose.
          outputStyle: chosenOutputStyle(projectId || null),
          sourceScope: sourceScopeRef.current,
          chatScope: chatScopeRef.current,
          ...turnModelPick(),
          ...turnOpenOutput(),
          sessionId: sessionRef.current,
          // Wide banners often exceed two minutes; keep the stream open (TEN-242).
          signal: AbortSignal.timeout(AGENT_TURN_MAX_MS),
          recover,
          onProgress: progress => {
            if ((progress.step === 'retry' || progress.step === 'keepalive') && progress.message) {
              // "Still working…" is the state of the run, not a step it took.
              shown(() => setStatus(progress.message));
              publish({ status: progress.message, answer: draft });
              return;
            }
            const line = visibleAgentStep(progress.step, progress.message);
            if (!line) return;
            shown(() => {
              setStatus('Still working…');
              setSteps(current => (current.includes(line) ? current : [...current, line]));
            });
            const prior = liveChatRun();
            publish({
              steps: prior?.steps.includes(line) ? prior.steps : [...(prior?.steps || []), line],
              status: 'Still working…',
              answer: draft,
            });
          },
          onDelta: chunk => {
            if (turnToken !== turnTokenRef.current) return;
            draft += chunk;
            streamedRef.current = draft;
            if (isProcedurePlaceholder(draft)) return;
            shown(() => {
              setAnswer(draft);
              setStatus(null);
            });
            publish({ answer: draft, status: null });
          },
          onReplace: next => {
            if (turnToken !== turnTokenRef.current) return;
            draft = next;
            streamedRef.current = next;
            if (isProcedurePlaceholder(next)) return;
            shown(() => {
              setAnswer(next);
              setStatus(null);
            });
            publish({ answer: next, status: null });
          },
          onSession: sessionId => {
            noteSession(sessionId, text.trim());
            publish({ sessionId });
          },
          onPreview: preview => {
            if (turnToken !== turnTokenRef.current) return;
            const previewText = preview.text || draft;
            const tables = hasSummaryTable(preview.tool_results);
            if (preview.tool_results?.length) previewResults = preview.tool_results;
            if ((!previewText || isProcedurePlaceholder(previewText)) && !tables) return;
            if (previewText && !isProcedurePlaceholder(previewText)) {
              draft = previewText;
              streamedRef.current = previewText;
              shown(() => {
                setAnswer(previewText);
                setStatus(null);
              });
              publish({ answer: previewText, status: null });
            }
            if (tables) {
              shown(() => {
                setTurn({
                  status: 'ok',
                  mode,
                  answer_markdown: previewText,
                  tool_results: preview.tool_results,
                });
              });
            }
          },
        });
        if (turnToken !== turnTokenRef.current) return true;
        if (result.session_id) noteSession(result.session_id, text.trim());
        const traced = replyLines(result);
        const keptSteps = stepsAfterReply(stepsRef.current, traced);
        const entries = downloadEntries(result);
        const kept = readableTurnAnswer(
          result.status,
          keptModelAnswer(draft, result.answer_markdown || ''),
          result.tool_results?.length ? result.tool_results : previewResults
        );
        const suggestions =
          result.status === 'awaiting_approval'
            ? []
            : nextStepsForResult(
                result,
                columnLabels,
                reportPinsRef.current.length > 0,
                askOnlyRef.current
              );
        const shownTurn =
          result.status === 'awaiting_approval'
            ? null
            : result.tool_results?.length
              ? result
              : previewResults?.length
                ? {
                    ...result,
                    status: result.status === 'llm_unavailable' ? ('ok' as const) : result.status,
                    tool_results: previewResults,
                    answer_markdown: kept,
                  }
                : result;
        shown(() => {
          setAnswer(kept);
          setApproving(false);
          setPlan(result.status === 'awaiting_approval' ? result : null);
          setTurn(shownTurn);
          setSteps(keptSteps);
          setNextSteps(suggestions);
          setDownloads(entries);
          if (result.status !== 'awaiting_approval') setAttachments([]);
          setStatus(null);
        });
        if (result.status !== 'awaiting_approval' && aliveRef.current) {
          onFinishedRef.current?.(shownTurn || result);
          void invalidateAfterAgentTurn(queryClient, {
            projectId,
            datasetId: datasetIdRef.current,
            toolsRan: Boolean((shownTurn || result).tool_results?.length),
          });
          if (reportPagesFromResult(shownTurn || result) > 0) onReportUpdatedRef.current?.();
          if (notifyFinishedTurn(shownTurn || result, startedAt)) {
            shown(() => setAwayNote(true));
          }
          startDeckWatch(shownTurn || result, turnToken);
        }
        publish({
          running: false,
          status: null,
          answer: kept,
          steps: keptSteps,
          sessionId: result.session_id || sessionRef.current,
        });
        if (aliveRef.current) loadRail();
        return true;
      } catch (err) {
        const message = formatApiErrorMessage(err);
        // TEN-242: when a table already landed in preview, keep it and salvage a lead.
        const preview = toolResultsRef.current;
        const salvaged = preview?.length
          ? readableTurnAnswer('ok', draft || streamedRef.current || '', preview)
          : '';
        if (salvaged && !/model call failed|this turn stopped|did not finish/i.test(salvaged)) {
          shown(() => {
            setAnswer(salvaged);
            setStatus(null);
            setPlan(null);
            if (preview?.length) {
              setTurn({
                status: 'ok',
                mode: nextMode,
                answer_markdown: salvaged,
                tool_results: preview,
              });
            }
          });
          publish({ running: false, status: null, answer: salvaged });
          return true;
        }
        shown(() => {
          setStatus(message);
          setPlan(null);
          if (!preview?.length) setTurn(null);
        });
        publish({ running: false, status: message });
        return true;
      } finally {
        sendingRef.current = false;
        setRunBusy(false);
        // TEN-241: early returns on turnToken mismatch used to leave running=true,
        // so the next chip / "1" send died on chatRunInFlight with no UI.
        if (
          !publishedFinished &&
          turnToken === turnTokenRef.current &&
          projectId &&
          chatRunInFlight(projectId)
        ) {
          publish({ running: false, status: null });
        }
      }
    },
    [
      columnLabels,
      datasetId,
      loadRail,
      loadSavedTurn,
      past,
      projectId,
      noteSession,
      shown,
      startDeckWatch,
    ]
  );

  useEffect(() => {
    if (!pendingAsk || askedRef.current === pendingAsk) return;
    const text = pendingAsk;
    let cancelled = false;
    const trySend = () => {
      if (cancelled || askedRef.current === text) return;
      if (projectId && chatRunInFlight(projectId)) return;
      void sendText(text, 'agent').then(started => {
        if (!started || cancelled) return;
        askedRef.current = text;
        onAskedRef.current?.();
      });
    };
    const handle = window.setTimeout(trySend, 0);
    const unsubscribe = subscribeLiveChatRun(trySend);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
      unsubscribe();
    };
  }, [pendingAsk, projectId, sendText]);

  const send = (text?: string) => void sendText(text ?? question);
  /** Ask with a saved recipe: its instructions apply to this one turn. */
  const sendWithRecipe = (text: string, recipeId: string) => {
    recipeRef.current = recipeId;
    void sendText(text).then(started => {
      if (!started) recipeRef.current = null;
    });
  };

  const approve = () => {
    if (!plan || !sent || approvingRef.current || sendingRef.current) return;
    const batch =
      plan.pending_approvals && !Array.isArray(plan.pending_approvals)
        ? plan.pending_approvals
        : null;
    const calls = Array.isArray(plan.pending_approvals) ? plan.pending_approvals : null;
    const approvedSession = plan.session_id || sessionRef.current;
    approvingRef.current = true;
    cancelSessionLoad();
    setApproving(true);
    setRunBusy(true);
    const turnToken = ++turnTokenRef.current;
    const startedAt = Date.now();
    setStatus('Still working…');
    setAnswer('');
    setNextSteps([]);
    setAwayNote(false);
    streamedRef.current = '';
    if (projectId) {
      publishLiveChatRun({
        projectId,
        sessionId: approvedSession,
        question: sent,
        answer: '',
        steps: stepsRef.current,
        status: 'Still working…',
        running: true,
      });
    }
    const writeStream = (next: string) => {
      if (turnToken !== turnTokenRef.current) return;
      streamedRef.current = next;
      if (isProcedurePlaceholder(next)) return;
      shown(() => {
        setAnswer(next);
        setStatus(null);
      });
    };
    void runAgentLoop({
      message: sent,
      mode,
      datasetId: datasetId || null,
      projectId: projectId || null,
      attachments: attachmentsRef.current,
      agentVersion: 'v2',
      sessionId: plan.session_id || sessionRef.current,
      approvedToolCalls: calls,
      sourceScope: sourceScopeRef.current,
      chatScope: chatScopeRef.current,
      ...turnModelPick(),
      approvedBatch:
        batch && typeof batch.mac === 'string' ? { batch: batch.batch, mac: batch.mac } : null,
      signal: AbortSignal.timeout(AGENT_TURN_MAX_MS),
      recover: () => loadSavedTurn(sent, mode, 0),
      onProgress: progress => {
        if (turnToken !== turnTokenRef.current) return;
        if ((progress.step === 'retry' || progress.step === 'keepalive') && progress.message) {
          shown(() => setStatus(progress.message));
          if (projectId) {
            const current = liveChatRun();
            if (livePublishMatches(current, projectId, approvedSession, sent)) {
              publishLiveChatRun({ ...current!, status: progress.message, running: true });
            }
          }
          return;
        }
        const line = visibleAgentStep(progress.step, progress.message);
        if (!line) return;
        shown(() => {
          setStatus('Still working…');
          setSteps(current => (current.includes(line) ? current : [...current, line]));
        });
      },
      onSession: sessionId => {
        noteSession(sessionId, sent.trim());
      },
      onDelta: chunk => writeStream(streamedRef.current + chunk),
      onReplace: next => writeStream(next),
      onPreview: preview => {
        if (turnToken !== turnTokenRef.current) return;
        const previewText = preview.text || streamedRef.current;
        if (previewText && !isProcedurePlaceholder(previewText)) writeStream(previewText);
        if (hasSummaryTable(preview.tool_results)) {
          shown(() => {
            setTurn({
              status: 'ok',
              mode,
              answer_markdown: previewText,
              tool_results: preview.tool_results,
            });
          });
        }
      },
    })
      .then(result => {
        if (turnToken !== turnTokenRef.current) return;
        if (result.session_id) noteSession(result.session_id, sent.trim());
        const traced = replyLines(result);
        const keptSteps = stepsAfterReply(stepsRef.current, traced);
        const entries = downloadEntries(result);
        const kept = readableTurnAnswer(
          result.status,
          keptModelAnswer(streamedRef.current, result.answer_markdown || ''),
          result.tool_results
        );
        const suggestions =
          result.status === 'awaiting_approval'
            ? []
            : nextStepsForResult(
                result,
                columnLabels,
                reportPinsRef.current.length > 0,
                askOnlyRef.current
              );
        shown(() => {
          setAnswer(kept);
          setApproving(false);
          setPlan(result.status === 'awaiting_approval' ? result : null);
          setTurn(result.status === 'awaiting_approval' ? null : result);
          setSteps(keptSteps);
          setNextSteps(suggestions);
          setDownloads(entries);
          if (result.status !== 'awaiting_approval') setAttachments([]);
          setStatus(null);
        });
        if (result.status !== 'awaiting_approval' && aliveRef.current) {
          onFinishedRef.current?.(result);
          void invalidateAfterAgentTurn(queryClient, {
            projectId,
            datasetId: datasetIdRef.current,
            toolsRan: Boolean(result.tool_results?.length),
          });
          if (reportPagesFromResult(result) > 0) onReportUpdatedRef.current?.();
          if (notifyFinishedTurn(result, startedAt)) {
            shown(() => setAwayNote(true));
          }
          startDeckWatch(result, turnToken);
        }
        const current = liveChatRun();
        if (projectId && livePublishMatches(current, projectId, approvedSession, sent)) {
          publishLiveChatRun({
            ...current!,
            running: false,
            status: null,
            answer: kept,
            steps: keptSteps,
            sessionId: result.session_id || approvedSession,
          });
        }
        approvingRef.current = false;
        setRunBusy(false);
      })
      .catch(err => {
        if (turnToken !== turnTokenRef.current) return;
        const message = formatApiErrorMessage(err);
        shown(() => {
          setApproving(false);
          setStatus(message);
        });
        const current = liveChatRun();
        if (projectId && livePublishMatches(current, projectId, approvedSession, sent)) {
          publishLiveChatRun({ ...current!, running: false, status: message });
        }
        approvingRef.current = false;
        setRunBusy(false);
      });
  };

  const clearChat = () => {
    cancelSessionLoad();
    turnTokenRef.current += 1;
    approvingRef.current = false;
    sendingRef.current = false;
    sessionRef.current = null;
    publishLiveChatRun(null);
    rememberChat(null);
    setPast([]);
    setSent('');
    setSentContext({ labels: [], recipeId: null });
    setAttachedNote('');
    setAnswer('');
    setNextSteps([]);
    setAwayNote(false);
    setQuestion('');
    if (projectId) window.sessionStorage.removeItem(draftKey(projectId));
    setPlan(null);
    setApproving(false);
    setRunBusy(false);
    setTurn(null);
    setSteps([]);
    setDownloads([]);
    setAttachments([]);
    setAttachError(null);
    setStatus(null);
    setPanelOpen(false);
  };

  const resetToEmptyChat = useCallback(() => {
    cancelSessionLoad();
    sessionRef.current = null;
    rememberChat(null);
    setPast([]);
    setSent('');
    setSentContext({ labels: [], recipeId: null });
    setAttachedNote('');
    setAnswer('');
    setPlan(null);
    setTurn(null);
    setSteps([]);
    setNextSteps([]);
    setDownloads([]);
    setAttachments([]);
    setAttachError(null);
    setPanelOpen(false);
    setStatus(null);
  }, [cancelSessionLoad, rememberChat]);

  const showChatNotOpened = useCallback(() => {
    setPast([]);
    setSent('');
    setAttachedNote('');
    setAnswer('');
    setPlan(null);
    setTurn(null);
    setSteps([]);
    setNextSteps([]);
    setDownloads([]);
    setAttachments([]);
    setAttachError(null);
    setPanelOpen(false);
    setRunBusy(false);
    setStatus(CHAT_NOT_OPENED_MESSAGE);
  }, []);

  const openChat = useCallback(
    (sessionId: string, opts?: OpenChatOptions) => {
      if (!projectId || !sessionId) return;
      const token = ++openToken.current;
      openAbort.current?.abort();
      const controller = new AbortController();
      openAbort.current = controller;
      sessionRef.current = sessionId;
      rememberChat(sessionId);
      const sessionUrl = `/api/projects/${projectId}/sessions/${sessionId}`;
      type SessionPage = {
        turns?: {
          user?: string;
          answer?: string;
          tool_results?: AgentLoopResponse['tool_results'];
          steps?: { name?: string; message?: string }[];
        }[];
      } & StoredChatSession;
      const loadPage = async (): Promise<SessionPage> => {
        try {
          return await flowJson<SessionPage>(sessionUrl, { signal: controller.signal });
        } catch (err) {
          if (!sessionLoadIsTransient(err) || controller.signal.aborted) throw err;
          // One quiet retry: a cold start or a dropped request should not lose the click.
          await new Promise(resolve => setTimeout(resolve, 400));
          if (controller.signal.aborted) throw err;
          return flowJson<SessionPage>(sessionUrl, { signal: controller.signal });
        }
      };
      void loadPage()
        .then(page => {
          if (!openedSessionStillCurrent(token, openToken.current, sessionId, sessionRef.current)) {
            return;
          }
          const exchanges = (page.turns || []).flatMap(item =>
            item.user
              ? [
                  {
                    user: item.user,
                    note: '',
                    answer: restoredChatAnswer(item),
                    toolResults: item.tool_results,
                    steps: item.steps,
                  },
                ]
              : []
          );
          const last = exchanges[exchanges.length - 1];
          const pending =
            page.status === 'awaiting_approval' && page.pending_approvals
              ? page.pending_approvals
              : null;
          const restoredAnswer = pending
            ? String(page.answer_markdown || last?.answer || '').trim()
            : last?.answer || '';
          const restoredUnfinished =
            !pending &&
            (restoredAnswer === CONTINUING_TURN_ANSWER ||
              restoredAnswer === EMPTY_TURN_ANSWER ||
              restoredAnswer === UNFINISHED_TURN_ANSWER);
          const restoredTurn: AgentLoopResponse | null = last
            ? {
                status: pending ? 'awaiting_approval' : restoredUnfinished ? 'continuing' : 'ok',
                mode: 'agent',
                answer_markdown: restoredUnfinished ? CONTINUING_TURN_ANSWER : restoredAnswer,
                session_id: sessionId,
                tool_results: last.toolResults,
                pending_approvals: pending || undefined,
              }
            : pending
              ? {
                  status: 'awaiting_approval',
                  mode: 'agent',
                  answer_markdown: restoredAnswer,
                  session_id: sessionId,
                  pending_approvals: pending,
                }
              : null;
          shown(() => {
            setPast(last ? exchanges.slice(0, -1) : exchanges);
            setSent(last?.user || '');
            setSentContext({ labels: [], recipeId: null });
            setAttachedNote('');
            setAnswer(pending ? '' : restoredUnfinished ? '' : restoredAnswer);
            if (!questionRef.current && projectId) {
              setQuestion(window.sessionStorage.getItem(draftKey(projectId)) || '');
            }
            setPlan(pending ? restoredTurn : null);
            setTurn(pending ? null : restoredTurn);
            setSteps(
              restoredTurn &&
                !pending &&
                isClientDeckResult(restoredTurn.tool_results) &&
                !clientDeckStillPending(restoredTurn)
                ? replyLines(restoredTurn)
                : stepLines(last?.steps)
            );
            setAwayNote(false);
            setNextSteps(
              restoredTurn && !pending
                ? nextStepsForResult(
                    restoredTurn,
                    columnLabels,
                    reportPinsRef.current.length > 0,
                    askOnlyRef.current
                  )
                : []
            );
            // Hydrate from exports.key even when the saved turn omitted downloads[].
            setDownloads(restoredTurn && !pending ? downloadEntries(restoredTurn) : []);
            setAttachments([]);
            setAttachError(null);
            setStatus(restoredUnfinished ? 'Still working…' : null);
            setRunBusy(Boolean(restoredUnfinished));
            // Failed tool steps still leave tool_results; only a ready output opens the column.
            // Decks stay on the chat card — Open goes to Report, not the empty inspector.
            const restoredDeck = isClientDeckResult(restoredTurn?.tool_results);
            setPanelOpen(outputCardReady(restoredTurn, Boolean(pending)) && !restoredDeck);
          });
          // Reopen: resolve a finished job immediately, then keep watching if still live.
          // Saved turns often stay on mid-build status after the job completed in the background.
          if (restoredUnfinished && last?.user) {
            const question = last.user;
            sendingRef.current = true;
            const turnToken = ++turnTokenRef.current;
            void runAgentLoop({
              message: '',
              mode: 'agent',
              datasetId: datasetIdRef.current || null,
              projectId: projectId || null,
              agentVersion: 'v2',
              sessionId,
              resume: true,
              recover: () => loadSavedTurn(question, 'agent', 0),
              onProgress: progress => {
                if (
                  (progress.step === 'retry' || progress.step === 'keepalive') &&
                  progress.message
                ) {
                  shown(() => setStatus(progress.message));
                }
              },
            })
              .then(result => {
                if (
                  !openedSessionStillCurrent(
                    token,
                    openToken.current,
                    sessionId,
                    sessionRef.current
                  ) ||
                  turnToken !== turnTokenRef.current
                ) {
                  return;
                }
                const kept = readableTurnAnswer(
                  result.status,
                  keptModelAnswer('', result.answer_markdown || ''),
                  result.tool_results
                );
                shown(() => {
                  setAnswer(kept);
                  setTurn(result);
                  setSteps(stepsAfterReply([], replyLines(result)));
                  setNextSteps(
                    nextStepsForResult(
                      result,
                      columnLabels,
                      reportPinsRef.current.length > 0,
                      askOnlyRef.current
                    )
                  );
                  setDownloads(downloadEntries(result));
                  const deckPending = clientDeckStillPending(result);
                  setStatus(deckPending ? 'Still working…' : null);
                  setRunBusy(deckPending);
                  setPanelOpen(
                    outputCardReady(result, false) && !isClientDeckResult(result.tool_results)
                  );
                });
                if (clientDeckStillPending(result)) startDeckWatch(result, turnToken);
              })
              .catch(err => {
                if (
                  !openedSessionStillCurrent(
                    token,
                    openToken.current,
                    sessionId,
                    sessionRef.current
                  )
                ) {
                  return;
                }
                shown(() => {
                  setStatus(formatApiErrorMessage(err));
                  setRunBusy(false);
                });
              })
              .finally(() => {
                if (turnToken === turnTokenRef.current) sendingRef.current = false;
              });
          }
          if (
            restoredTurn &&
            !pending &&
            !restoredUnfinished &&
            clientDeckStillPending(restoredTurn)
          ) {
            const watchToken = ++turnTokenRef.current;
            void import('@/lib/client-deck-job').then(
              async ({ resolvePendingClientDeckInResponse }) => {
                if (
                  !openedSessionStillCurrent(
                    token,
                    openToken.current,
                    sessionId,
                    sessionRef.current
                  ) ||
                  controller.signal.aborted
                ) {
                  return;
                }
                const resolved = await resolvePendingClientDeckInResponse(restoredTurn, {
                  datasetId: datasetIdRef.current,
                  signal: controller.signal,
                });
                if (
                  !openedSessionStillCurrent(
                    token,
                    openToken.current,
                    sessionId,
                    sessionRef.current
                  ) ||
                  controller.signal.aborted
                ) {
                  return;
                }
                const nextAnswer = readableTurnAnswer(
                  resolved.status,
                  keptModelAnswer('', resolved.answer_markdown || ''),
                  resolved.tool_results
                );
                shown(() => {
                  setAnswer(nextAnswer);
                  setTurn(resolved);
                  setDownloads(downloadEntries(resolved));
                  setNextSteps(
                    nextStepsForResult(
                      resolved,
                      columnLabels,
                      reportPinsRef.current.length > 0,
                      askOnlyRef.current
                    )
                  );
                  setPanelOpen(
                    outputCardReady(resolved, false) && !isClientDeckResult(resolved.tool_results)
                  );
                  if (!clientDeckStillPending(resolved)) {
                    setSteps(replyLines(resolved));
                    setRunBusy(false);
                    setStatus(null);
                  }
                });
                onFinishedRef.current?.(resolved);
                if (clientDeckStillPending(resolved)) {
                  startDeckWatch(resolved, watchToken);
                }
              }
            );
          }
        })
        .catch(err => {
          if (!openedSessionStillCurrent(token, openToken.current, sessionId, sessionRef.current)) {
            return;
          }
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (opts?.keepOnError) return;
          // The chat that was picked stays picked. It is never swapped for another one.
          if (opts?.restore && sessionLoadIsGone(err)) {
            shown(() => resetToEmptyChat());
            return;
          }
          shown(() => showChatNotOpened());
        });
    },
    [
      columnLabels,
      loadSavedTurn,
      projectId,
      rememberChat,
      resetToEmptyChat,
      shown,
      showChatNotOpened,
      startDeckWatch,
    ]
  );
  openChatRef.current = openChat;

  useEffect(() => {
    const apply = () => {
      const run = liveChatRun();
      if (!run || run.projectId !== projectId) return;
      // This screen is sending or approving. Its own state is the thread.
      // Reloading the saved session here clears the plan before the column is saved.
      if (sendingRef.current || approvingRef.current) return;
      const stored = projectId
        ? window.sessionStorage.getItem(`tensr-open-chat:${projectId}`) || ''
        : '';
      const draft = projectId ? window.sessionStorage.getItem(draftKey(projectId)) || '' : '';
      const openId = sessionRef.current || stored;
      if (draft && openId !== (run.sessionId || '')) return;
      if (!liveRunShouldReplaceChat(openId, run.sessionId || '')) return;
      setSent(run.question);
      setAnswer(run.answer);
      setSteps(run.steps);
      setStatus(run.status);
      if (run.sessionId) {
        sessionRef.current = run.sessionId;
        rememberChat(run.sessionId);
      }
      // This screen did not send the run. Load the finished thread, including its card.
      if (!run.running && run.sessionId && !sendingRef.current) {
        // A just-finished run that cannot be reloaded keeps what is on screen; it never
        // falls back to a different, older session.
        openChatRef.current(run.sessionId, { keepOnError: true });
      }
    };
    apply();
    return subscribeLiveChatRun(apply);
  }, [projectId, rememberChat]);

  useEffect(() => {
    if (!projectId || chatRunInFlight(projectId)) return;
    const fromUrl = syncAddress ? new URLSearchParams(window.location.search).get('session') : null;
    const stored = window.sessionStorage.getItem(`tensr-open-chat:${projectId}`);
    const sessionId = fromUrl || stored;
    const draft = window.sessionStorage.getItem(draftKey(projectId)) || '';
    if (draft) setQuestion(draft);
    if (sessionId) openChat(sessionId, { restore: true });
    // Read the open chat once for this project. A later keystroke must not reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, syncAddress]);

  const draftReady = useRef(false);
  useEffect(() => {
    if (!projectId) return;
    if (!draftReady.current) {
      draftReady.current = true;
      return;
    }
    const key = draftKey(projectId);
    if (question) window.sessionStorage.setItem(key, question);
    else window.sessionStorage.removeItem(key);
  }, [projectId, question]);

  const toolResults = useEnrichedToolResults(turn?.tool_results);
  // TEN-192: when a pending banner finishes on poll, replace deferred / empty chat prose with the lead.
  useEffect(() => {
    if (!toolResults?.length || runBusy) return;
    const next = readableTurnAnswer(turn?.status || 'ok', answer, toolResults);
    if (!next || next === answer) return;
    const blank = !String(answer || '').trim();
    const stamped = displayLead('', toolResults).trim();
    if (stamped && next === stamped) {
      setAnswer(next);
      return;
    }
    if (
      !blank &&
      !isDeferredResultProse(answer) &&
      answer !== EMPTY_TURN_ANSWER &&
      answer !== CONTINUING_TURN_ANSWER &&
      answer !== UNFINISHED_TURN_ANSWER
    ) {
      return;
    }
    if (
      isDeferredResultProse(next) ||
      next === EMPTY_TURN_ANSWER ||
      next === CONTINUING_TURN_ANSWER
    ) {
      return;
    }
    setAnswer(next);
  }, [toolResults, answer, turn?.status, runBusy]);
  const kind = outputKind(toolResults);
  const clientDeck = isClientDeckResult(toolResults);
  const clientDeckSummary = clientDeck ? clientDeckFinishedSummary(toolResults) : null;
  const title = clientDeck ? 'Client deck' : displayTitle(toolResults);
  const takeaway = displayLead(answer, toolResults);
  const baseNote = displayFooter(toolResults);
  const stat = outputStat(toolResults, answer, takeaway);
  const runIds = outputRunIds(toolResults);
  const outputReady = outputCardReady(turn, Boolean(plan));
  useEffect(() => {
    // Open on the first real output; close again if the latest turn has none (e.g. a failed run).
    // Client decks open in Report (Paper 2c Open → slides), not the empty Outputs inspector.
    setPanelOpen(outputReady && !clientDeck);
  }, [outputReady, clientDeck]);
  const checks = outputChecks(toolResults);
  const tables = answerTables(answer);
  const tableMode = kind === 'Crosstab' && Boolean(tables);
  const ledger = (turn?.turn_state?.ledger || {}) as { weight?: string | null };
  const resultView = resultViewFromToolResults(toolResults);
  const resultTables = resultView.tables.length ? resultView.tables : answerResultTables(answer);
  const structuredTables = resultTables.map(table => ({
    ...table,
    title: titledWithQuestion(table.title, columnLabels),
  }));
  const resultCharts = resultView.charts;
  const openOutputCandidate =
    tablesOutput ||
    openOutputSpec({
      open: panelOpen && outputReady && !clientDeck,
      title,
      tables: structuredTables,
    });
  const openOutputKey = openOutputCandidate ? openOutputLabel(openOutputCandidate.title) : '';
  const openOutput =
    openOutputCandidate && omittedOpenOutputKey !== openOutputKey ? openOutputCandidate : null;
  openOutputRef.current = openOutput;
  const lead = displayLead(answer, toolResults);
  const proseRaw = lead;
  const hasLandedOutput =
    (Boolean(lead) && !isClientStub(lead.trim())) ||
    structuredTables.length > 0 ||
    resultCharts.length > 0 ||
    Boolean(resultView.duplication) ||
    Boolean(resultView.standout);
  const clarificationOptions = clarificationOptionsFromTurn(turn);
  // A run still building shows its progress card, and a landed table or lead replaces a
  // "did not finish" stub (TEN-242, TEN-277).
  const proseText = threadProseText(proseRaw, {
    hasLandedOutput,
    runStillBuilding: isAnalysisPending(toolResults),
  });
  // The options show as buttons, so the plain "Options: a; b" line is not printed twice.
  const prose = clarificationOptions.length ? questionWithoutOptionsLine(proseText) : proseText;
  const footnote = resultFootnote(
    { ...resultView, weight: resultView.weight || String(ledger.weight || '') },
    baseNote,
    kind,
    columnLabels
  );
  const resultChecks = resultView.checks.length
    ? resultView.checks
    : checks.map(check => check.label);

  return {
    question,
    setQuestion,
    chatScope,
    setChatScope,
    sent,
    past,
    mode,
    setMode,
    answer,
    status,
    setStatus,
    runBusy,
    downloads,
    plan,
    approving,
    setPlan,
    turn,
    steps,
    nextSteps,
    awayNote,
    setAwayNote,
    panelOpen,
    setPanelOpen,
    attachments,
    setAttachments,
    modelChoices,
    modelPick,
    setModelPick,
    sentContext,
    recipePick,
    setRecipePick,
    attachError,
    attachedNote,
    sessions,
    openSessionId,
    noteSession,
    columnNames,
    columnLabels,
    showThread,
    attachFiles,
    sendText,
    send,
    sendWithRecipe,
    approve,
    clearChat,
    openChat,
    loadRail,
    rememberChat,
    toolResults,
    kind,
    clientDeck,
    clientDeckSummary,
    title,
    takeaway,
    baseNote,
    stat,
    runIds,
    outputReady,
    checks,
    tables,
    prose,
    clarificationOptions,
    lead,
    tableMode,
    ledger,
    resultView,
    structuredTables,
    openOutputTitle: openOutput ? openOutputLabel(openOutput.title) : '',
    dismissOpenOutput,
    resultCharts,
    footnote,
    resultChecks,
    datasetId,
    projectId,
    qualChat,
    interviewCount,
  };
}

export type AgentThreadState = ReturnType<typeof useAgentThread>;

function planCopy(answer: string, pending?: AgentLoopResponse['pending_approvals']): string {
  let text = answer.trim();
  const waiting = 'Waiting for approval:';
  if (text.startsWith(waiting)) text = text.slice(waiting.length).trim();
  if (text === 'Plan' || text.startsWith('Plan\n')) text = text.slice(4).trim();
  if (!text.trim()) {
    // Rebuild from the signed batch when answer_markdown was only the Plan header.
    const batch =
      pending && !Array.isArray(pending) && Array.isArray(pending.batch) ? pending.batch : null;
    if (batch?.length) {
      const lines = batch
        .map((step, index) => {
          if (!step || typeof step !== 'object') return '';
          const row = step as { plain?: unknown; procedure?: unknown; params?: unknown };
          const plain = String(row.plain || '').trim();
          if (plain) return `${index + 1}. ${plain}`;
          const procedure = String(row.procedure || 'step').replace(/_/g, ' ');
          return `${index + 1}. ${procedure}`;
        })
        .filter(Boolean);
      text = lines.join('\n');
    }
  }
  return guardUserText(text);
}

export function AgentThreadColumn({
  thread,
  placeholder,
  projectHref,
  panel = false,
  emptyTitle = 'Ask about the open file',
  emptyDescription = 'Questions here stay in the same chat as Chat and Tables.',
  emptySuggestions = [],
  recipes,
  starters,
  onRecipePick,
}: {
  thread: AgentThreadState;
  placeholder: string;
  projectHref: string;
  panel?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptySuggestions?: string[];
  /** The team's saved recipes: they fill the recipe menu in the chat box. */
  recipes?: Parameters<typeof composerRecipeOptions>[0];
  /** Instruction-only starters that are not yet saved (shown until Add). */
  starters?: Parameters<typeof composerRecipeOptions>[1];
  /** Optional pick handler (adds a starter before selecting it). */
  onRecipePick?: (recipeId: string | null) => void;
}) {
  const router = useRouter();
  const [stepsOpen, setStepsOpen] = useState(true);
  const [tableCheckOpen, setTableCheckOpen] = useState(false);
  const meQuery = useMe(Boolean(thread.projectId));
  const membersQuery = useProjectMembers(thread.projectId || null);
  const userId = meQuery.data?.user_id || meQuery.data?.user?.id || '';
  const myRole = (membersQuery.data || []).find(member => member.user_id === userId)?.role;
  const asker = myRole === 'asker';
  // TEN-205 C3: Can ask stays in Ask — no Plan/Agent switch and no Approve write card.
  useEffect(() => {
    if (asker && thread.mode !== 'ask') thread.setMode('ask');
  }, [asker, thread.mode, thread.setMode]);
  // Load saved audiences for asker chips and for Paper 14a standout compare labels.
  const audiencesQuery = useDatasetAudiences(thread.datasetId || null);
  const audiences = (audiencesQuery.data?.audiences || [])
    .map(item => ({
      name: String(item.name || '').trim(),
      label: String(item.label || item.name || '').trim(),
      description: String(item.description || '').trim(),
      filter:
        item.filter && typeof item.filter === 'object'
          ? (item.filter as Record<string, unknown>)
          : undefined,
    }))
    .filter(item => item.label);
  const [comparedStandout, setComparedStandout] = useState<StandoutPanelData | null>(null);
  const standoutTurn = `${thread.resultView.standout?.audience_label || ''}|${thread.resultView.standout?.lead || ''}`;
  useEffect(() => {
    setComparedStandout(null);
  }, [standoutTurn]);
  const shownStandout = comparedStandout || thread.resultView.standout;
  const standoutAudience = standoutAudienceForFollowUp(shownStandout);
  const standoutCompareAudience = pickStandoutCompareAudience(
    standoutAudience,
    audiences.map(item => item.label)
  );
  const standoutCompareSaved = audiences.find(item => item.label === standoutCompareAudience);
  const tableQueryClient = useQueryClient();
  const sendStandoutProfileSlide = () => {
    // TEN-269 C6: typed standout body → datasets API (fills Report + Overview).
    // Do not rely on chat phrase matching for the Paper 14a button.
    const datasetId = String(thread.datasetId || '').trim();
    const standout = shownStandout;
    if (!datasetId || !standout) {
      thread.setStatus('Run standout stats first, then use Send to profile slide.');
      return;
    }
    thread.setStatus('Sending profile slide to the deck…');
    void flowJson<{
      ok?: boolean;
      answer_markdown?: string;
      where?: string;
      page_title?: string;
      message?: string;
    }>(`/datasets/${datasetId}/standout/profile-slide`, {
      method: 'POST',
      body: JSON.stringify(standoutProfileSlideRequestBody(standout, standoutAudience)),
    })
      .then(result => {
        const note =
          String(result.answer_markdown || result.where || '').trim() ||
          `Added a profile slide for ${standoutAudience} to Report → Slides.`;
        thread.setStatus(note);
        void invalidateAfterAgentTurn(tableQueryClient, {
          projectId: thread.projectId || null,
          datasetId,
          toolsRan: true,
        });
        if (thread.projectId) {
          void tableQueryClient.invalidateQueries({
            queryKey: projectQueryKeys.overview(thread.projectId, datasetId),
          });
        }
      })
      .catch(() => {
        // Fallback: chat follow-up (session standout book) if the API is unreachable.
        thread.send(standoutAddProfileSlidePrompt(standoutAudience));
      });
  };
  const sendStandoutCompare = () => {
    const datasetId = String(thread.datasetId || '').trim();
    const body = shownStandout
      ? standoutCompareRequestBody(shownStandout, standoutCompareSaved)
      : null;
    if (!datasetId || !body) {
      thread.setStatus('This card has no audience filter, so the comparison was not run.');
      return;
    }
    thread.setStatus(`Comparing ${standoutAudience} with ${standoutCompareAudience}…`);
    void runDatasetAnalysis(datasetId, 'standout_stats', body)
      .then(envelope => {
        const record =
          envelope.result && typeof envelope.result === 'object'
            ? (envelope.result as Record<string, unknown>)
            : (envelope as unknown as Record<string, unknown>);
        const panel = resultViewFromToolResults([
          { procedure: 'standout_stats', result: record },
        ]).standout;
        if (!panel) {
          thread.setStatus('The comparison did not return standout stats.');
          return;
        }
        setComparedStandout(panel);
        thread.setStatus(String(panel.lead || '').trim());
      })
      .catch(error => {
        thread.setStatus(error instanceof Error ? error.message : 'The comparison did not finish.');
      });
  };
  const notInData =
    asker &&
    Boolean(thread.answer) &&
    (!thread.plan || thread.approving) &&
    answerIsNotInData(thread.answer);
  const reportPins = useProjectPins(
    thread.projectId || '',
    thread.datasetId ? [thread.datasetId] : []
  );
  const inReport = Boolean(
    thread.runIds[0] && reportPins.some(pin => pin.runId === thread.runIds[0])
  );
  // The owner opening a chat an asker flagged is the review, so its marker goes.
  const openSessionId = thread.openSessionId;
  const openedFlagged = Boolean(
    openSessionId &&
    thread.sessions?.find(session => session.session_id === openSessionId)?.check_requested
  );
  useEffect(() => {
    const projectId = thread.projectId;
    // Wait until who is looking is known. Only the owner or an editor reviews a flagged chat.
    if (!openedFlagged || !openSessionId || !projectId || !userId || !membersQuery.data) return;
    if (myRole === 'asker' || myRole === 'viewer') return;
    void flowJson(`/api/projects/${projectId}/sessions/${openSessionId}/check-seen`, {
      method: 'POST',
      body: '{}',
    })
      .then(() => {
        tableQueryClient.setQueryData(
          projectQueryKeys.sessions(projectId),
          (rows: AgentChatSession[] | undefined) =>
            (rows || []).map(row =>
              row.session_id === openSessionId
                ? { ...row, check_requested: false, check_requested_by: undefined }
                : row
            )
        );
      })
      .catch(() => undefined);
  }, [
    openedFlagged,
    openSessionId,
    thread.projectId,
    userId,
    myRole,
    membersQuery.data,
    tableQueryClient,
  ]);
  const saveTable = () => {
    if (!thread.datasetId) return;
    void import('@/components/flow/survey-screens').then(({ tableBodyFromAgentRun }) => {
      const request = tableBodyFromAgentRun(thread.turn?.tool_results);
      if (!request || !thread.datasetId) {
        thread.setStatus('This result is not a table that can be saved.');
        return;
      }
      void flowJson(`/datasets/${thread.datasetId}/tables`, {
        method: 'POST',
        body: JSON.stringify(request),
      })
        .then(() => {
          void invalidateAfterAgentTurn(tableQueryClient, {
            projectId: thread.projectId,
            datasetId: thread.datasetId,
            toolsRan: true,
          });
          thread.setStatus('Saved to Tables.');
        })
        .catch(() => thread.setStatus('That table could not be saved.'));
    });
  };
  const liveChanges = chatTurnChangesFromToolResults(thread.toolResults);
  const showLiveChanges = liveChanges.length > 0 && Boolean(thread.projectId) && !thread.plan;

  const askerWriteRefusal = asker && answerIsAskerWriteRefusal(thread.answer);
  const askerAnswerReady =
    asker &&
    Boolean(thread.answer) &&
    (!thread.plan || thread.approving) &&
    !notInData &&
    !askerWriteRefusal;
  // Can ask answer actions (Paper 10i). Nothing here changes the project.
  // Write refusals stay as plain text — no greyed Download slide / Copy table.
  const askerActions = askerAnswerReady ? (
    <AskerAnswerActions
      answer={thread.answer}
      lead={thread.lead || thread.takeaway}
      footnote={thread.footnote}
      tables={thread.structuredTables}
      runId={thread.runIds[0]}
      projectId={thread.projectId || undefined}
      sessionId={openSessionId}
      alreadyAsked={openedFlagged}
      onAsked={() => {
        const projectId = thread.projectId;
        if (!projectId || !openSessionId) return;
        tableQueryClient.setQueryData(
          projectQueryKeys.sessions(projectId),
          (rows: AgentChatSession[] | undefined) =>
            (rows || []).map(row =>
              row.session_id === openSessionId ? { ...row, check_requested: true } : row
            )
        );
      }}
      facts={[
        [
          'Audience',
          thread.resultView.audienceDefinition ||
            thread.resultView.audience ||
            thread.resultView.filter ||
            '',
        ],
        ['Base', thread.resultView.base || thread.resultView.baseDetail || ''],
        ['Weight', thread.resultView.weight || ''],
        ['Wave', thread.resultView.wave || ''],
        ['Source', thread.resultView.source || ''],
        ['Test', thread.resultView.test || ''],
      ]}
      setStatus={thread.setStatus}
    />
  ) : null;

  const mainBody = (
    <>
      <div className="chat-scroll">
        {!thread.showThread && panel ? (
          emptySuggestions.length ? (
            <div className="tables-agent-empty" data-testid="tables-agent-empty">
              <p className="tables-agent-empty-title">{emptyTitle}</p>
              <p className="tables-agent-empty-copy">{emptyDescription}</p>
              <div className="tables-agent-empty-suggestions">
                {emptySuggestions.map(prompt => (
                  <Button
                    key={prompt}
                    className="tables-agent-empty-chip"
                    type="button"
                    onClick={() => thread.send(prompt)}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <Empty className="min-h-[280px] border-0 bg-transparent">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageSquare />
                </EmptyMedia>
                <EmptyTitle className="text-sm">{emptyTitle}</EmptyTitle>
                <EmptyDescription>{emptyDescription}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )
        ) : null}
        {thread.past.map((item, index) => {
          // Keep slim/history lineage fields (derived/parent ids, procedure, weight label).
          const pastChanges = chatTurnChangesFromToolResults(
            item.toolResults as AgentLoopToolResult[] | undefined
          );
          return (
            <div key={`${index}-${item.user.slice(0, 24)}`}>
              <div className="chat-bubble">
                {item.user}
                {item.note ? <div className="flow-muted">{item.note}</div> : null}
              </div>
              <SentWithLine
                labels={[...(item.sentWith || []), ...recipeSentLabels(recipes, item.recipeId)]}
              />
              <ThreadResult
                results={item.toolResults}
                answer={item.answer}
                columns={thread.columnLabels}
                projectId={thread.projectId}
              />
              {pastChanges.length && thread.projectId ? (
                <ChatTurnChangesPanel
                  projectId={thread.projectId}
                  changes={pastChanges}
                  responsesHref={`${projectHref}/responses`}
                  disabled={thread.runBusy || turnIsOpen(thread.status)}
                  onRestored={() => thread.setStatus(DATASET_VERSION_RESTORED_NOTE)}
                />
              ) : null}
            </div>
          );
        })}
        {thread.sent ? (
          <div className="chat-bubble">
            {thread.sent}
            {thread.attachedNote ? <div className="flow-muted">{thread.attachedNote}</div> : null}
          </div>
        ) : null}
        {thread.sent ? (
          <SentWithLine
            labels={[
              ...thread.sentContext.labels,
              ...recipeSentLabels(recipes, thread.sentContext.recipeId),
            ]}
          />
        ) : null}
        {thread.steps.length > 0 ? (
          <div className="chat-steps">
            <Button
              className="chat-steps-head"
              type="button"
              aria-expanded={stepsOpen}
              onClick={() => setStepsOpen(current => !current)}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2.5 6.5l2.2 2.2L9.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {summarizeChatSteps(thread.steps)}
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path
                  d={stepsOpen ? 'M3 4l2 2 2-2' : 'M4 3l2 2-2 2'}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>
            {stepsOpen ? (
              <div className="chat-steps-list">
                {thread.steps.map((step, index) => (
                  <div key={stepRowKey(index, step)}>{step}</div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {thread.plan && !asker ? (
          <div className="chat-plan">
            <strong>{thread.approving ? 'Approved · Plan' : 'Waiting for approval · Plan'}</strong>
            <FlowMarkdown>
              {planCopy(thread.plan.answer_markdown || '', thread.plan.pending_approvals)}
            </FlowMarkdown>
            {thread.approving ? null : (
              <div className="flow-row">
                <Button className="flow-btn primary" type="button" onClick={thread.approve}>
                  Approve
                </Button>
                <Button className="flow-btn" type="button" onClick={() => thread.setPlan(null)}>
                  Edit plan
                </Button>
              </div>
            )}
          </div>
        ) : null}
        {(() => {
          const pendingScan = isAnalysisPending(thread.toolResults);
          const deckPending = clientDeckStillPending({
            tool_results: thread.toolResults,
          } as AgentLoopResponse);
          const ended =
            String(thread.answer || '').trim() === RUN_TOOK_TOO_LONG_ANSWER
              ? RUN_TOOK_TOO_LONG_ANSWER
              : '';
          const failure = analysisFailureMessage(thread.toolResults) || ended;
          // Paper 14b: Building card only while the scan is still open. Once the
          // standout card or a finished lead is on screen, drop the progress block.
          const answerLanded = Boolean(
            thread.resultView.standout ||
            (thread.lead && /x the average|× the average/i.test(thread.lead))
          );
          if ((pendingScan || deckPending) && !answerLanded && !thread.plan) {
            const kind = pendingAnalysisKind(thread.toolResults);
            const deckProgress = analysisProgressMessage(thread.toolResults);
            const lines = thread.steps.length
              ? thread.steps
              : deckPending
                ? [deckProgress || 'Building the deck']
                : ['Building standout stats', 'Scanning questions across the file'];
            return (
              <BuildingTableCard
                lines={lines}
                isStreaming={thread.runBusy || pendingScan || deckPending}
                progress={deckProgress}
                kind={deckPending ? 'deck' : kind === 'standout' ? 'standout' : 'table'}
              />
            );
          }
          if (failure && !thread.resultView.standout && !thread.plan) {
            return (
              <div
                className="chat-analysis-failed"
                data-testid="analysis-failure-card"
                role="alert"
              >
                <p>{failure}</p>
                <Button
                  className="flow-btn primary"
                  type="button"
                  disabled={!thread.sent || thread.runBusy}
                  onClick={() => thread.send(thread.sent)}
                >
                  Retry
                </Button>
              </div>
            );
          }
          return null;
        })()}
        {(() => {
          const failure = analysisFailureMessage(thread.toolResults);
          const failureCard =
            Boolean(failure) &&
            !thread.resultView.standout &&
            !thread.plan &&
            !isAnalysisPending(thread.toolResults);
          const proseRepeatsFailure =
            failureCard &&
            [thread.prose, thread.lead, thread.answer]
              .map(text => String(text || '').trim())
              .some(text => text && text === failure.trim());
          const showAnswer =
            (thread.answer ||
              thread.structuredTables.length ||
              thread.resultCharts.length ||
              thread.resultView.duplication ||
              thread.resultView.standout ||
              thread.resultView.qualMixed ||
              thread.resultView.qualGroupComparison ||
              thread.resultView.qualVerify ||
              thread.lead) &&
            (!thread.plan || thread.approving) &&
            !(
              proseRepeatsFailure &&
              !thread.structuredTables.length &&
              !thread.resultCharts.length &&
              !thread.resultView.duplication &&
              !thread.resultView.standout
            );
          return showAnswer;
        })() ? (
          notInData ? (
            <div className="asker-not-in-data" role="status">
              <p>
                <strong>Not in this data.</strong> {thread.answer}
              </p>
            </div>
          ) : thread.resultView.qualMixed ? (
            <QualMixedAnswer
              projectId={thread.projectId || undefined}
              payload={thread.resultView.qualMixed}
            />
          ) : thread.resultView.qualGroupComparison ? (
            <QualGroupComparison
              projectId={thread.projectId || undefined}
              payload={thread.resultView.qualGroupComparison}
            />
          ) : thread.resultView.qualVerify ? (
            <section className="qual-verify" data-testid="qual-verify">
              <p className="qual-group-comparison-lead">
                {String(thread.resultView.qualVerify.lead || '')}
              </p>
              <div className="qual-group-comparison-quotes-label">Supporting</div>
              <CheckedQuotes
                projectId={thread.projectId || undefined}
                quotes={(thread.resultView.qualVerify.supporting as ProvenanceQuote[]) || []}
                testId="qual-verify-supporting"
              />
              <div className="qual-group-comparison-quotes-label">Contradicting</div>
              <CheckedQuotes
                projectId={thread.projectId || undefined}
                quotes={(thread.resultView.qualVerify.contradicting as ProvenanceQuote[]) || []}
                testId="qual-verify-contradicting"
              />
            </section>
          ) : thread.structuredTables.length ||
            thread.resultCharts.length ||
            thread.resultView.duplication ||
            shownStandout ? (
            <AnalysisResult
              lead={shownStandout?.lead || thread.lead || thread.takeaway}
              tables={thread.structuredTables}
              charts={thread.resultCharts}
              footnote={thread.footnote}
              checks={thread.resultChecks}
              script={thread.resultView.script}
              pythonScript={thread.resultView.pythonScript}
              rCheck={thread.resultView.rCheck}
              rStatement={thread.resultView.rStatement}
              rReason={thread.resultView.rReason}
              runId={thread.runIds[0]}
              datasetId={thread.datasetId || undefined}
              projectId={thread.projectId || undefined}
              duplication={thread.resultView.duplication}
              standout={shownStandout}
              audience={thread.resultView.audience}
              metrics={thread.resultView.metrics}
              writeUp={thread.resultView.writeUp}
              onStandoutAddProfileSlide={shownStandout ? sendStandoutProfileSlide : undefined}
              onStandoutCompare={shownStandout ? sendStandoutCompare : undefined}
              standoutCompareAudienceLabel={standoutCompareAudience || undefined}
              askOnly={asker}
            />
          ) : thread.prose || (thread.lead && !isClientStub(thread.lead.trim())) ? (
            thread.prose ? (
              <FlowMarkdown className="chat-prose">{thread.prose}</FlowMarkdown>
            ) : (
              <AnalysisResult
                lead={thread.lead}
                tables={[]}
                footnote={thread.footnote}
                checks={thread.resultChecks}
                runId={thread.runIds[0]}
                datasetId={thread.datasetId || undefined}
                projectId={thread.projectId || undefined}
                audience={thread.resultView.audience}
              />
            )
          ) : null
        ) : null}
        {(thread.answer ||
          thread.resultView.qualMixed ||
          thread.resultView.qualGroupComparison ||
          thread.resultView.qualVerify) &&
        (!thread.plan || thread.approving) ? (
          <ChatTurnExtras results={thread.toolResults} projectId={thread.projectId} />
        ) : null}
        <SharedChatEvidence projectId={thread.projectId} />
        {thread.clarificationOptions.length &&
        !turnIsOpen(thread.status) &&
        // TEN-205 C3: Can ask never sees Plan/Agent mode-switch chips (incl. Plan/Agent).
        !(asker && clarificationOffersAskerModeSwitch(thread.clarificationOptions)) ? (
          <div className="chat-clarify-options" role="group" aria-label="Answer options">
            {thread.clarificationOptions.map(option => (
              <Button
                key={option}
                className="chat-next-step"
                type="button"
                disabled={thread.runBusy}
                onClick={() => thread.send(option)}
              >
                {option}
              </Button>
            ))}
          </div>
        ) : null}
        {askerActions}
        {showLiveChanges ? (
          <ChatTurnChangesPanel
            projectId={thread.projectId}
            changes={liveChanges}
            responsesHref={`${projectHref}/responses`}
            disabled={thread.runBusy || turnIsOpen(thread.status)}
            onRestored={() => thread.setStatus(DATASET_VERSION_RESTORED_NOTE)}
          />
        ) : null}
        {thread.outputReady ? (
          <div className="chat-result">
            {thread.clientDeck ? (
              <Link
                className="chat-result-top"
                href={clientDeckReportHref(projectHref)}
                aria-label={`Open in Report: ${thread.title}`}
              >
                <span className="chat-result-icon" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 14 14">
                    <path
                      d="M3 11V7M6 11V4M9 11V6M12 11V3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div>
                  <strong>{thread.title}</strong>
                  <div className="flow-muted">
                    {thread.clientDeckSummary?.slideCount
                      ? `Done · ${thread.clientDeckSummary.slideCount} slides`
                      : `${thread.kind} · Output`}
                  </div>
                </div>
              </Link>
            ) : (
              <Button
                type="button"
                className="chat-result-top"
                aria-pressed={thread.panelOpen}
                aria-label={
                  thread.panelOpen ? `${thread.title}, output open` : `Show output: ${thread.title}`
                }
                onClick={() => thread.setPanelOpen(true)}
              >
                <span className="chat-result-icon" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 14 14">
                    <path
                      d="M3 11V7M6 11V4M9 11V6M12 11V3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div>
                  <strong>{thread.title}</strong>
                  <div className="flow-muted">{thread.kind} · Output</div>
                </div>
                {thread.panelOpen ? <span className="chat-viewing">Viewing</span> : null}
              </Button>
            )}
            {thread.clientDeck && thread.clientDeckSummary?.preview?.length ? (
              <ul className="chat-deck-preview" aria-label="Executive summary preview">
                {thread.clientDeckSummary.preview.map(bullet => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
            <div className="chat-result-actions">
              {thread.clientDeck ? (
                <>
                  <Link className="flow-btn primary" href={clientDeckReportHref(projectHref)}>
                    Open in Report
                  </Link>
                  {thread.downloads[0] || thread.clientDeckSummary?.canDownload ? (
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => {
                        if (thread.downloads[0]) {
                          void openSignedDownload(thread.downloads[0]);
                          return;
                        }
                        if (!thread.datasetId) return;
                        thread.setStatus('Downloading PowerPoint…');
                        void import('@/lib/client-deck-job')
                          .then(({ exportClientDeckAgain }) =>
                            exportClientDeckAgain(thread.datasetId!, thread.turn?.tool_results, {
                              onProgress: message => thread.setStatus(message),
                            })
                          )
                          .then(() => thread.setStatus('PowerPoint downloaded.'))
                          .catch(() =>
                            thread.setStatus('That PowerPoint could not be downloaded.')
                          );
                      }}
                    >
                      Download .pptx
                    </Button>
                  ) : null}
                  {asker || !thread.datasetId ? null : (
                    <Button
                      className="flow-btn"
                      type="button"
                      disabled={turnIsOpen(thread.status)}
                      onClick={() => {
                        if (!thread.datasetId) return;
                        thread.setStatus('Exporting PowerPoint…');
                        void import('@/lib/client-deck-job')
                          .then(({ exportClientDeckAgain }) =>
                            exportClientDeckAgain(thread.datasetId!, thread.turn?.tool_results, {
                              onProgress: message => thread.setStatus(message),
                            })
                          )
                          .then(() => thread.setStatus('PowerPoint downloaded.'))
                          .catch(() =>
                            thread.setStatus('That PowerPoint could not be exported again.')
                          );
                      }}
                    >
                      Export again
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {asker ? (
                    <Button
                      className="flow-btn primary"
                      type="button"
                      onClick={() => thread.setPanelOpen(true)}
                    >
                      Open as table
                    </Button>
                  ) : (
                    <Link
                      className="flow-btn primary"
                      href={
                        inReport
                          ? analysisSlideHref(projectHref, thread.runIds[0])
                          : analysisReportHref(projectHref, thread.runIds[0])
                      }
                    >
                      {inReport ? 'Open in report' : 'Open'}
                    </Link>
                  )}
                  {asker ? null : (
                    <>
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={!thread.runIds[0] || !thread.datasetId || inReport}
                        onClick={() => {
                          if (!thread.runIds[0] || !thread.datasetId || !thread.projectId) return;
                          const runId = thread.runIds[0];
                          const datasetId = thread.datasetId;
                          const projectId = thread.projectId;
                          void (async () => {
                            const { fetchAnalysisRun } = await import('@/lib/analysis-runs');
                            const { enrichPinFromRunDocument, runDocument } =
                              await import('@/components/flow/run-document');
                            let pin = {
                              id: `pin-${runId}`,
                              runId,
                              datasetId,
                              headline: (thread.lead || thread.title || '').trim() || thread.title,
                              support: thread.takeaway,
                              citation: thread.kind,
                              afterId: '',
                              deck: true,
                              topline: true,
                              keepLive: true,
                            };
                            const run = await fetchAnalysisRun(runId);
                            if (run) {
                              const enriched = enrichPinFromRunDocument(
                                pin,
                                runDocument({
                                  op: run.op,
                                  title: run.report?.meta?.title,
                                  report: run.report,
                                  result: run.result,
                                  created_at: run.created_at,
                                })
                              );
                              pin = { ...enriched, datasetId };
                            }
                            await savePin(projectId, datasetId, pin);
                            thread.setStatus('Added to the report.');
                            router.push(analysisSlideHref(projectHref, runId));
                          })().catch(() =>
                            thread.setStatus('That result could not be added to the report.')
                          );
                        }}
                      >
                        {inReport ? 'In report' : 'Add to report'}
                      </Button>
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={!thread.datasetId}
                        onClick={saveTable}
                      >
                        Save table
                      </Button>
                    </>
                  )}
                  {thread.downloads[0] ? (
                    <Button
                      className="flow-btn"
                      type="button"
                      onClick={() => void openSignedDownload(thread.downloads[0])}
                    >
                      Download {thread.downloads[0].filename}
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : null}
        {thread.turn?.table_check?.reports?.length ? (
          <div className="chat-result-actions">
            <Button
              className="flow-btn primary"
              type="button"
              onClick={() => setTableCheckOpen(true)}
            >
              Open the check
            </Button>
          </div>
        ) : null}
        {recipesUsedLines(thread.turn?.recipes_used).length && !turnIsOpen(thread.status) ? (
          <p className="chat-recipe-used" aria-label="Recipes used">
            {recipesUsedLines(thread.turn?.recipes_used).join(' · ')}
          </p>
        ) : null}
        {(() => {
          // TEN-295 C1: drop "Still working…" once the turn has an answer (runBusy false).
          const shownStatus = statusAfterReply(thread.status, { runBusy: thread.runBusy });
          if (!shownStatus) return null;
          if (
            shownStatus === 'Still working…' ||
            shownStatus === 'Thinking…' ||
            shownStatus === AGENT_LOOP_RETRYING_MESSAGE ||
            isHeartbeatStatus(shownStatus)
          ) {
            return <p className="flow-status">{shownStatus}</p>;
          }
          return <p className="flow-error">{shownStatus}</p>;
        })()}
        {thread.nextSteps.length && !turnIsOpen(thread.status) ? (
          <div className="chat-next-steps" aria-label="Suggested next steps">
            <div className="chat-next-steps-label">Next steps</div>
            <div className="chat-next-steps-chips">
              {thread.nextSteps.map(step => (
                <Button
                  key={step.n}
                  className="chat-next-step"
                  type="button"
                  disabled={thread.runBusy || turnIsOpen(thread.status)}
                  onClick={() => thread.send(step.prompt)}
                >
                  {step.n} · {step.label}
                </Button>
              ))}
            </div>
            <p className="chat-next-steps-hint">Type a number to run one.</p>
          </div>
        ) : null}
      </div>
      {thread.awayNote ? (
        <div className="chat-away-note" role="status">
          <span>Long run finished while you were away</span>
          <span className="chat-away-note-meta">· browser notification</span>
        </div>
      ) : null}
      {thread.qualChat && (thread.interviewCount || 0) > 0 ? (
        <ChatScopePicker
          projectId={thread.projectId || undefined}
          value={thread.chatScope}
          onChange={thread.setChatScope}
        />
      ) : null}
      {thread.qualChat ? (
        <QualSuggestedPrompts
          payload={
            thread.resultView.qualSuggestedPrompts as
              | { groups?: Array<{ name: string; prompts: string[] }> }
              | null
              | undefined
          }
          onPick={prompt => {
            thread.setQuestion(prompt);
            void thread.send(prompt);
          }}
        />
      ) : null}
      <FlowComposer
        layout="thread"
        value={thread.question}
        onChange={thread.setQuestion}
        onSend={thread.send}
        placeholder={placeholder}
        mode={asker ? 'ask' : thread.mode}
        onMode={thread.setMode}
        showModes={!asker}
        busy={thread.runBusy || turnIsOpen(thread.status) || thread.approving}
        columns={thread.columnNames}
        attachments={thread.attachments}
        onAttach={thread.attachFiles}
        onRemoveAttachment={filename =>
          thread.setAttachments(current => current.filter(item => item.filename !== filename))
        }
        attachError={thread.attachError}
        sentWith={[
          ...sentContextLabels(thread.datasetId ? rememberedFileName(thread.datasetId) : ''),
          ...recipeSentLabels(recipes, thread.recipePick),
        ]}
        dismissibleSentWith={
          thread.openOutputTitle
            ? [{ label: thread.openOutputTitle, onRemove: thread.dismissOpenOutput }]
            : undefined
        }
        recipePicker={
          asker
            ? null
            : {
                recipes: composerRecipeOptions(recipes, starters),
                selectedId: thread.recipePick,
                onChange: onRecipePick || thread.setRecipePick,
              }
        }
        modelChoice={
          !asker && hasModelChoice(thread.modelChoices)
            ? {
                choices: thread.modelChoices,
                model: thread.modelPick.model,
                effort: thread.modelPick.effort,
                onChange: thread.setModelPick,
              }
            : null
        }
      />
      <TableCheckDialog
        datasetId={thread.turn?.table_check?.dataset_id}
        datasetName={thread.turn?.table_check?.dataset_name}
        open={tableCheckOpen && Boolean(thread.turn?.table_check?.reports?.length)}
        onOpenChange={setTableCheckOpen}
        initialReports={thread.turn?.table_check?.reports}
      />
      {asker ? (
        <p className="asker-footnote flow-muted">
          Asking can&apos;t change the data. Edits, recodes and weights are hidden for this role.
        </p>
      ) : null}
    </>
  );

  return <div className={panel ? 'agent-thread-panel' : 'chat-column'}>{mainBody}</div>;
}

export function AgentThread({
  placeholder,
  projectHref,
  panel = true,
  emptyTitle,
  emptyDescription,
  emptySuggestions,
  ...options
}: AgentThreadOptions & {
  placeholder: string;
  projectHref: string;
  panel?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptySuggestions?: string[];
}) {
  const thread = useAgentThread(options);
  return (
    <AgentThreadColumn
      thread={thread}
      placeholder={placeholder}
      projectHref={projectHref}
      panel={panel}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptySuggestions={emptySuggestions}
    />
  );
}
