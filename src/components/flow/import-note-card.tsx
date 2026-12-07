'use client';

import { Button } from '@/components/ui/button';
import { structureCanAttachAnswers } from '@/lib/attach-answers';
import type { ImportNote } from '@/lib/import-note';
import './import-note-card.css';

/** What the file brought across, and what it did not carry. Sits under the upload. */
export function ImportNoteCard({
  fileName,
  note,
  onDismiss,
  onAttachAnswers,
}: {
  fileName: string;
  note: ImportNote;
  onDismiss: () => void;
  /** Opens the Triple-S answers dialog (Paper TEN-158 attach artboard). */
  onAttachAnswers?: () => void;
}) {
  const canAttach = Boolean(onAttachAnswers) && structureCanAttachAnswers(note);
  return (
    <section className="import-note" aria-label={`What came across from ${fileName}`}>
      <div className="import-note-head">
        <div>
          <strong>{fileName}</strong>
          <p>{note.headline}</p>
        </div>
        <div className="import-note-actions">
          {canAttach ? (
            <Button className="flow-btn-primary" type="button" onClick={onAttachAnswers}>
              Attach the answers
            </Button>
          ) : null}
          <Button className="flow-btn" type="button" onClick={onDismiss}>
            Got it
          </Button>
        </div>
      </div>
      {note.cameAcross.length ? (
        <ul className="import-note-list">
          {note.cameAcross.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      {note.notIncluded.length ? (
        <div className="import-note-gap">
          <span className="flow-muted">Not in this file</span>
          <ul className="import-note-list">
            {note.notIncluded.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
