'use client';

import './import-formats-panel.css';

export type ImportFormatRow = {
  id: string;
  filename?: string;
  display_label?: string;
  pseudonym?: string;
  label_style?: string;
  label_style_label?: string;
  read_status?: string;
  read_status_tone?: string;
  counts_unreliable?: boolean;
  media_kind?: string;
};

export const IMPORT_FORMATS_NOTE = 'audio up to 5 GB · video up to 8 GB · one interview per file';

export function importFormatStyleLabel(row: ImportFormatRow): string {
  if (row.label_style_label) return row.label_style_label;
  if (row.media_kind === 'audio' || row.media_kind === 'video') {
    return 'Audio/video recording';
  }
  return 'Unrecognised labels';
}

export function importFormatReadStatus(row: ImportFormatRow): string {
  if (row.read_status) return row.read_status;
  if (row.counts_unreliable) return 'counted as 1 voice · counts unreliable';
  return 'roles set';
}

export function importFormatTone(row: ImportFormatRow): 'ok' | 'warn' {
  if (row.read_status_tone === 'warn' || row.counts_unreliable) return 'warn';
  return 'ok';
}

/** Paper L2 · How each file was read — label style + reliability per interview. */
export function ImportFormatsPanel({ rows }: { rows: ImportFormatRow[] }) {
  const shown = rows.filter(row => row.display_label || row.pseudonym || row.filename);
  if (!shown.length) return null;

  return (
    <section className="import-formats" aria-label="How each file was read">
      <header className="import-formats-head">
        <h2 className="import-formats-title">How each file was read</h2>
        <p className="import-formats-note">{IMPORT_FORMATS_NOTE}</p>
      </header>
      <div className="import-formats-table" role="table">
        {shown.map(row => {
          const tone = importFormatTone(row);
          return (
            <div key={row.id} className="import-formats-row" role="row" data-tone={tone}>
              <span className="import-formats-file" role="cell">
                {row.display_label || row.pseudonym || row.filename}
              </span>
              <span className="import-formats-style" role="cell">
                {importFormatStyleLabel(row)}
              </span>
              <span
                className={
                  tone === 'warn' ? 'import-formats-status warn' : 'import-formats-status ok'
                }
                role="cell"
              >
                {importFormatReadStatus(row)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
