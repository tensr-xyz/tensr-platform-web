'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fetchColumnValues, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import type { ColumnValues, FlowFilter } from './filters-panel-logic';
import {
  clearSourceFilter,
  sourceCaption,
  sourceChips,
  toggleSourceFilter,
} from './source-strip-logic';
import './source-strip.css';

/**
 * Row of source chips above the Responses sheet for a merged file (Paper
 * "TEN-257 · Responses · Merged source"). Click a source to keep only its rows.
 */
export function SourceStrip({
  datasetId,
  column,
  label,
  filters,
  onChange,
}: {
  datasetId: string;
  column: string;
  label: string;
  filters: FlowFilter[];
  onChange: (next: FlowFilter[]) => void;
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

  const chips = sourceChips(info, filters, column);
  if (!chips) return null;
  const anyActive = chips.some(chip => chip.active);

  return (
    <div className="source-strip" role="group" aria-label={label}>
      <strong>{label}</strong>
      <Button
        type="button"
        className="source-chip"
        data-active={!anyActive || undefined}
        aria-pressed={!anyActive}
        onClick={() => onChange(clearSourceFilter(filters, column))}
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
          onClick={() => onChange(toggleSourceFilter(filters, column, chip.value))}
        >
          {chip.label}
          <span>{chip.count.toLocaleString('en-US')}</span>
        </Button>
      ))}
      <Button
        type="button"
        className="source-chip"
        data-active={!anyActive || undefined}
        aria-pressed={!anyActive}
        onClick={() => onChange(clearSourceFilter(filters, column))}
      >
        Side by side
      </Button>
      <span className="source-strip-sum">{sourceCaption(chips)}</span>
    </div>
  );
}
