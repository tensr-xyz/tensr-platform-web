import { flowJson } from '@/lib/flow-api';
import type { ChatEvidencePanelPayload } from '@/components/flow/chat-evidence-panel';

export type ChatEvidenceShare = {
  share_id?: string;
  project_id?: string;
  path?: string;
  href?: string;
};

export async function shareChatEvidence(
  projectId: string,
  panel: ChatEvidencePanelPayload,
  markdown?: string | null
): Promise<ChatEvidenceShare> {
  const body = await flowJson<{ share?: ChatEvidenceShare }>(
    `/api/projects/${encodeURIComponent(projectId)}/interviews/chat-evidence`,
    {
      method: 'POST',
      body: JSON.stringify({
        people: panel.people || [],
        quotes: [],
        answer_markdown: markdown || panel.answer_markdown || '',
      }),
    }
  );
  return body.share || {};
}

export async function loadSharedChatEvidence(
  projectId: string,
  shareId: string
): Promise<{ panel: ChatEvidencePanelPayload; markdown: string | null }> {
  const body = await flowJson<{
    panel?: ChatEvidencePanelPayload;
    markdown?: string;
  }>(
    `/api/projects/${encodeURIComponent(projectId)}/interviews/chat-evidence/${encodeURIComponent(shareId)}`
  );
  return {
    panel: body.panel || { people: [] },
    markdown: body.markdown || null,
  };
}

export function chatEvidenceShareHref(projectId: string, shareId: string): string {
  return `/flow/p/${projectId}/chat?evidence=${encodeURIComponent(shareId)}`;
}
