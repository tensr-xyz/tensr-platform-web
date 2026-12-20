'use client';

import { useEffect, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import {
  markMentionsSeen,
  notifyMentionReceived,
  unseenMentionIds,
  type MentionNotice,
} from '@/lib/comment-mentions';

/** Tell the signed-in member when a cell comment @-names them, on any project page. */
export function MentionNoticeHost() {
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => {
      void flowJson<{ mentions?: MentionNotice[] }>('/reports/mentions')
        .then(page => {
          if (!live) return;
          const notes = page.mentions || [];
          const fresh = unseenMentionIds(notes);
          if (!fresh.length) return;
          const first = notes.find(note =>
            fresh.includes(
              `${note.report_id || ''}#${note.comment_id || ''}#${note.created_at || ''}`
            )
          );
          if (first) {
            setNotice(`${first.author_name || 'Someone'} mentioned you`);
            notifyMentionReceived({
              authorName: first.author_name || 'Someone',
              text: first.text,
            });
          }
          markMentionsSeen(notes);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 20000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);
  if (!notice) return null;
  return (
    <p className="output-mentions-banner" role="status" data-testid="mention-notice">
      {notice}
    </p>
  );
}
