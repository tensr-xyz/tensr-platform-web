'use client';

import { Button } from '@/components/ui/button';
import { Loader } from '@/components/molecules/loading';

export type AskerRailAudience = { name?: string; label: string; description?: string };
export type AskerRailChat = { session_id: string; title?: string };

/**
 * The one rail a Can ask member sees in Chat (Paper 7a): the audiences they can ask about, their
 * questions (each chat is titled by its first question), and what the role can do. There is no
 * recipe or output list here, because none of them can be changed from this role.
 */
export function AskerRail({
  audiences,
  chats,
  openSessionId,
  onOpen,
  onNew,
}: {
  audiences: AskerRailAudience[];
  chats: AskerRailChat[] | null;
  openSessionId: string | null;
  onOpen: (sessionId: string) => void;
  onNew: () => void;
}) {
  return (
    <aside className="asker-rail" aria-label="Ask-only rail">
      <div className="asker-rail-block">
        <p className="asker-rail-label">Audiences you can ask about</p>
        {audiences.length ? (
          audiences.map(audience => (
            <div key={audience.name || audience.label} className="asker-audience-card">
              <strong>{audience.label}</strong>
              {audience.description ? (
                <span className="flow-muted">{audience.description}</span>
              ) : null}
            </div>
          ))
        ) : (
          <p className="flow-muted">The audiences shared with this project.</p>
        )}
      </div>
      <div className="asker-rail-block">
        <div className="asker-rail-head">
          <p className="asker-rail-label">Your questions</p>
          <Button className="asker-rail-new" type="button" onClick={onNew}>
            New chat
          </Button>
        </div>
        {chats === null ? (
          <Loader centered size="sm" message="Loading questions" />
        ) : chats.length ? (
          chats.map(chat => (
            <Button
              key={chat.session_id}
              className="asker-question-link"
              type="button"
              data-active={chat.session_id === openSessionId}
              onClick={() => onOpen(chat.session_id)}
            >
              {chat.title?.trim() || 'Untitled chat'}
            </Button>
          ))
        ) : (
          <p className="flow-muted">Questions you ask stay here.</p>
        )}
      </div>
      <div className="asker-rail-note">
        <p>What you can do here</p>
        <p className="flow-muted">
          Ask questions and copy answers. You can&apos;t change data, weights, audiences or the
          report. Answers you mark get checked by the project owner.
        </p>
      </div>
    </aside>
  );
}
