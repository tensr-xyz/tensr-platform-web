'use client';

import { useEffect } from 'react';
import { flowJson } from '@/lib/flow-api';
import {
  markMentionsSeen,
  notifyMentionReceived,
  unseenMentionIds,
  type MentionNotice,
} from '@/lib/comment-mentions';

/** Tell the signed-in member when a cell comment @-names them, on any project page. */
export function MentionNoticeHost() {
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
  return null;
}
