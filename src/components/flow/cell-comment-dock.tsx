'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import {
  filterMentionPeople,
  insertMentionAt,
  mentionQueryAt,
  notifyMentionReceived,
  type MentionPerson,
} from '@/lib/comment-mentions';
import './cell-comment-dock.css';

/** Paper TEN-100 · cell comment with @mention on a table/report number. */
export function CellCommentDock({
  projectId,
  datasetId,
  runId,
  anchorLabel,
  onClose,
  onPosted,
}: {
  projectId: string;
  datasetId: string;
  runId: string;
  anchorLabel: string;
  onClose: () => void;
  onPosted?: (cellKey: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [caret, setCaret] = useState(0);
  const [people, setPeople] = useState<MentionPerson[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement | null>(null); // Textarea forwards a native node
  const mentionActive = mentionQueryAt(draft, caret);
  const choices = useMemo(
    () => (mentionActive ? filterMentionPeople(people, mentionActive.query) : []),
    [mentionActive, people]
  );

  useEffect(() => {
    let live = true;
    void flowJson<{ members?: { user_id?: string; role?: string }[] }>(
      `/api/projects/${encodeURIComponent(projectId)}/members`
    )
      .then(async page => {
        const members = page.members || [];
        const profiles = await Promise.all(
          members.map(member =>
            flowJson<{ display_name?: string; email?: string }>(
              `/users/${encodeURIComponent(String(member.user_id || ''))}`
            ).catch(() => null)
          )
        );
        if (!live) return;
        setPeople(
          members
            .map((member, index) => {
              const profile = profiles[index];
              const display = String(profile?.display_name || '').trim();
              const email = String(profile?.email || '').trim();
              const fromEmail = email ? email.split('@', 1)[0].replace(/[._]/g, ' ').trim() : '';
              const name = display || fromEmail;
              return {
                user_id: String(member.user_id || ''),
                name,
                role: member.role,
              };
            })
            .filter(person => person.name.length >= 2)
        );
      })
      .catch(() => {
        if (live) setPeople([]);
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  const pick = (person: MentionPerson) => {
    const next = insertMentionAt(draft, caret, person.name);
    if (!next) return;
    setDraft(next.text);
    setCaret(next.caret);
    requestAnimationFrame(() => {
      const node = areaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.caret, next.caret);
    });
  };

  const post = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    void flowJson<{ mentions?: { user_id?: string }[] }>(`/reports/${runId}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        text,
        dataset_id: datasetId,
        anchor: { kind: 'cell', id: anchorLabel },
      }),
    })
      .then(page => {
        setDraft('');
        onPosted?.(anchorLabel);
        if ((page.mentions || []).length) {
          notifyMentionReceived({
            authorName: 'You',
            text,
            hidden: true,
          });
        }
        onClose();
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not post the comment'))
      .finally(() => setBusy(false));
  };

  return (
    <div
      className="cell-comment-dock"
      data-testid="cell-comment-dock"
      role="dialog"
      aria-label="Comment on cell"
    >
      <p className="cell-comment-dock-kicker">On {anchorLabel}</p>
      <Textarea
        ref={areaRef}
        className="cell-comment-dock-input"
        value={draft}
        rows={3}
        placeholder="Write a comment… use @ to mention"
        onChange={event => {
          setDraft(event.target.value);
          setCaret(event.target.selectionStart || 0);
        }}
        onSelect={event => setCaret(event.currentTarget.selectionStart || 0)}
        onKeyUp={event => setCaret(event.currentTarget.selectionStart || 0)}
      />
      {choices.length ? (
        <div className="cell-comment-dock-mentions" role="listbox" aria-label="Mention someone">
          {choices.map(person => (
            <Button
              key={person.user_id}
              type="button"
              className="cell-comment-dock-mention"
              role="option"
              onClick={() => pick(person)}
            >
              <span>{person.name}</span>
              <span className="cell-comment-dock-role">
                {person.role === 'asker' ? 'Can ask' : 'Can edit'}
              </span>
            </Button>
          ))}
        </div>
      ) : null}
      <p className="cell-comment-dock-hint">They get a notification and an email</p>
      {error ? (
        <p className="cell-comment-dock-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="cell-comment-dock-actions">
        <Button className="flow-btn" type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button
          className="flow-btn primary"
          type="button"
          disabled={busy || !draft.trim()}
          onClick={post}
        >
          Comment
        </Button>
      </div>
    </div>
  );
}
