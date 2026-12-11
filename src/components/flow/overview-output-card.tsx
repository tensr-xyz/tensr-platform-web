'use client';

/**
 * TEN-206 C9: Outputs detail for one audience-overview export.
 * One card carries both PowerPoint and PDF downloads — never two rows.
 */

import { Button } from '@/components/ui/button';
import { downloadExport } from '@/components/flow/survey-screens';
import './overview-output-card.css';

export type OverviewOutputFields = {
  title?: string;
  export_id?: string | null;
  pdf_export_id?: string | null;
};

export function isOverviewOutput(op: string | undefined | null): boolean {
  return String(op || '').toLowerCase() === 'audience_overview';
}

export function OverviewOutputDownloads({
  title,
  exportId,
  pdfExportId,
}: {
  title: string;
  exportId?: string | null;
  pdfExportId?: string | null;
}) {
  const stem = (title || 'audience-overview')
    .replace(/[^\w\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  const base = stem || 'audience-overview';
  if (!exportId && !pdfExportId) {
    return <p className="flow-muted">No downloads yet for this overview.</p>;
  }
  return (
    <div className="overview-output-downloads" data-testid="overview-output-downloads">
      <span className="outputs-label">Export</span>
      {exportId ? (
        <Button
          className="outputs-fmt"
          type="button"
          aria-label={`Download PowerPoint for ${title}`}
          onClick={() => void downloadExport(`/exports/${exportId}`, `${base}.pptx`)}
        >
          PPTX
        </Button>
      ) : null}
      {pdfExportId ? (
        <Button
          className="outputs-fmt"
          type="button"
          aria-label={`Download PDF for ${title}`}
          onClick={() => void downloadExport(`/exports/${pdfExportId}`, `${base}.pdf`)}
        >
          PDF
        </Button>
      ) : null}
    </div>
  );
}
