'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { SummaryTablesDialog } from '@/components/flow/summary-tables-dialog';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';

/** Palette / Search analyses entry that opens Summary tables on the active dataset. */
export function SummaryTablesMenuDialog({ children }: { children: ReactNode }) {
  const { datasetId } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="contents h-auto p-0"
        onClick={() => setOpen(true)}
      >
        {children}
      </Button>
      <SummaryTablesDialog datasetId={datasetId || undefined} open={open} onOpenChange={setOpen} />
    </>
  );
}
