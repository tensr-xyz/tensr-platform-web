import posthog from 'posthog-js';
import { captureProductEvent } from '@/lib/product-analytics';
import { getStytchBearerForTensrApi, getTensrApiHeaders } from '@/utils/auth';
import { tensrApiUrl } from '@/lib/tensr-api-url';
import { ApiRequestError } from '@/lib/api-error';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import type { AgentLoopResponse, RunAgentLoopParams } from '@/lib/run-agent-loop';
import {
  CONTINUING_TURN_ANSWER,
  EMPTY_TURN_ANSWER,
  UNFINISHED_TURN_ANSWER,
  isDeferredResultProse,
  isToolsRanDenial,
  readableTurnAnswer,
} from '@/components/flow/chat-output';
import { isColdStartStatus } from '@/lib/cold-start-fetch';

/** Match API `_RESUME_HOP_LIMIT` — banners often need more than three polls (TEN-192). */
const RESUME_HOP_LIMIT = 8;

export type AgentLoopStreamProgress = {
  type: string;
  step: string;
  message: string;
};

export type AgentLoopStreamHandlers = {
  /** Called synchronously per event and never awaited, so a slow render cannot hold the reader. */
  onProgress?: (progress: AgentLoopStreamProgress) => void;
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
  /** Wait between reads of the saved session once the hops run out. Tests shorten it. */
  savedPollMs?: number;
};

/** How long a quiet stream waits before the saved session is read. */
export const STREAM_QUIET_MS = 8_000;

/**
 * When the stream and every resume hop are spent but the server may still be writing the turn
 * (a run keeps going after the stream closes), read the saved session this often, this many times.
 */
export const SAVED_TURN_POLL_MS = 5_000;
export const SAVED_TURN_POLL_TRIES = 12;

function readDistinctId(): string | undefined {
  try {
    const id = posthog.get_distinct_id?.();
    return typeof id === 'string' && id ? id : undefined;
  } catch {
    return undefined;
  }
}

function captureStreamStatus(
  status: number,
  sessionId: string | null | undefined,
  distinctId: string | undefined
) {
  if (status < 400) return;
  const properties = {
    where: 'agent_stream',
    status,
    http_status: status,
    analysis_type: null,
    error_message: `agent stream ${status}`.slice(0, 200),
    session_id: sessionId ?? null,
    distinct_id: distinctId ?? null,
  };
  captureProductEvent('analysis_failed', properties);
  captureProductEvent('stream_error', properties);
  try {
    posthog.captureException(new Error(`agent stream ${status}`), properties);
  } catch {
    // A failed capture must not hide the stream error.
  }
}

function processSseLine(
  line: string,
  handlers: AgentLoopStreamHandlers,
  acc: {
    result: AgentLoopResponse | null;
    timeout: AgentLoopResponse | null;
    draft: { text: string; status: string } | null;
    /** Session id from the SSE `session` event — needed when the hop cuts before a result. */
    sessionId?: string | null;
  }
) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return;
  const jsonStr = trimmed.slice(5).trim();
  if (!jsonStr) return;

  let payload: {
    type?: string;
    step?: string;
    name?: string;
    message?: string;
    text?: string;
    status?: string;
    replace?: boolean;
    tool_results?: AgentLoopResponse['tool_results'];
    response?: AgentLoopResponse;
    session_id?: string;
    answer_markdown?: string;
  };
  try {
    payload = JSON.parse(jsonStr);
  } catch {
    return;
  }

  if (payload.type === 'session' && payload.session_id) {
    acc.sessionId = payload.session_id;
    handlers.onSession?.(payload.session_id);
    return;
  }

  if (payload.type === 'preview') {
    handlers.onPreview?.({ text: payload.text, tool_results: payload.tool_results });
    if (payload.text) handlers.onReplace?.(payload.text);
    return;
  }

  if (payload.type === 'delta' && payload.text) {
    if (payload.replace) handlers.onReplace?.(payload.text);
    else handlers.onDelta?.(payload.text);
    return;
  }

  if (payload.type === 'tool') {
    const step = payload.name || payload.step || 'tool';
    const message = payload.message || `Running ${step.replace(/_/g, ' ')}`;
    handlers.onProgress?.({
      type: 'tool',
      step,
      message,
    });
    return;
  }

  if (
    payload.type === 'progress' ||
    payload.type === 'tool_start' ||
    payload.type === 'tool_result'
  ) {
    if (payload.message) {
      handlers.onProgress?.({
        type: payload.type,
        step: payload.step ?? 'progress',
        message: payload.message,
      });
    }
    return;
  }

  if (payload.type === 'error') {
    captureProductEvent('analysis_failed', {
      where: 'agent_stream',
      status: 'error',
      analysis_type: null,
      error_message: String(payload.message || 'Agent loop stream failed').slice(0, 200),
      message: payload.message || 'Agent loop stream failed',
    });
    captureProductEvent('stream_error', {
      where: 'agent_stream',
      message: payload.message || 'Agent loop stream failed',
    });
    const streamError = new Error(payload.message || 'Agent loop stream failed');
    streamError.name = 'AgentStreamError';
    throw streamError;
  }

  if (payload.type === 'timeout' && payload.response) {
    acc.timeout = payload.response;
    return;
  }

  if (payload.type === 'final') {
    acc.draft = {
      text: typeof payload.text === 'string' ? payload.text : '',
      status: typeof payload.status === 'string' ? payload.status : 'ok',
    };
    return;
  }

  if (payload.type === 'result') {
    if (payload.response) {
      acc.result = payload.response;
      return;
    }
    // Older synthetic gateway events put status on the event itself.
    if (typeof payload.status === 'string') {
      acc.result = {
        status: payload.status,
        mode: 'agent',
        session_id: payload.session_id,
        answer_markdown:
          typeof payload.answer_markdown === 'string'
            ? payload.answer_markdown
            : typeof payload.text === 'string'
              ? payload.text
              : '',
      };
    }
  }
}

/**
 * The reader failed (proxy cut, network drop) after the server had opened this turn. The run
 * keeps going there, so the turn is resumed. The server's own error event, a caller abort
 * and an HTTP error are not a cut stream.
 */
function connectionCutMidTurn(
  error: unknown,
  v2: boolean,
  sessionId: string | null | undefined,
  signal: AbortSignal | undefined
): boolean {
  if (!v2 || !sessionId || signal?.aborted) return false;
  if (!(error instanceof Error)) return false;
  if (error instanceof ApiRequestError) return false;
  return !['AgentStreamError', 'AbortError', 'TimeoutError'].includes(error.name);
}

function withVisibleAnswer(result: AgentLoopResponse): AgentLoopResponse {
  // TEN-242: salvage a lead from finished tool_results when the model call failed.
  const answer = readableTurnAnswer(
    result.status,
    result.answer_markdown || '',
    result.tool_results
  );
  const status =
    result.status === 'llm_unavailable' &&
    answer &&
    !/model call failed|this turn stopped/i.test(answer)
      ? 'ok'
      : result.status;
  if (answer === (result.answer_markdown || '') && status === result.status) return result;
  return { ...result, status, answer_markdown: answer };
}

async function readSavedTurn(handlers: AgentLoopStreamHandlers): Promise<AgentLoopResponse | null> {
  if (!handlers.recover) return null;
  try {
    return (await handlers.recover()) ?? null;
  } catch {
    return null;
  }
}

function pauseFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (ms <= 0) {
      resolve();
      return;
    }
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
}

/**
 * The turn the server saved, read after the stream and its resume hops gave up. The server
 * keeps a run alive after the client disconnects and stores the lead when it lands, so the
 * chat reads the session again instead of keeping "did not finish". Returns null when the
 * saved turn is still unfinished after every try.
 */
async function settledSavedTurn(
  handlers: AgentLoopStreamHandlers,
  tries: number
): Promise<AgentLoopResponse | null> {
  if (!handlers.recover) return null;
  const waitMs = handlers.savedPollMs ?? SAVED_TURN_POLL_MS;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (handlers.signal?.aborted) return null;
    const saved = await readSavedTurn(handlers);
    if (saved && saved.status !== 'continuing' && !isUnfinishedStreamStub(saved)) return saved;
    if (attempt < tries - 1) {
      handlers.onProgress?.({ type: 'progress', step: 'keepalive', message: 'Still working…' });
      await pauseFor(waitMs, handlers.signal);
    }
  }
  return null;
}

/** A result with no finished table whose text is only a stub the reader should not see. */
function endsOnStub(result: AgentLoopResponse): boolean {
  if (hasFinishedAnalysisResult(result)) return false;
  const answer = (result.answer_markdown || '').trim();
  if (!answer) return true;
  return (
    /the reply did not finish|still running|nothing has been reported yet/i.test(answer) ||
    /usable answer from the steps that ran|did not produce a usable answer/i.test(answer)
  );
}

function nextStreamRead(
  pending: Promise<ReadableStreamReadResult<Uint8Array>>,
  quietMs: number
): Promise<ReadableStreamReadResult<Uint8Array> | 'quiet'> {
  if (quietMs <= 0) return pending;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve('quiet'), quietMs);
    pending.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * POST /assistant/agent-loop/stream — SSE progress + final result envelope.
 */
export async function streamAgentLoop(
  params: RunAgentLoopParams,
  handlers: AgentLoopStreamHandlers = {}
): Promise<AgentLoopResponse> {
  const token = getStytchBearerForTensrApi();
  if (!token) {
    throw new Error('No authentication token found');
  }

  const v2 = params.agentVersion === 'v2';
  const distinctId = readDistinctId();
  const response = await fetch(
    tensrApiUrl(v2 ? '/assistant/agent-loop-v2/stream' : '/assistant/agent-loop/stream'),
    {
      method: 'POST',
      cache: 'no-store',
      headers: {
        ...getTensrApiHeaders(),
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
        ...(distinctId ? { 'X-Tensr-Distinct-Id': distinctId } : {}),
      },
      body: JSON.stringify(
        v2
          ? {
              message: params.resume ? '' : params.message,
              mode: params.mode,
              dataset_id: params.datasetId ?? null,
              project_id: params.projectId ?? null,
              session_id: params.sessionId ?? null,
              resume: Boolean(params.resume || params.approvedBatch),
              approved_batch: params.approvedBatch ?? null,
              attachments: params.attachments ?? null,
              approved_tool_call: params.approvedToolCall ?? null,
              approved_tool_calls: params.approvedToolCalls ?? null,
              recipe_id: params.recipeId ?? null,
              output_style: params.outputStyle ?? null,
              model: params.model ?? null,
              effort: params.effort ?? null,
              // A resume hop carries no new context, so it must not wipe the turn's own.
              open_table_spec: params.resume ? null : (params.openTableSpec ?? null),
              // TEN-257: chat source picker. Omit on bare resume so the turn keeps its scope;
              // approve / fresh asks send the current chips.
              ...(params.resume && !params.approvedBatch && !params.approvedToolCalls
                ? {}
                : {
                    source_scope: params.sourceScope ?? null,
                    scope: params.chatScope
                      ? {
                          segments: params.chatScope.segments ?? [],
                          concepts: params.chatScope.concepts ?? [],
                        }
                      : null,
                  }),
            }
          : {
              message: params.message,
              mode: params.mode,
              dataset_id: params.datasetId ?? null,
              open_datasets: params.openDatasets ?? [],
              conversation_history: params.conversationHistory ?? null,
              glossary: params.glossary ?? null,
              approved_tool_call: params.approvedToolCall ?? null,
              approved_tool_calls: params.approvedToolCalls ?? null,
              attachments: params.attachments ?? null,
            }
      ),
      signal: handlers.signal,
    }
  );

  const upstreamBusy = Number(response.headers?.get('X-Tensr-Upstream-Status') || 0);

  if (!response.ok) {
    const errorText = await response.text();
    captureStreamStatus(response.status, params.sessionId, distinctId);
    if (handleUnauthorizedResponse(response)) {
      throw new ApiRequestError(401, errorText);
    }
    throw new ApiRequestError(response.status, errorText);
  }

  if (!response.body) {
    throw new Error('Streaming not supported in this browser');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const acc: {
    result: AgentLoopResponse | null;
    timeout: AgentLoopResponse | null;
    draft: { text: string; status: string } | null;
    sessionId?: string | null;
  } = {
    result: null,
    timeout: null,
    draft: null,
    sessionId: params.sessionId ?? null,
  };

  try {
    let pending: Promise<ReadableStreamReadResult<Uint8Array>> | null = null;
    while (!acc.result) {
      if (!pending) pending = reader.read();
      const winner = await nextStreamRead(pending, handlers.recover ? STREAM_QUIET_MS : 0);
      if (winner === 'quiet') {
        // TEN-277: a mid-lookup / steps-only save is not finished — keep the hop
        // open for keepalives instead of cancelling on "did not finish".
        const saved = await readSavedTurn(handlers);
        if (saved && !isUnfinishedStreamStub(saved) && saved.status !== 'continuing') {
          acc.result = saved;
        }
        continue;
      }
      pending = null;
      if (winner.done) break;
      buffer += decoder.decode(winner.value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        processSseLine(line, handlers, acc);
        if (acc.result) break;
      }
    }

    if (!acc.result && buffer.trim()) {
      processSseLine(buffer, handlers, acc);
    }
    if (!acc.result) {
      const saved = await readSavedTurn(handlers);
      if (saved) acc.result = saved;
    }
  } catch (error) {
    const saved = await readSavedTurn(handlers);
    if (saved) {
      acc.result = saved;
    } else if (
      !connectionCutMidTurn(error, v2, acc.sessionId ?? params.sessionId, handlers.signal)
    ) {
      throw error;
    }
    // A connection cut after the server opened the turn leaves acc.result empty: the code
    // below turns that into "Still working…" and a resume of the same turn (TEN-277).
  } finally {
    if (acc.result) {
      try {
        void reader.cancel().catch(() => undefined);
      } catch {
        // Some readers do not implement cancel; releasing the lock is enough.
      }
    }
    reader.releaseLock();
  }

  if (acc.timeout) {
    throw new ApiRequestError(
      504,
      JSON.stringify({
        detail: {
          error: 'agent_loop_timeout',
          message: acc.timeout.answer_markdown || 'The AI service timed out.',
          status: 'timeout',
        },
      })
    );
  }

  if (acc.result?.status === 'timeout') {
    throw new ApiRequestError(
      504,
      JSON.stringify({
        detail: {
          error: 'agent_loop_timeout',
          message: acc.result.answer_markdown || 'The AI service timed out.',
          status: 'timeout',
        },
      })
    );
  }

  if (!acc.result && acc.draft) {
    acc.result = {
      status: acc.draft.status === 'continuing' ? 'ok' : acc.draft.status,
      mode: params.mode,
      answer_markdown: acc.draft.text,
    };
  }

  const liveSessionId = acc.sessionId || params.sessionId || acc.result?.session_id || undefined;

  // TEN-277: a soft "did not finish" envelope (or empty close) means the hop is
  // still alive — recover the saved turn or resume the same session. Never keep
  // that stub while the run can still land. Lookup-only tool_results / steps do
  // not count as finished (Looking up variables with no table).
  if (acc.result && isUnfinishedStreamStub(acc.result)) {
    const saved = await readSavedTurn(handlers);
    if (saved && !isUnfinishedStreamStub(saved)) {
      acc.result = saved;
    } else if (params.agentVersion === 'v2') {
      const sessionId = acc.result.session_id ?? liveSessionId ?? saved?.session_id ?? undefined;
      if (sessionId) {
        handlers.onProgress?.({
          type: 'progress',
          step: 'keepalive',
          message: 'Still working…',
        });
        acc.result = {
          status: 'continuing',
          mode: params.mode,
          session_id: sessionId,
          answer_markdown: CONTINUING_TURN_ANSWER,
          tool_results: acc.result.tool_results ?? saved?.tool_results,
        };
      }
    }
  }

  if (!acc.result) {
    if (isColdStartStatus(upstreamBusy)) {
      captureStreamStatus(upstreamBusy, params.sessionId, distinctId);
      throw new ApiRequestError(upstreamBusy, 'Service Unavailable');
    }
    const saved = await readSavedTurn(handlers);
    if (saved && !isUnfinishedStreamStub(saved)) {
      acc.result = saved;
    } else if (
      params.agentVersion === 'v2' &&
      (liveSessionId || saved?.session_id || params.sessionId)
    ) {
      handlers.onProgress?.({
        type: 'progress',
        step: 'keepalive',
        message: 'Still working…',
      });
      acc.result = {
        status: 'continuing',
        mode: params.mode,
        session_id: liveSessionId ?? saved?.session_id ?? params.sessionId ?? undefined,
        answer_markdown: CONTINUING_TURN_ANSWER,
        tool_results: saved?.tool_results,
      };
    } else {
      const closed = new Error('The reply did not finish. Ask again.');
      closed.name = 'AgentStreamClosed';
      throw closed;
    }
  }

  // Proxy maps a hard 502/503/504 into a fake "continuing" SSE. Treat that as
  // unreachable so the caller can backoff-retry on the same session id instead
  // of hopping resume and minting duplicate chats.
  if (
    isColdStartStatus(upstreamBusy) &&
    acc.result.status === 'continuing' &&
    isGatewayBusyPlaceholder(acc.result)
  ) {
    captureStreamStatus(upstreamBusy, params.sessionId, distinctId);
    throw new ApiRequestError(upstreamBusy, 'Service Unavailable');
  }

  if (params.agentVersion === 'v2' && acc.result.status === 'continuing') {
    const hops = (params.resumeHops ?? 0) + 1;
    if (hops > RESUME_HOP_LIMIT) {
      // Prefer finished summary lines over a blank / deferred stub (TEN-192).
      // The run may have landed (or still be landing) after the last hop: read the saved turn.
      const landed = await settledSavedTurn(handlers, SAVED_TURN_POLL_TRIES);
      if (landed) return withVisibleAnswer(landed);
      const forced = { ...acc.result, status: 'ok' as const };
      const salvaged = readableTurnAnswer('ok', forced.answer_markdown || '', forced.tool_results);
      // A turn that outlived every hop and every saved read with nothing landed and
      // nothing building is over. "Still running, nothing reported" would sit there for
      // ever, so say plainly that it did not produce a result (TEN-277).
      if (turnOutlivedWithNothing(forced)) {
        return { ...forced, answer_markdown: RUN_TOOK_TOO_LONG_ANSWER };
      }
      return { ...forced, answer_markdown: salvaged };
    }
    handlers.onDelta?.('\n\n');
    handlers.onProgress?.({
      type: 'progress',
      // Not "resume" — that step is hidden in the chat step list.
      step: 'keepalive',
      message: 'Still working…',
    });
    return streamAgentLoop(
      {
        ...params,
        message: '',
        resume: true,
        approvedBatch: null,
        sessionId: acc.result.session_id ?? liveSessionId ?? params.sessionId,
        resumeHops: hops,
      },
      handlers
    );
  }

  // The server ended the turn on a stub (or a cut stream carried one): the lead it saved after
  // that point is the answer. Read the session once before showing "did not finish".
  if (acc.result.status !== 'continuing' && endsOnStub(acc.result)) {
    const landed = await settledSavedTurn(handlers, 1);
    if (landed) return withVisibleAnswer(landed);
  }

  return withVisibleAnswer(acc.result);
}

/** Plain copy once a turn has outlived every wait with no result and no run still building. */
export const RUN_TOOK_TOO_LONG_ANSWER =
  'This took much longer than it should and did not produce a table. Try it again, or narrow the audience or the questions.';

function hasBuildingRun(result: AgentLoopResponse): boolean {
  return (result.tool_results || []).some(item => {
    const row = item as {
      pending?: unknown;
      status?: unknown;
      result?: { pending?: unknown; status?: unknown } | null;
    };
    const status = String(row.status ?? row.result?.status ?? '').toLowerCase();
    return (
      row.pending === true ||
      row.result?.pending === true ||
      status === 'pending' ||
      status === 'running'
    );
  });
}

function turnOutlivedWithNothing(result: AgentLoopResponse): boolean {
  if (hasFinishedAnalysisResult(result) || hasBuildingRun(result)) return false;
  // The text the server sent, not a lead rebuilt from a variable lookup: a lookup is not
  // an answer.
  const text = (result.answer_markdown || '').trim();
  return (
    !text ||
    text === CONTINUING_TURN_ANSWER ||
    text === EMPTY_TURN_ANSWER ||
    /still running|nothing has been reported yet/i.test(text)
  );
}

function hasFinishedAnalysisResult(result: AgentLoopResponse): boolean {
  return (result.tool_results || []).some(item => {
    const row = item as {
      procedure?: unknown;
      analysis_type?: unknown;
      name?: unknown;
      summary?: { line?: unknown } | null;
      result?: { summary?: { line?: unknown } | null } | null;
    };
    const procedure = String(row.procedure || row.analysis_type || row.name || '').trim();
    if (!procedure || procedure === 'search_variables') return false;
    const line = String(row.summary?.line || row.result?.summary?.line || '').trim();
    return Boolean(line);
  });
}

/**
 * Stop reasons the server sets when it has ended a turn with no result, after its own
 * retries. The turn is over; resuming it only repeats the same dead end.
 */
const SERVER_FINAL_STOP_REASONS = new Set([
  'unfinished_stub',
  'empty_stub',
  'plan_intent_exhausted',
  'lookup_only_exhausted',
  'tools_ran_no_result',
  'standout_scan_not_run',
]);

function serverEndedTurn(result: AgentLoopResponse): boolean {
  if (result.status !== 'ok') return false;
  const reason = (result.turn_state as { stop_reason?: unknown } | undefined)?.stop_reason;
  return typeof reason === 'string' && SERVER_FINAL_STOP_REASONS.has(reason);
}

function serverCompletedTurn(result: AgentLoopResponse): boolean {
  const reason = (result.turn_state as { stop_reason?: unknown } | undefined)?.stop_reason;
  return typeof reason === 'string' && reason.trim() !== '';
}

/** The reader would see a real sentence for this turn, not a stub or a refusal. */
function hasReadableLead(result: AgentLoopResponse): boolean {
  const shown = readableTurnAnswer(
    result.status,
    result.answer_markdown || '',
    result.tool_results
  ).trim();
  if (!shown) return false;
  if (shown === EMPTY_TURN_ANSWER || shown === CONTINUING_TURN_ANSWER) return false;
  if (shown === UNFINISHED_TURN_ANSWER) return false;
  if (isDeferredResultProse(shown) || isToolsRanDenial(shown)) return false;
  return !/model call failed|this turn stopped/i.test(shown);
}

function isUnfinishedStreamStub(result: AgentLoopResponse): boolean {
  if (result.status === 'continuing') return false;
  // TEN-277: the server's own end-of-turn is final. A cut stream carries no stop reason.
  if (serverEndedTurn(result)) return false;
  // Finished analysis rows beat an unfinished stub; lookup-only hits do not.
  if (hasFinishedAnalysisResult(result)) {
    // A table with no written lead is not finished when the turn came from a cut stream or
    // the saved session: the server writes the lead after the table lands. A reply the
    // server completed carries its own stop reason and is shown as it is.
    return !serverCompletedTurn(result) && !hasReadableLead(result);
  }
  const answer = (result.answer_markdown || '').trim();
  if (!answer) return result.status === 'error' || result.status === 'ok';
  if (/the reply did not finish/i.test(answer)) return true;
  if (/still running|nothing has been reported yet/i.test(answer)) return true;
  // Lookup / tools-ran denial with no table is still resumable mid-turn.
  if (
    /usable answer from the steps that ran|did not produce a usable answer/i.test(answer) &&
    !hasFinishedAnalysisResult(result)
  ) {
    return true;
  }
  return false;
}

function isGatewayBusyPlaceholder(result: AgentLoopResponse): boolean {
  if (result.tool_results?.length) return false;
  const answer = (result.answer_markdown || '').trim();
  return !answer || answer === CONTINUING_TURN_ANSWER || /still running/i.test(answer);
}
