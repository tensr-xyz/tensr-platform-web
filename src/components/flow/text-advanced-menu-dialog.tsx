'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { TextAdvancedDialog } from '@/components/flow/text-advanced-dialog';
import { Button } from '@/components/ui/button';
import { useScoringMetadataColumns } from '@/hooks/use-scoring-metadata-columns';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { openTextOptionsForScoring, scoringEmptyColumnLabel } from '@/lib/score-answers-open-ends';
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
  const { columns: metadataColumns, loading: loadingMetadata } =
    useScoringMetadataColumns(datasetId);
  const [open, setOpen] = useState(false);
  const columns = useMemo(
    () => options.map(column => ({ value: column.name, label: column.label || column.name })),
    [options]
  );
  // Open text only when metadata is loaded — never Region / Gender / aware_* (TEN-169 C2/L14).
  const textColumns = useMemo(
    () => openTextOptionsForScoring(options, metadataColumns),
    [options, metadataColumns]
  );
  const emptyLabel = scoringEmptyColumnLabel({
    datasetId,
    loading: loadingMetadata || (Boolean(datasetId) && metadataColumns === null),
    hasOpenText: textColumns.length > 0,
  });

  return (
    <>
      <Button type="button" className="contents" onClick={() => setOpen(true)}>
        {children}
      </Button>
      <TextAdvancedDialog
        datasetId={datasetId || undefined}
        open={open}
        onOpenChange={setOpen}
        textColumns={textColumns.length ? textColumns : [{ value: '', label: emptyLabel }]}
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
