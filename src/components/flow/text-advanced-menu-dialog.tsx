'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { TextAdvancedDialog } from '@/components/flow/text-advanced-dialog';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import type { TextAdvancedKind } from '@/lib/text-advanced';

/** Search analyses → Text analysis · Advanced → opens the Advanced text dialog. */
export function TextAdvancedMenuDialog({
  children,
  initialKind = 'co_occurrence',
}: {
  children: ReactNode;
  initialKind?: TextAdvancedKind;
}) {
  const { datasetId, options } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const columns = useMemo(
    () => options.map(column => ({ value: column.name, label: column.label || column.name })),
    [options]
  );
  // Prefer non-numeric columns for answers (open ends); fall back to every column.
  const textColumns = useMemo(() => {
    const openEnds = options
      .filter(column => !column.numeric)
      .map(column => ({ value: column.name, label: column.label || column.name }));
    return openEnds.length ? openEnds : columns;
  }, [options, columns]);

  return (
    <>
      <button type="button" className="contents" onClick={() => setOpen(true)}>
        {children}
      </button>
      <TextAdvancedDialog
        datasetId={datasetId || undefined}
        open={open}
        onOpenChange={setOpen}
        textColumns={
          textColumns.length ? textColumns : [{ value: '', label: 'Open a dataset first' }]
        }
        weightColumns={columns}
        outcomeColumns={columns}
        initialColumn={textColumns[0]?.value}
        initialKind={initialKind}
      />
    </>
  );
}

export function MapTextAdvancedMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="co_occurrence">{children}</TextAdvancedMenuDialog>;
}

export function PredictiveTreeTextAdvancedMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="word_tree">{children}</TextAdvancedMenuDialog>;
}

export function TextPcaTextAdvancedMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="text_pca">{children}</TextAdvancedMenuDialog>;
}

export function TermDocumentTextAdvancedMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="term_document">{children}</TextAdvancedMenuDialog>;
}

export function TidiedTextTextAdvancedMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="tidied_text">{children}</TextAdvancedMenuDialog>;
}

export function SetupTextAnalysisMenuDialog({ children }: { children: ReactNode }) {
  return <TextAdvancedMenuDialog initialKind="text_setup">{children}</TextAdvancedMenuDialog>;
}
