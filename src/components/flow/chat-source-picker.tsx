'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fetchColumnValues, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import type { ColumnValues } from './filters-panel-logic';
import {
  chatSourceChips,
  clearChatSources,
  sourceCaption,
  toggleChatSideBySide,
  toggleChatSource,
  type ChatSourceSelection,
} from './chat-source-logic';
import './source-strip.css';

/**
 * Source chips above chat for a merged file (TEN-257 C2): one source, the merged
 * file, or every source side by side. Selection becomes `source_scope` on the ask.
 */
export function ChatSourcePicker({
  datasetId,
  column,
  label = 'Source file',
  selection,
  onChange,
}: {
  datasetId: string;
  column: string;
  label?: string;
  selection: ChatSourceSelection;
  onChange: (next: ChatSourceSelection) => void;
}) {
  const queryClient = useOptionalQueryClient();
  const [info, setInfo] = useState<ColumnValues | null>(null);

  useEffect(() => {
    let live = true;
    setInfo(null);
    void fetchColumnValues<ColumnValues>(queryClient, datasetId, column).then(
      body => {
        if (live) setInfo(body);
      },
      () => {
        if (live) setInfo(null);
      }
    );
    return () => {
      live = false;
    };
  }, [queryClient, datasetId, column]);

  const chips = chatSourceChips(info, column, selection);
  if (!chips) return null;
  const anyActive = chips.some(chip => chip.active);

  return (
    <div className="source-strip chat-source-strip" role="group" aria-label={label}>
      <strong>{label}</strong>
      <Button
        type="button"
        className="source-chip"
        data-active={!anyActive || undefined}
        aria-pressed={!anyActive}
        onClick={() => onChange(clearChatSources(selection))}
      >
        All sources
        <span>{chips.reduce((sum, chip) => sum + chip.count, 0).toLocaleString('en-US')}</span>
      </Button>
      {chips.map(chip => (
        <Button
          key={chip.value}
          type="button"
          className="source-chip"
          data-active={chip.active || undefined}
          aria-pressed={chip.active}
          onClick={() => onChange(toggleChatSource(selection, column, chip.value))}
        >
          {chip.label}
          <span>{chip.count.toLocaleString('en-US')}</span>
        </Button>
      ))}
      <Button
        type="button"
        className="source-chip"
        data-active={selection.sideBySide || undefined}
        aria-pressed={selection.sideBySide}
        onClick={() => onChange(toggleChatSideBySide(selection))}
      >
        Side by side
      </Button>
      <span className="source-strip-sum">{sourceCaption(chips)}</span>
    </div>
  );
}
