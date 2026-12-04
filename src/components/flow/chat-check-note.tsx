import { chatCheckNote, type CheckableSession } from '@/components/flow/chat-sessions';

/**
 * The text inside a chat-list row. A chat an asker flagged shows who asked and a small marker
 * (Paper TEN-205 · Chat list). Any other chat is just its title.
 */
export function ChatRowLabel({
  title,
  session,
  showCheck = true,
}: {
  title: string;
  session: CheckableSession;
  showCheck?: boolean;
}) {
  const note = showCheck ? chatCheckNote(session) : '';
  if (!note) return <>{title}</>;
  return (
    <>
      <span className="chat-row-copy">
        <span className="chat-row-title">{title}</span>
        <span className="chat-check-note">{note}</span>
      </span>
      <span className="chat-check-dot" aria-hidden="true" />
    </>
  );
}
