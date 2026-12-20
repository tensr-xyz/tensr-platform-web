import {
  CONTINUING_TURN_ANSWER,
  EMPTY_TURN_ANSWER,
  UNFINISHED_TURN_ANSWER,
  isDeferredResultProse,
  isInvalidContractLead,
  isToolsRanDenial,
  outputCardReady,
  readableTurnAnswer,
  resultLead,
} from '@/components/flow/chat-output';
import type { AgentLoopResponse } from '@/lib/run-agent-loop';

export type StoredChatTurn = {
  user?: string;
  answer?: string;
  tool_results?: AgentLoopResponse['tool_results'];
  steps?: { name?: string; message?: string }[];
};

/** Session GET may include a held plan when the stream went quiet mid-approval. */
export type StoredChatSession = {
  session_id?: string;
  turns?: StoredChatTurn[];
  status?: string;
  pending_approvals?: AgentLoopResponse['pending_approvals'];
  answer_markdown?: string;
};

/** Exhaustion / timeout copy the client writes when nothing landed (TEN-277). */
function isExhaustedNoAnswer(text: string): boolean {
  return /took much longer than it should|did not produce a table|took too long to build/i.test(
    text
  );
}

function isUnfinishedStoredAnswer(answer: string): boolean {
  const text = answer.trim();
  if (!text) return true;
  if (text === EMPTY_TURN_ANSWER || text === CONTINUING_TURN_ANSWER) return true;
  if (isExhaustedNoAnswer(text)) return true;
  return /the reply did not finish|still running|nothing has been reported yet/i.test(text);
}

function turnHasFinishedAnalysis(turn: StoredChatTurn): boolean {
  return (turn.tool_results || []).some(item => {
    const row = item as {
      procedure?: unknown;
      analysis_type?: unknown;
      name?: unknown;
      summary?: { line?: unknown } | null;
      result?: { summary?: { line?: unknown } | null } | null;
    };
    const procedure = String(row.procedure || row.analysis_type || row.name || '').trim();
    if (!procedure || procedure === 'search_variables') return false;
    return Boolean(String(row.summary?.line || row.result?.summary?.line || '').trim());
  });
}

function turnHasAnswer(turn: StoredChatTurn): boolean {
  // TEN-277: steps-only / "did not finish" / continuing stubs are not finished answers.
  if (turnHasFinishedAnalysis(turn)) return true;
  const answer = (turn.answer || '').trim();
  if (!answer || isUnfinishedStoredAnswer(answer)) return false;
  return true;
}

/** A short saved reply that is only a placeholder, never a lead (TEN-277). */
function isStubReply(text: string): boolean {
  const stored = text.trim();
  if (!stored) return true;
  if (stored === EMPTY_TURN_ANSWER || stored === CONTINUING_TURN_ANSWER) return true;
  if (stored.length > 200) return false;
  return isInvalidContractLead(stored);
}

/**
 * A turn that ended with no answer a reader could use: still running, failed, or only a
 * stub, with no table or card on it. It offers no next steps (TEN-277).
 */
export function turnEndedWithoutAnswer(turn: {
  status?: string;
  answer_markdown?: string;
  tool_results?: AgentLoopResponse['tool_results'];
}): boolean {
  if (turn.status === 'continuing' || turn.status === 'error' || turn.status === 'timeout') {
    return true;
  }
  if (
    outputCardReady(turn, false) ||
    turnHasFinishedAnalysis({ tool_results: turn.tool_results })
  ) {
    return false;
  }
  if (isToolsRanDenial(turn.answer_markdown || '')) return true;
  const shown = readableTurnAnswer(
    turn.status,
    turn.answer_markdown || '',
    turn.tool_results
  ).trim();
  if (!shown) return true;
  if (shown === EMPTY_TURN_ANSWER || shown === CONTINUING_TURN_ANSWER) return true;
  if (shown === UNFINISHED_TURN_ANSWER) return true;
  if (isExhaustedNoAnswer(shown)) return true;
  if (isDeferredResultProse(shown) || isToolsRanDenial(shown)) return true;
  return /model call failed|this turn stopped/i.test(shown);
}

/**
 * Text shown when reopening a chat. Prefer the stored reply; if it was lost or is only a
 * placeholder ("The results are ready."), use the result lead so a finished analysis is
 * not "did not finish" and not a bare stub.
 */
export function restoredChatAnswer(turn: StoredChatTurn | undefined): string {
  if (!turn) return '';
  const stored = (turn.answer || '').trim();
  if (stored && !isStubReply(stored)) return stored;
  const salvaged = resultLead(stored || '', turn.tool_results).trim();
  if (salvaged) return salvaged;
  if (stored) return stored;
  return turn.steps?.length ? EMPTY_TURN_ANSWER : '';
}

/** How many saved turns already answered this question. */
export function answeredTurnCount(turns: StoredChatTurn[] | undefined, question: string): number {
  const asked = question.trim();
  if (!asked) return 0;
  return (turns || []).filter(turn => (turn.user || '').trim() === asked && turnHasAnswer(turn))
    .length;
}

/**
 * The saved turn for this question, once a new answer is stored.
 * `alreadyAnswered` is the number of earlier replies to the same question.
 */
export function savedChatTurn(
  turns: StoredChatTurn[] | undefined,
  question: string,
  mode: AgentLoopResponse['mode'],
  alreadyAnswered = 0,
  session?: Pick<
    StoredChatSession,
    'session_id' | 'status' | 'pending_approvals' | 'answer_markdown'
  > | null
): AgentLoopResponse | null {
  const asked = question.trim();
  if (!asked) return null;
  const answered = (turns || []).filter(
    turn => (turn.user || '').trim() === asked && turnHasAnswer(turn)
  );
  const pending =
    session?.status === 'awaiting_approval' && session.pending_approvals
      ? session.pending_approvals
      : null;
  // A held plan may have no finished assistant answer yet — still recover Approve.
  if (pending && answered.length <= alreadyAnswered) {
    const lastAsk = (turns || []).filter(turn => (turn.user || '').trim() === asked).at(-1);
    if (lastAsk || alreadyAnswered === 0) {
      return {
        status: 'awaiting_approval',
        mode,
        answer_markdown: String(session?.answer_markdown || '').trim(),
        session_id: undefined,
        pending_approvals: pending,
        tool_results: lastAsk?.tool_results,
      };
    }
  }
  if (answered.length <= alreadyAnswered) return null;
  const match = answered[answered.length - 1]!;
  const results = match.tool_results;
  const steps = (match.steps || []).flatMap(step => {
    const name = step.name || '';
    const message = step.message || '';
    return name || message ? [{ name, message }] : [];
  });
  if (pending) {
    return {
      status: 'awaiting_approval',
      mode,
      answer_markdown: String(session?.answer_markdown || restoredChatAnswer(match)).trim(),
      session_id: undefined,
      pending_approvals: pending,
      tool_results: results,
      tool_trace: steps,
    };
  }
  const answer = restoredChatAnswer(match);
  // TEN-277: mid-lookup saves must resume, not land as ok + "did not finish".
  if (isUnfinishedStoredAnswer(answer) && !turnHasFinishedAnalysis(match)) {
    return {
      status: 'continuing',
      mode,
      answer_markdown: CONTINUING_TURN_ANSWER,
      session_id: session?.session_id,
      tool_results: results,
      tool_trace: steps,
    };
  }
  return {
    status: 'ok',
    mode,
    answer_markdown: answer,
    session_id: session?.session_id,
    tool_results: results,
    tool_trace: steps,
  };
}
