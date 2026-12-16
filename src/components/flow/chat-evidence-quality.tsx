'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export type EvidenceQuantifierCheck = {
  word?: string;
  ok?: boolean;
  cited?: number;
  answered?: number;
  expected?: string;
  label?: string;
};

export type EvidenceSpreadCheck = {
  ok?: boolean;
  cited_quotes?: number;
  unique_people?: number;
  answered?: number;
  label?: string;
};

export type ChatEvidenceQualityPayload = {
  kind?: string;
  ok?: boolean;
  title?: string;
  cited?: number;
  answered?: number;
  quantifiers?: EvidenceQuantifierCheck[];
  spread?: EvidenceSpreadCheck;
  scope?: { segments?: string[]; concepts?: string[] } | null;
};

async function postFeedback(args: {
  projectId: string;
  targetKind: 'answer' | 'quote' | 'transcript';
  targetId: string;
  rating: 'up' | 'down';
}) {
  const res = await fetch(`/api/projects/${args.projectId}/interviews/evidence-feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      target_kind: args.targetKind,
      target_id: args.targetId,
      rating: args.rating,
    }),
  });
  if (!res.ok) throw new Error('feedback failed');
  return res.json();
}

function Thumbs({
  projectId,
  targetKind,
  targetId,
}: {
  projectId?: string;
  targetKind: 'answer' | 'quote' | 'transcript';
  targetId: string;
}) {
  const [rating, setRating] = useState<'up' | 'down' | null>(null);
  if (!projectId) return null;
  const send = async (value: 'up' | 'down') => {
    setRating(value);
    try {
      await postFeedback({ projectId, targetKind, targetId, rating: value });
    } catch {
      setRating(null);
    }
  };
  return (
    <span className="chat-evidence-thumbs" data-testid={`evidence-thumbs-${targetKind}`}>
      <Button
        type="button"
        className="chat-next-step"
        aria-pressed={rating === 'up'}
        onClick={() => send('up')}
      >
        ▲
      </Button>
      <Button
        type="button"
        className="chat-next-step"
        aria-pressed={rating === 'down'}
        onClick={() => send('down')}
      >
        ▼
      </Button>
    </span>
  );
}

/** TEN-305 C83 / Paper M3: quantifier + spread checks under a chat answer. */
export function ChatEvidenceQuality({
  quality,
  projectId,
  answerId = 'answer',
  quoteIds = [],
  transcriptId,
  scope,
}: {
  quality: ChatEvidenceQualityPayload | null | undefined;
  projectId?: string;
  answerId?: string;
  quoteIds?: string[];
  transcriptId?: string;
  scope?: { segments?: string[]; concepts?: string[] } | null;
}) {
  if (!quality) return null;
  const title = quality.title || 'Chat scope and evidence checks';
  const scopeBits = [
    ...((scope || quality.scope)?.segments || []).map(s => `@${s}`),
    ...((scope || quality.scope)?.concepts || []).map(c => `#${c}`),
  ];
  return (
    <section
      className="chat-evidence-quality"
      data-testid="chat-evidence-quality"
      aria-label={title}
    >
      <h3 className="chat-evidence-quality-title">{title}</h3>
      {scopeBits.length ? (
        <p className="chat-evidence-quality-scope" data-testid="chat-evidence-scope">
          Scope for this chat: {scopeBits.join(' · ')}
        </p>
      ) : null}
      <ul className="chat-evidence-quality-list">
        {(quality.quantifiers || []).map((check, index) => (
          <li key={`${check.word}-${index}`} data-ok={check.ok ? 'true' : 'false'}>
            {check.label ||
              (check.ok
                ? `✓ “${check.word}” matches ${check.cited} of ${check.answered}`
                : `✗ “${check.word}” does not match`)}
          </li>
        ))}
        {quality.spread ? (
          <li data-ok={quality.spread.ok ? 'true' : 'false'}>{quality.spread.label}</li>
        ) : null}
      </ul>
      <div className="chat-evidence-quality-feedback">
        <span>Answer</span>
        <Thumbs projectId={projectId} targetKind="answer" targetId={answerId} />
        {quoteIds.map(id => (
          <span key={id} className="chat-evidence-quality-quote-thumbs">
            Quote
            <Thumbs projectId={projectId} targetKind="quote" targetId={id} />
          </span>
        ))}
        {transcriptId ? (
          <span className="chat-evidence-quality-transcript-thumbs">
            Transcript
            <Thumbs projectId={projectId} targetKind="transcript" targetId={transcriptId} />
          </span>
        ) : null}
      </div>
    </section>
  );
}
