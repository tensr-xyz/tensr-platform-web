'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import './sources-interviews.css';

/** Paper Q0 · Connected card for interviews (does not count as a dataset). */
export function SourcesInterviewsConnectedCard({
  projectId,
  count,
  onOpen,
}: {
  projectId: string;
  count: number;
  onOpen: () => void;
}) {
  if (count <= 0) {
    return null;
  }
  return (
    <div className="sources-interviews-card" data-testid="sources-interviews-connected">
      <span className="sources-interviews-mark" aria-hidden>
        I
      </span>
      <span>
        <span className="sources-file-name">
          {count} depth interview{count === 1 ? '' : 's'}
        </span>
        <span className="flow-muted">Transcripts · not added to survey percentages.</span>
      </span>
      <span className="sources-interviews-actions">
        <Button type="button" className="flow-btn" onClick={onOpen}>
          Add more
        </Button>
        <Link className="sources-interviews-open" href={`/flow/p/${projectId}/interviews`}>
          Open →
        </Link>
      </span>
    </div>
  );
}

/** Paper Q0 · Connect a source tile. */
export function SourcesInterviewsConnectTile({ onOpen }: { onOpen: () => void }) {
  return (
    <Button
      type="button"
      className="sources-interviews-tile"
      onClick={onOpen}
      data-testid="sources-interviews-connect"
    >
      <strong>Interviews</strong>
      <span className="flow-muted">Transcripts, audio, video, Otter, Rev.</span>
    </Button>
  );
}
