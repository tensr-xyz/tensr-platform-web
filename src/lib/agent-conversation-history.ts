/** Recent chat turns sent to tensr-api assistant routes for thread continuity. */

export type AgentConversationTurn = {
  role: 'user' | 'assistant';
  content: string;
};

export function lastFittedModelMarker(spec: unknown): string {
  return `<!-- tensr_last_model:${JSON.stringify(spec)} -->`;
}

const LAST_MODEL_COMMENT = /<!--\s*tensr_last_model:[\s\S]*?-->/g;

export function stripLastFittedModelMarker(text: string): string {
  return text.replace(LAST_MODEL_COMMENT, '').trim();
}

export function lastFittedModelFromToolResults(
  toolResults: Array<{ result?: Record<string, unknown> | null }> | undefined
): { analysis_type: string; request_body: Record<string, unknown> } | undefined {
  for (const entry of [...(toolResults ?? [])].reverse()) {
    const spec = entry.result?.last_fitted_model;
    if (
      spec &&
      typeof spec === 'object' &&
      spec !== null &&
      'request_body' in spec &&
      (spec as { request_body?: unknown }).request_body
    ) {
      return spec as { analysis_type: string; request_body: Record<string, unknown> };
    }
  }
  return undefined;
}

export function priorTurnStateBlock(state: unknown): string {
  return '```[prior_turn_state]\n' + JSON.stringify(state) + '\n```';
}

export function buildAgentConversationHistory(
  messages: Array<{
    role: string;
    content: string;
    lastFittedModel?: unknown;
    turnState?: unknown;
  }>,
  limit = 8
): AgentConversationTurn[] {
  return messages
    .slice(-limit)
    .map(m => {
      const base = (m.content ?? '').trim();
      const marker =
        m.role === 'assistant' && m.lastFittedModel ? lastFittedModelMarker(m.lastFittedModel) : '';
      const turnState =
        m.role === 'assistant' && m.turnState ? priorTurnStateBlock(m.turnState) : '';
      return {
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: [base, marker, turnState].filter(Boolean).join('\n'),
      };
    })
    .filter(m => m.content.length > 0);
}
