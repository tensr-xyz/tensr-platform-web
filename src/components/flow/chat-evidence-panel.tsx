'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export type ChatEvidencePerson = {
  person_id?: string;
  person_label?: string;
  interview_id?: string;
  passage_id?: string;
  segment?: string;
  theme?: string;
  why?: string;
  href?: string;
};

export type ChatEvidencePanelPayload = {
  title?: string;
  people?: ChatEvidencePerson[];
  answer_markdown?: string;
  quotes?: unknown[];
};

export function ChatEvidencePanel({
  panel,
  shareHref,
  onShare,
  markdown,
}: {
  panel: ChatEvidencePanelPayload | null | undefined;
  shareHref?: string | null;
  onShare?: () => void;
  markdown?: string | null;
}) {
  const [copied, setCopied] = useState(false);
  if (!panel?.people?.length) return null;
  const title = panel.title || 'Why each person was picked';
  const copyMarkdown = async () => {
    const text = markdown || '';
    if (!text || !navigator?.clipboard?.writeText) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };
  return (
    <section className="chat-evidence-panel" aria-label={title}>
      <h3 className="chat-evidence-title">{title}</h3>
      <ul className="chat-evidence-list">
        {panel.people.map(person => (
          <li key={`${person.person_label}-${person.interview_id}-${person.passage_id}`}>
            <strong>{person.person_label || 'Participant'}</strong>
            {person.why ? <span> — {person.why}</span> : null}
            {person.href ? (
              <a className="chat-evidence-link" href={person.href}>
                Open transcript
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="chat-evidence-actions">
        <Button type="button" className="chat-next-step" onClick={copyMarkdown}>
          {copied ? 'Copied markdown' : 'Copy as markdown with links'}
        </Button>
        {onShare ? (
          <Button type="button" className="chat-next-step" onClick={onShare}>
            Share evidence link
          </Button>
        ) : null}
        {shareHref ? (
          <a className="chat-evidence-share" href={shareHref}>
            Open shared evidence
          </a>
        ) : null}
      </div>
    </section>
  );
}
