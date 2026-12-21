'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { TextExtrasDialog } from '@/components/flow/text-extras-dialog';
import { Button } from '@/components/ui/button';
import { useScoringMetadataColumns } from '@/hooks/use-scoring-metadata-columns';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { themeColumns, wavePickerColumns } from '@/lib/flow-columns';
import { openTextOptionsForScoring, scoringEmptyColumnLabel } from '@/lib/score-answers-open-ends';
import type { TextExtrasKind } from '@/lib/text-extras';

/** Search analyses → Text analysis → list, entities, keywords, topics, waves. */
export function TextExtrasMenuDialog({
  children,
  initialKind = 'list_items',
}: {
  children: ReactNode;
  initialKind?: TextExtrasKind;
}) {
  const { datasetId, options } = useWorkspaceDataset();
  const { columns: metadataColumns, loading: loadingMetadata } =
    useScoringMetadataColumns(datasetId);
  const [open, setOpen] = useState(false);
  const columns = useMemo(
    () =>
      options.map(column => ({
        value: column.name,
        label: column.label || column.name,
        treat_as_wave: false as boolean | null,
      })),
    [options]
  );
  const textColumns = useMemo(
    () => openTextOptionsForScoring(options, metadataColumns),
    [options, metadataColumns]
  );
  const themes = useMemo(() => {
    if (!metadataColumns?.length) return [];
    return themeColumns(
      metadataColumns.map(column => ({
        name: column.name,
        label: column.label || column.name,
        source_text_column: column.source_text_column || undefined,
        coded_multi: Boolean(column.coded_multi),
        multi_response: Boolean(column.multi_response),
        codeframe: column.codeframe || undefined,
      }))
    );
  }, [metadataColumns]);
  const waves = useMemo(() => {
    const source = metadataColumns?.length
      ? metadataColumns.map(column => ({
          value: column.name,
          label: column.label || column.name,
          treat_as_wave: column.treat_as_wave,
        }))
      : columns;
    return wavePickerColumns(source).map(column => ({
      value: column.value,
      label: column.label,
    }));
  }, [columns, metadataColumns]);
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
      <TextExtrasDialog
        datasetId={datasetId || undefined}
        open={open}
        onOpenChange={setOpen}
        textColumns={textColumns.length ? textColumns : [{ value: '', label: emptyLabel }]}
        themeColumns={themes}
        waveColumns={waves}
        weightColumns={columns}
        initialColumn={textColumns[0]?.value}
        initialKind={initialKind}
        onSaved={id => {
          adoptDerivedDataset({ dataset_id: id });
          setOpen(false);
        }}
      />
    </>
  );
}

export function ListItemsMenuDialog({ children }: { children: ReactNode }) {
  return <TextExtrasMenuDialog initialKind="list_items">{children}</TextExtrasMenuDialog>;
}

export function EntityExtractionMenuDialog({ children }: { children: ReactNode }) {
  return <TextExtrasMenuDialog initialKind="entities">{children}</TextExtrasMenuDialog>;
}

export function KeywordsMenuDialog({ children }: { children: ReactNode }) {
  return <TextExtrasMenuDialog initialKind="keywords">{children}</TextExtrasMenuDialog>;
}

export function TopicViewMenuDialog({ children }: { children: ReactNode }) {
  return <TextExtrasMenuDialog initialKind="topics">{children}</TextExtrasMenuDialog>;
}

export function AcrossWavesMenuDialog({ children }: { children: ReactNode }) {
  return <TextExtrasMenuDialog initialKind="wave_trends">{children}</TextExtrasMenuDialog>;
}
