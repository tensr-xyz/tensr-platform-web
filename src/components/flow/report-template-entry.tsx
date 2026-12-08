'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ReportTemplateGallery } from '@/components/flow/report-template-gallery';

/** Report toolbar control for TEN-206 New from template (Paper gallery artboard). */
export function ReportTemplateEntry({
  datasetId,
  onBuilt,
}: {
  datasetId: string;
  onBuilt?: (result: {
    template: string;
    pagesAdded: number;
    section?: string;
    document?: Record<string, unknown>;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!datasetId) return null;
  return (
    <>
      <Button
        type="button"
        className="flow-btn"
        data-testid="report-new-from-template"
        onClick={() => setOpen(true)}
      >
        New from template
      </Button>
      <ReportTemplateGallery
        open={open}
        onOpenChange={setOpen}
        datasetId={datasetId}
        onBuilt={onBuilt}
      />
    </>
  );
}
