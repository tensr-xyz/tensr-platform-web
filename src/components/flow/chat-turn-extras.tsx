'use client';

import { useEffect, useState } from 'react';
import {
  AgainstTheDeckCard,
  type AgainstTheDeckPayload,
} from '@/components/flow/against-the-deck-card';
import {
  ChatEvidencePanel,
  type ChatEvidencePanelPayload,
} from '@/components/flow/chat-evidence-panel';
import {
  chatEvidenceShareHref,
  loadSharedChatEvidence,
  shareChatEvidence,
} from '@/lib/chat-evidence-api';

type ToolResults = unknown[] | null | undefined;

export function againstTheDeckFromResults(results: ToolResults) {
  if (!results) return null;
  const rows = Array.isArray(results) ? results : [results];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const card =
      (row as { against_the_deck?: unknown }).against_the_deck ||
      (row as { result?: { against_the_deck?: unknown } }).result?.against_the_deck;
    if (card && typeof card === 'object') return card as AgainstTheDeckPayload;
  }
  return null;
}

export function evidenceFromResults(results: ToolResults): {
  panel: ChatEvidencePanelPayload | null;
  markdown: string | null;
} {
  if (!results) return { panel: null, markdown: null };
  const rows = Array.isArray(results) ? results : [results];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const panel =
      (row as { evidence?: ChatEvidencePanelPayload }).evidence ||
      (row as { result?: { evidence?: ChatEvidencePanelPayload } }).result?.evidence ||
      null;
    const markdown =
      (row as { evidence_markdown?: string }).evidence_markdown ||
      (row as { result?: { evidence_markdown?: string } }).result?.evidence_markdown ||
      null;
    if (panel) return { panel, markdown: markdown || null };
  }
  return { panel: null, markdown: null };
}

export function ChatTurnExtras({
  results,
  projectId,
}: {
  results: ToolResults;
  projectId?: string | null;
}) {
  const against = againstTheDeckFromResults(results);
  const { panel, markdown } = evidenceFromResults(results);
  const [shareHref, setShareHref] = useState<string | null>(null);
  const onShare =
    projectId && panel?.people?.length
      ? async () => {
          const share = await shareChatEvidence(projectId, panel, markdown);
          if (share.share_id) {
            setShareHref(share.href || chatEvidenceShareHref(projectId, share.share_id));
          }
        }
      : undefined;
  return (
    <>
      {against ? <AgainstTheDeckCard card={against} /> : null}
      {panel ? (
        <ChatEvidencePanel
          panel={panel}
          markdown={markdown}
          shareHref={shareHref}
          onShare={onShare}
        />
      ) : null}
    </>
  );
}

export function SharedChatEvidence({ projectId }: { projectId?: string | null }) {
  const [panel, setPanel] = useState<ChatEvidencePanelPayload | null>(null);
  const [markdown, setMarkdown] = useState<string | null>(null);
  useEffect(() => {
    if (!projectId || typeof window === 'undefined') return;
    const shareId = new URLSearchParams(window.location.search).get('evidence');
    if (!shareId) return;
    let cancelled = false;
    loadSharedChatEvidence(projectId, shareId)
      .then(found => {
        if (cancelled) return;
        setPanel(found.panel);
        setMarkdown(found.markdown);
      })
      .catch(() => {
        if (!cancelled) setPanel(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);
  if (!panel?.people?.length) return null;
  return <ChatEvidencePanel panel={panel} markdown={markdown} />;
}
