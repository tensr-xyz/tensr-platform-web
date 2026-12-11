'use client';

/**
 * TEN-205 C2: Can ask empty Chat landing (Paper 7a) — Ask-only composer, no
 * Plan/Agent switch, no write-style starter cards.
 */
import { FlowComposer } from '@/components/flow/chat-composer';
import type { AgentLoopAttachment } from '@/lib/run-agent-loop';

export const ASKER_EMPTY_PLACEHOLDER = 'Ask about reach, profile or how titles compare…';

/** Starter copy that must never appear for Can ask (write / prep prompts). */
export const ASKER_FORBIDDEN_STARTERS = [
  'Draft a column-percent table',
  'Find the open-end columns',
  'Analyse this survey',
  'Run descriptives',
] as const;

export function AskerEmptyLanding({
  question,
  setQuestion,
  send,
  columns,
  attachments,
  onAttach,
  onRemoveAttachment,
  attachError,
}: {
  question: string;
  setQuestion: (value: string) => void;
  send: (text?: string) => void;
  columns: string[] | null;
  attachments: AgentLoopAttachment[];
  onAttach: (list: FileList | null) => void;
  onRemoveAttachment: (filename: string) => void;
  attachError: string | null;
}) {
  return (
    <div className="chat-hero" data-testid="asker-empty-landing">
      <div className="chat-hero-copy">
        <div className="chat-kicker">
          <i />
          Ask the data
        </div>
        <h1>What do you want to find out?</h1>
        <p>
          Ask about reach, profile or how titles compare. Answers use the project&apos;s weight and
          the definitions your team set up.
        </p>
      </div>
      <div className="chat-ask">
        <FlowComposer
          layout="hero"
          value={question}
          onChange={setQuestion}
          onSend={send}
          placeholder={ASKER_EMPTY_PLACEHOLDER}
          mode="ask"
          onMode={() => undefined}
          showModes={false}
          columns={columns}
          attachments={attachments}
          onAttach={onAttach}
          onRemoveAttachment={onRemoveAttachment}
          attachError={attachError}
          sentWith={[]}
          recipePicker={null}
        />
      </div>
    </div>
  );
}
