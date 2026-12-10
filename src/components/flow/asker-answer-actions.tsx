'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { flowJson } from '@/lib/flow-api';
import type { RunTable } from '@/components/flow/run-document';

/** Tab-separated text of the tables, ready to paste into a sheet or a slide. */
export function tablesAsText(tables: Pick<RunTable, 'columns' | 'rows'>[]): string {
  return tables
    .map(table => [table.columns.join('\t'), ...table.rows.map(row => row.join('\t'))].join('\n'))
    .join('\n\n');
}

/** Only facts that have a value, in order, for the "how was this worked out" panel. */
export function askerFactsShown(facts: readonly (readonly [string, string])[]) {
  return facts.filter(([, value]) => Boolean(String(value || '').trim()));
}

/**
 * The actions under a Can ask answer (Paper 10i): download the slide, copy the table, see how it
 * was worked out, or ask the owner to check. None of them changes the project.
 */
export function AskerAnswerActions({
  answer,
  lead,
  footnote,
  tables,
  runId,
  projectId,
  sessionId,
  alreadyAsked = false,
  onAsked,
  facts,
  setStatus,
}: {
  answer: string;
  lead?: string;
  footnote?: string;
  tables: RunTable[];
  runId?: string;
  projectId?: string;
  /** The chat the answer is in. "Ask owner to check" flags this chat for the owner. */
  sessionId?: string | null;
  /** The chat was already flagged, for example before the page was reloaded. */
  alreadyAsked?: boolean;
  onAsked?: () => void;
  facts: readonly (readonly [string, string])[];
  setStatus: (text: string) => void;
}) {
  const [askedOwner, setAskedOwner] = useState(false);
  const flagged = askedOwner || alreadyAsked;
  const [workedOutOpen, setWorkedOutOpen] = useState(false);
  const shown = askerFactsShown(facts);
  const hasTable = tables.length > 0;

  const downloadSlide = () => {
    setStatus('Downloading the slide…');
    void import('@/lib/output-pptx')
      .then(({ exportResultAsPptx }) =>
        exportResultAsPptx({
          runId,
          lead: lead || answer,
          tables,
          footnote,
          projectId,
        })
      )
      .then(() => setStatus('Slide downloaded.'))
      .catch(err =>
        setStatus(err instanceof Error ? err.message : 'That slide could not be downloaded.')
      );
  };

  const askOwner = () => {
    if (!projectId || !sessionId) return;
    void flowJson(`/api/projects/${projectId}/sessions/${sessionId}/ask-owner-to-check`, {
      method: 'POST',
      body: '{}',
    })
      .then(() => {
        setAskedOwner(true);
        onAsked?.();
        setStatus('Sent to the owner to check.');
      })
      .catch(err =>
        setStatus(err instanceof Error && err.message ? err.message : 'Could not ask the owner.')
      );
  };

  return (
    <>
      <div className="chat-result-actions asker-answer-actions">
        <Button
          className="flow-btn"
          type="button"
          disabled={!runId && !hasTable}
          onClick={downloadSlide}
        >
          Download slide
        </Button>
        <Button
          className="flow-btn"
          type="button"
          disabled={!hasTable}
          onClick={() => void navigator.clipboard?.writeText(tablesAsText(tables))}
        >
          Copy table
        </Button>
        <Button
          className="flow-btn"
          type="button"
          onClick={() => void navigator.clipboard?.writeText(answer)}
        >
          Copy answer
        </Button>
        <Button
          className="flow-btn"
          type="button"
          aria-expanded={workedOutOpen}
          onClick={() => setWorkedOutOpen(open => !open)}
        >
          How was this worked out?
        </Button>
        <Button
          className="flow-btn"
          type="button"
          disabled={flagged || !projectId || !sessionId}
          onClick={askOwner}
        >
          Ask owner to check
        </Button>
        {flagged ? <span className="flow-muted">Sent to the owner</span> : null}
      </div>
      {workedOutOpen ? (
        <div className="asker-chips" aria-label="How this answer was worked out">
          {shown.length ? (
            shown.map(([label, value]) => (
              <span key={label} className="asker-chip">
                <span className="flow-muted">{label}</span> {value}
              </span>
            ))
          ) : (
            <span className="flow-muted">
              Worked out with the project weight and the audiences your team set up.
            </span>
          )}
        </div>
      ) : null}
    </>
  );
}
