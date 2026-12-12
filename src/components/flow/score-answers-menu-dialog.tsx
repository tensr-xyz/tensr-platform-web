'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ScoreAnswersDialog } from '@/components/flow/score-answers-dialog';
import { Button } from '@/components/ui/button';
import { useWorkspaceDataset } from '@/hooks/use-workspace-dataset';
import { adoptDerivedDataset } from '@/lib/adopt-derived-dataset';
import { openTextOptionsForScoring } from '@/lib/score-answers-open-ends';
import type { ClassifierKind } from '@/lib/text-classifier';

/** Search analyses → Text analysis → Sentiment / Classifier opens Score answers. */
export function ScoreAnswersMenuDialog({
  children,
  initialKind = 'sentiment',
}: {
  children: ReactNode;
  initialKind?: ClassifierKind;
}) {
  const { datasetId, options, schema } = useWorkspaceDataset();
  const [open, setOpen] = useState(false);
  const columns = useMemo(
    () => options.map(column => ({ value: column.name, label: column.label || column.name })),
    [options]
  );
  const textColumns = useMemo(() => {
    // Open text only — never fall back to Region / Gender / aware_* (TEN-169 C2).
    return openTextOptionsForScoring(options, schema);
  }, [options, schema]);
  return (
    <>
      <Button type="button" className="contents" onClick={() => setOpen(true)}>
        {children}
      </Button>
      <ScoreAnswersDialog
        datasetId={datasetId || undefined}
        open={open}
        onOpenChange={setOpen}
        textColumns={
          textColumns.length ? textColumns : [{ value: '', label: 'Open a dataset first' }]
        }
        weightColumns={columns}
        contextColumns={columns}
        initialColumn={textColumns[0]?.value}
        initialKind={initialKind}
        onScored={id => {
          adoptDerivedDataset({ dataset_id: id });
          setOpen(false);
        }}
      />
    </>
  );
}

export function SentimentScoreAnswersMenuDialog({ children }: { children: ReactNode }) {
  return <ScoreAnswersMenuDialog initialKind="sentiment">{children}</ScoreAnswersMenuDialog>;
}

export function ClassifierScoreAnswersMenuDialog({ children }: { children: ReactNode }) {
  return <ScoreAnswersMenuDialog initialKind="custom">{children}</ScoreAnswersMenuDialog>;
}
