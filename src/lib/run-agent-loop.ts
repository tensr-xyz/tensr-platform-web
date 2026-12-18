import { ApiRequestError } from '@/lib/api-error';
import { streamAgentLoop } from '@/lib/stream-agent-loop';
import { chartFromAnalysisEnvelope } from '@/lib/agent-chart-from-dataset';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import type { AgentMode } from '@/stores/agent-mode-store';
import type { Tab } from '@/stores/tabs-store';
import type { TableCheckReport } from '@/lib/dataset-data-ops';
import { downloadsFromToolResults } from '@/lib/excel-download';
import { getDatasetIdFromTab } from '@/lib/workspace-dataset';
import type {
  ChatPendingAction,
  PlaybookProposedAction,
  PrepPlaybookStep,
} from '@/lib/chat-pending-action';
import type { ChatMessage } from '@/stores/chat-store';
import {
  lastFittedModelFromToolResults,
  stripLastFittedModelMarker,
} from '@/lib/agent-conversation-history';
import { EMPTY_TURN_ANSWER } from '@/components/flow/chat-output';

const RETRYABLE_AGENT_LOOP_STATUSES = new Set([500, 502, 503, 504]);
const AGENT_LOOP_MAX_ATTEMPTS = 5;
const AGENT_LOOP_RETRY_DELAYS_MS = [800, 1600, 2400, 3200];
export const AGENT_LOOP_RETRYING_MESSAGE = 'Tensr is restarting, retrying…';
export const AGENT_LOOP_UNREACHABLE_MESSAGE = "Couldn't reach Tensr, try again";

function isStreamEndedWithoutResult(error: unknown): boolean {
  return error instanceof Error && error.name === 'AgentStreamClosed';
}

function isRetryableAgentLoopError(error: unknown): boolean {
  if (isStreamEndedWithoutResult(error)) return true;
  if (!(error instanceof ApiRequestError)) return false;
  return RETRYABLE_AGENT_LOOP_STATUSES.has(error.status);
}

export type AgentLoopOpenDataset = {
  dataset_id: string;
  label?: string | null;
  filename?: string | null;
};

export type AgentLoopApprovedToolCall = {
  tool_call_id: string;
  name: string;
  args: Record<string, unknown>;
  rationale?: string;
  why_this_test?: string;
  confidence?: number;
  coverage_line?: string;
};

export type AgentLoopToolResult = {
  name: string;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
};

export type AgentLoopResponse = {
  status: 'ok' | 'clarification' | 'awaiting_approval' | 'error' | 'llm_unavailable' | string;
  mode: AgentMode;
  answer_markdown?: string;
  clarification_questions?: string[];
  pending_approvals?: AgentLoopApprovedToolCall[] | { batch: unknown; mac: string };
  pipeline?: boolean;
  approval_batch?: boolean;
  /** Imports created when the plan was proposed. Skip deletes these; approval reuses them. */
  staged_dataset_ids?: string[];
  pipeline_halted?: boolean;
  failed_step_index?: number;
  reapprove_pipeline?: boolean;
  tool_trace?: Array<Record<string, unknown>>;
  tool_results?: AgentLoopToolResult[];
  tools_available?: string[];
  confidence?: number;
  step_limit_reached?: boolean;
  approved_execution?: boolean;
  provenance?: Record<string, unknown>;
  /** Plain-English list of the steps that ran and what each found. */
  execution_summary?: string;
  /** Raw tool trace behind execution_summary (role, call ids); technical details only. */
  execution_trace?: string;
  /** Compact memory of this turn when tools ran. */
  turn_state?: Record<string, unknown>;
  /** Recipes the assistant followed this turn: the team house style and any recipe picked. */
  recipes_used?: Array<{ recipe_id: string; version?: number; name: string; role?: string }>;
  /** Next steps the server chose for this turn (e.g. clean-ups after a prep check). */
  next_steps?: Array<{ label?: string; prompt?: string }>;
  /** Short answers the assistant offers under a clarifying question; each sends itself as the reply. */
  clarification_options?: string[];
  session_id?: string;
  /** Attached decks, reports or table exports, checked against the open data (Paper 10b). */
  table_check?: {
    dataset_id: string;
    dataset_name?: string;
    reports: TableCheckReport[];
  };
};

export type AgentLoopAttachment = {
  filename: string;
  content_base64: string;
  role?: string | null;
};

export type RunAgentLoopParams = {
  message: string;
  mode: AgentMode;
  datasetId?: string | null;
  /** Study project for the chat; required for the one-time study-brief ask. */
  projectId?: string | null;
  openDatasets?: AgentLoopOpenDataset[];
  conversationHistory?: Array<{ role: string; content: string }>;
  glossary?: string | null;
  approvedToolCall?: AgentLoopApprovedToolCall | null;
  /** Full Plan-mode pipeline from a single approval. */
  approvedToolCalls?: AgentLoopApprovedToolCall[] | null;
  attachments?: AgentLoopAttachment[] | null;
  agentVersion?: 'v1' | 'v2';
  /** A saved recipe picked for this turn; its instructions guide the answer. */
  recipeId?: string | null;
  /** The academic style the person asked for or chose for the project; the assistant writes results in it. */
  outputStyle?: string | null;
  /** A model and effort picked for this turn; the server ignores unlisted values. */
  model?: string | null;
  effort?: string | null;
  /** The output open beside the chat. An empty object clears what an earlier turn sent. */
  openTableSpec?: Record<string, unknown> | null;
  /** Chat source picker on a stacked file (TEN-257): {column, values, side_by_side}. */
  sourceScope?: {
    column: string;
    values: string[];
    side_by_side: boolean;
  } | null;
  /** Qual chat scope from the picker (TEN-305): {segments, concepts}. */
  chatScope?: {
    segments?: string[];
    concepts?: string[];
  } | null;
  sessionId?: string | null;
  resume?: boolean;
  approvedBatch?: { batch: unknown; mac: string } | null;
  /** Internal hop count while a v2 turn returns status continuing. */
  resumeHops?: number;
  onProgress?: (progress: { type: string; step: string; message: string }) => void;
  onDelta?: (text: string) => void;
  onReplace?: (text: string) => void;
  onPreview?: (preview: {
    text?: string;
    tool_results?: AgentLoopResponse['tool_results'];
  }) => void;
  onSession?: (sessionId: string) => void;
  /** The saved session, when the stream has gone quiet or closed before a result. */
  recover?: () => Promise<AgentLoopResponse | null>;
  signal?: AbortSignal;
};

export function collectOpenDatasetsFromTabs(tabs: Tab[]): AgentLoopOpenDataset[] {
  const seen = new Set<string>();
  const out: AgentLoopOpenDataset[] = [];

  for (const tab of tabs) {
    const datasetId = getDatasetIdFromTab(tab);
    if (!datasetId || seen.has(datasetId)) continue;
    seen.add(datasetId);
    out.push({
      dataset_id: datasetId,
      label: tab.name,
      filename: tab.name,
    });
  }

  return out;
}

export function downloadLoopExcelExports(
  results: Array<Record<string, unknown>> | undefined
): void {
  if (typeof document === 'undefined' || !results?.length) return;
  for (const entry of results) {
    const encoded = entry.excel_base64;
    if (typeof encoded !== 'string' || !encoded) continue;
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = typeof entry.excel_filename === 'string' ? entry.excel_filename : 'banner.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
}

export async function runAgentLoop(params: RunAgentLoopParams): Promise<AgentLoopResponse> {
  let lastError: unknown;
  let liveSessionId = params.sessionId ?? null;
  // TEN-277: once the server has opened this turn (it sent the session event), the ask is
  // running or finished there. A retry after a 502/503/504 or a cut must resume that turn,
  // never send the ask again: a second send starts a second run of the same ask.
  let turnAccepted = false;

  for (let attempt = 0; attempt < AGENT_LOOP_MAX_ATTEMPTS; attempt++) {
    try {
      const response = await streamAgentLoop(
        {
          message: params.message,
          mode: params.mode,
          datasetId: params.datasetId ?? null,
          projectId: params.projectId ?? null,
          openDatasets: params.openDatasets ?? [],
          conversationHistory: params.conversationHistory ?? [],
          glossary: params.glossary ?? null,
          approvedToolCall: params.approvedToolCall ?? null,
          approvedToolCalls: params.approvedToolCalls ?? null,
          attachments: params.attachments ?? null,
          agentVersion: params.agentVersion,
          recipeId: params.recipeId ?? null,
          outputStyle: params.outputStyle ?? null,
          model: params.model ?? null,
          effort: params.effort ?? null,
          openTableSpec: params.openTableSpec ?? null,
          sourceScope: params.sourceScope ?? null,
          chatScope: params.chatScope ?? null,
          sessionId: liveSessionId,
          resume: params.resume || (turnAccepted && params.agentVersion === 'v2'),
          approvedBatch: params.approvedBatch,
          resumeHops: params.resumeHops,
        },
        {
          onProgress: params.onProgress,
          onDelta: params.onDelta,
          onReplace: params.onReplace,
          onPreview: params.onPreview,
          onSession: sessionId => {
            liveSessionId = sessionId;
            turnAccepted = true;
            params.onSession?.(sessionId);
          },
          recover: params.recover,
          signal: params.signal,
        }
      );
      const { resolvePendingClientDeckInResponse } = await import('@/lib/client-deck-job');
      return await resolvePendingClientDeckInResponse(response, {
        datasetId: params.datasetId,
        signal: params.signal,
        onProgress: (step, message) => params.onProgress?.({ type: 'progress', step, message }),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw error;
      }
      lastError = error;
      if (!isRetryableAgentLoopError(error) || attempt >= AGENT_LOOP_MAX_ATTEMPTS - 1) {
        if (isRetryableAgentLoopError(error)) {
          throw new ApiRequestError(503, AGENT_LOOP_UNREACHABLE_MESSAGE);
        }
        throw error;
      }
      params.onProgress?.({
        type: 'progress',
        step: 'retry',
        message: AGENT_LOOP_RETRYING_MESSAGE,
      });
      const wait =
        AGENT_LOOP_RETRY_DELAYS_MS[Math.min(attempt, AGENT_LOOP_RETRY_DELAYS_MS.length - 1)];
      await new Promise<void>(resolve => {
        window.setTimeout(resolve, wait);
      });
    }
  }

  throw lastError instanceof ApiRequestError
    ? lastError
    : new ApiRequestError(503, AGENT_LOOP_UNREACHABLE_MESSAGE);
}

/** What makes two charts the same drawing: kind, title, categories and figures. */
export function chartIdentity(chart: AnalysisReportChart): string {
  const record = chart as unknown as Record<string, unknown>;
  return JSON.stringify(
    ['kind', 'title', 'categories', 'values', 'series', 'groups', 'x_label', 'y_label'].map(
      key => record[key] ?? null
    )
  );
}

/** Drops a chart that repeats an earlier one (same kind, title, categories and figures). */
export function dedupeCharts(charts: AnalysisReportChart[]): AnalysisReportChart[] {
  const seen = new Set<string>();
  return charts.filter(chart => {
    const key = chartIdentity(chart);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function chartsFromToolResults(
  toolResults: AgentLoopToolResult[] | undefined
): AnalysisReportChart[] {
  if (!toolResults?.length) return [];

  const charts: AnalysisReportChart[] = [];
  for (const entry of toolResults) {
    const result = entry.result;
    if (!result) continue;

    if (Array.isArray(result.charts)) {
      for (const chart of result.charts) {
        if (chart && typeof chart === 'object') {
          charts.push(chart as AnalysisReportChart);
        }
      }
    }

    if (result.chart && typeof result.chart === 'object') {
      charts.push(result.chart as AnalysisReportChart);
    }

    const report =
      result.report && typeof result.report === 'object'
        ? (result.report as Record<string, unknown>)
        : null;
    if (report) {
      if (Array.isArray(report.charts)) {
        for (const chart of report.charts) {
          if (chart && typeof chart === 'object') {
            charts.push(chart as AnalysisReportChart);
          }
        }
      }
      if (report.chart && typeof report.chart === 'object') {
        charts.push(report.chart as AnalysisReportChart);
      }
    }

    if (entry.name === 'run_analysis' && result.result && typeof result.result === 'object') {
      const fromAnalysis = chartFromAnalysisEnvelope(result.result as Record<string, unknown>);
      if (fromAnalysis) charts.push(fromAnalysis);
    }
  }

  return dedupeCharts(charts);
}

function pendingActionFromPrepPlaybookResult(
  result: Record<string, unknown>,
  triggerMessage: string,
  datasetId: string
): ChatPendingAction | undefined {
  if (result.intent_kind !== 'playbook' && !result.step) return undefined;
  if (result.status === 'clean') return undefined;

  const proposed = result.proposed_action as PlaybookProposedAction | null | undefined;
  if (!proposed && result.status !== 'clean') {
    // Clean step with no mutation — caller may advance separately.
  }

  const step = String(result.step ?? 'missing_data') as PrepPlaybookStep;
  return {
    kind: 'prep_playbook',
    status: 'pending',
    step,
    stepIndex: Number(result.step_index ?? 0),
    totalSteps: Number(result.total_steps ?? 4),
    title: String(result.title ?? 'Data prep'),
    summaryText: String(result.summary ?? ''),
    proposedAction: proposed ?? null,
    datasetId,
    triggerMessage,
    logEntries: [],
    isLastStep: Boolean(result.is_last_step),
  };
}

function pendingActionFromDataEditResult(
  result: Record<string, unknown>
): ChatPendingAction | undefined {
  const proposed = result.proposed_action as PlaybookProposedAction | undefined;
  if (!proposed) {
    if (result.requires_confirm && result.filters) {
      return {
        kind: 'data_action',
        status: 'pending',
        action: {
          actionType: String(result.action_type ?? 'filter_apply'),
          spec: (result.action_spec as Record<string, unknown>) ?? {},
          rationale: result.answer_markdown ? String(result.answer_markdown) : undefined,
        },
      };
    }
    return undefined;
  }

  return {
    kind: 'proposed_action',
    status: 'pending',
    title: String(result.operation ?? 'Dataset change'),
    summaryText: result.answer_markdown ? String(result.answer_markdown) : undefined,
    proposedAction: proposed,
    coverageLine: typeof result.coverage_line === 'string' ? result.coverage_line : undefined,
  };
}

export type DeriveLoopMessageContext = {
  triggerMessage: string;
  datasetId: string | null;
  attachments?: AgentLoopAttachment[] | null;
};

/** Map an agent-loop API response to chat message fields + optional pending action. */
const COMPLETED_LOOP_STATUSES = new Set(['ok', 'clarification', 'awaiting_approval']);

/**
 * Error text when an approved run comes back without completing, else null.
 * The approval card shows it; the Plan text in the message stays as it was.
 */
export function approvedRunFailureMessage(response: AgentLoopResponse): string | null {
  // A halted pipeline arrives as status "clarification" but the approved run failed.
  if (COMPLETED_LOOP_STATUSES.has(response.status) && !response.pipeline_halted) return null;
  return (
    stripLastFittedModelMarker(response.answer_markdown?.trim() || '') ||
    'The run did not complete.'
  );
}

/** The card already prints this sentence. The bubble should not print it again. */
export function approvalTextAlreadyOnCard(content: string, rationale?: string | null): boolean {
  const norm = (value: string) => value.replace(/\s+/g, ' ').trim();
  const body = norm(content);
  const card = norm(rationale || '');
  return Boolean(body && card && body === card);
}

function signedV2Batch(
  pending: AgentLoopResponse['pending_approvals']
): { batch: unknown; mac: string } | null {
  if (!pending || Array.isArray(pending)) return null;
  if (typeof pending.mac !== 'string' || !pending.batch) return null;
  return { batch: pending.batch, mac: pending.mac };
}

export function deriveMessageUpdateFromLoopResponse(
  response: AgentLoopResponse,
  context: DeriveLoopMessageContext
): Partial<Omit<ChatMessage, 'id'>> {
  const answer =
    stripLastFittedModelMarker(response.answer_markdown?.trim() || '') || EMPTY_TURN_ANSWER;
  const charts = chartsFromToolResults(response.tool_results);
  const lastFittedModel = lastFittedModelFromToolResults(response.tool_results);

  if (response.status === 'clarification') {
    const questions = response.clarification_questions?.filter(Boolean) ?? [];
    // Avoid duplicating the same sentence when answer_markdown already is the question.
    const answerNorm = answer.replace(/\s+/g, ' ').trim().toLowerCase();
    const uniqueQuestions = questions.filter(q => {
      const qn = q.replace(/\s+/g, ' ').trim().toLowerCase();
      return qn && qn !== answerNorm && !answerNorm.includes(qn);
    });
    const questionBlock =
      uniqueQuestions.length > 0 ? `\n\n${uniqueQuestions.map(q => `- ${q}`).join('\n')}` : '';
    return {
      content: `${answer}${questionBlock}`.trim(),
      charts: charts.length ? charts : undefined,
      isStreaming: false,
      thinkingLines: undefined,
      lastFittedModel,
      turnState: response.turn_state,
    };
  }

  if (response.status === 'awaiting_approval') {
    const signed = signedV2Batch(response.pending_approvals);
    if (signed) {
      return {
        content: '',
        isStreaming: false,
        thinkingLines: undefined,
        lastFittedModel,
        turnState: response.turn_state,
        pendingAction: {
          kind: 'agent_tool_approval',
          status: 'pending',
          toolCallId: 'v2-batch',
          name: 'run_operations',
          args: {},
          rationale: answer,
          triggerMessage: context.triggerMessage,
          attachments: context.attachments ?? undefined,
          approvedBatch: signed,
        },
      };
    }
    const approvals = Array.isArray(response.pending_approvals) ? response.pending_approvals : [];
    const primary = approvals[0];
    if (primary) {
      return {
        content: answer,
        isStreaming: false,
        thinkingLines: undefined,
        lastFittedModel,
        turnState: response.turn_state,
        pendingAction: {
          kind: 'agent_tool_approval',
          status: 'pending',
          toolCallId: primary.tool_call_id,
          name: primary.name,
          args: primary.args,
          rationale: primary.rationale,
          whyThisTest: primary.why_this_test,
          triggerMessage: context.triggerMessage,
          attachments: context.attachments ?? undefined,
          stagedDatasetIds: response.staged_dataset_ids,
          coverageLine: primary.coverage_line,
          pipelineSteps: approvals.length > 1 ? approvals : undefined,
        },
      };
    }
  }

  let pendingAction: ChatPendingAction | undefined;

  for (const entry of response.tool_results ?? []) {
    const result = entry.result;
    if (!result) continue;

    if (entry.name === 'start_prep_playbook' && context.datasetId) {
      const dsId = String(result.dataset_id ?? entry.args?.dataset_id ?? context.datasetId);
      pendingAction =
        pendingActionFromPrepPlaybookResult(result, context.triggerMessage, dsId) ?? pendingAction;
    }

    if (entry.name === 'data_edit') {
      pendingAction = pendingActionFromDataEditResult(result) ?? pendingAction;
    }
  }

  const fileDownloads = downloadsFromToolResults(
    response.tool_results as Array<Record<string, unknown>> | undefined
  );
  return {
    content: answer,
    charts: charts.length ? charts : undefined,
    isStreaming: false,
    thinkingLines: undefined,
    lastFittedModel,
    turnState: response.turn_state,
    pendingAction,
    fileDownloads: fileDownloads.length ? fileDownloads : undefined,
  };
}
