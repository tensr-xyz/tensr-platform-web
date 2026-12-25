'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fetchColumnValues, useOptionalQueryClient } from '@/hooks/api/use-project-data';
import type { ColumnValues } from './filters-panel-logic';
import type { TableBannerRef } from './table-banner-refs';
import {
  isSideBySide,
  mergedChipLabel,
  tableSourceCaption,
  tableSourceOptions,
  toggleSideBySide,
  toggleTableSource,
  withTableSources,
  type TableFilterState,
} from './table-source-logic';

/**
 * "Source" row on Tables for a merged file: all sources merged, one source, or every source side
 * by side. Shows only when the file has a source column with two or more sources.
 */
export function TableSourcePicker({
  datasetId,
  column,
  stub,
  filter,
  banners,
  onFilter,
  onBanners,
}: {
  datasetId: string;
  column: string;
  stub: string;
  filter: TableFilterState;
  banners: TableBannerRef[];
  onFilter: (next: TableFilterState) => void;
  onBanners: (next: TableBannerRef[]) => void;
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

  const options = tableSourceOptions(info, filter, column);
  if (!options) return null;
  const anyActive = options.some(option => option.active);
  const side = isSideBySide(banners, column);
  const total = options.reduce((sum, option) => sum + option.count, 0);

  return (
    <div className="tables-line" role="group" aria-label="Table source">
      <span>Source</span>
      <Button
        type="button"
        className={`tables-chip${anyActive ? '' : ' accent'}`}
        aria-pressed={!anyActive}
        onClick={() => onFilter(withTableSources(filter, column, []))}
      >
        {mergedChipLabel(options)} <span>{total.toLocaleString('en-US')}</span>
      </Button>
      {options.map(option => (
        <Button
          key={option.value}
          type="button"
          className={`tables-chip${option.active ? ' accent' : ''}`}
          aria-pressed={option.active}
          onClick={() => onFilter(toggleTableSource(filter, column, option.value))}
        >
          {option.label} <span>{option.count.toLocaleString('en-US')}</span>
        </Button>
      ))}
      <Button
        type="button"
        className={`tables-chip${side ? ' accent' : ''}`}
        aria-pressed={side}
        disabled={column === stub}
        onClick={() => {
          const next = toggleSideBySide(banners, column, stub);
          onBanners(next);
          // Side by side is every source. A wave filter left on would show only that wave.
          if (isSideBySide(next, column)) onFilter(withTableSources(filter, column, []));
        }}
      >
        Side by side
      </Button>
      <span className="flow-muted">{tableSourceCaption(options, side)}</span>
    </div>
  );
}
