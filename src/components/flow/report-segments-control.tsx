'use client';

/**
 * Report → Segments: pick a banner column and apply the same respondent filter
 * Filter uses, so Slides live values, pinned runs and PPTX re-run (TEN-149 C3/C8).
 */
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/rest';
import { bannerHeading, type BannerColumn } from '@/lib/flow-survey';
import {
  isReportFilterActive,
  reportFilterFromBannerColumn,
  type ReportFilter,
} from '@/lib/report-filter';
import { useReportFilterStore } from '@/stores/report-filter-store';

export function applySegmentToReportFilter(
  datasetId: string,
  column: BannerColumn | null,
  store: {
    set: (
      datasetId: string,
      filter: ReportFilter,
      options?: { segmentLabel?: string | null }
    ) => void;
    clear: (datasetId: string) => void;
  } = useReportFilterStore.getState()
): ReportFilter {
  if (!column) {
    store.clear(datasetId);
    return [];
  }
  const filter = reportFilterFromBannerColumn(column);
  if (isReportFilterActive(filter)) {
    store.set(datasetId, filter, { segmentLabel: bannerHeading(column) });
  } else store.clear(datasetId);
  return filter;
}

export function ReportSegmentsControl({
  datasetId,
  columns,
  segmentId,
  onSegmentId,
}: {
  datasetId: string;
  columns: BannerColumn[];
  segmentId: string | null;
  onSegmentId: (id: string | null) => void;
}) {
  if (!columns.length) return null;
  const active = columns.find(column => column.id === segmentId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="flow-btn"
          type="button"
          data-active={segmentId != null}
          data-testid="report-segments-trigger"
        >
          Segments
          {active ? ` · ${bannerHeading(active)}` : ''}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent data-testid="report-segments-menu">
        <DropdownMenuItem
          onSelect={() => {
            onSegmentId(null);
            applySegmentToReportFilter(datasetId, null);
          }}
        >
          All segments
        </DropdownMenuItem>
        {columns.map(column => (
          <DropdownMenuItem
            key={column.id}
            onSelect={() => {
              onSegmentId(column.id);
              applySegmentToReportFilter(datasetId, column);
            }}
          >
            {bannerHeading(column)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
