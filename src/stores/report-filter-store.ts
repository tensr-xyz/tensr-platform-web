import { create } from 'zustand';
import { reportFilterKey, reportFilterParam, type ReportFilter } from '@/lib/report-filter';

/**
 * The report filter in force, per file (TEN-152). The Slides and Overview panes and the
 * table reads under them all read it from here, so one pick re-runs every table.
 * It lives for the session; a reload opens the report unfiltered.
 *
 * `segmentLabelByDataset` remembers when Segments wrote the filter (TEN-149 C3),
 * so the Live value panel can show filter and segment separately.
 */
interface ReportFilterState {
  byDataset: Record<string, ReportFilter>;
  segmentLabelByDataset: Record<string, string>;
  appliedAtByDataset: Record<string, string>;
  set: (
    datasetId: string,
    filter: ReportFilter,
    options?: { segmentLabel?: string | null }
  ) => void;
  clear: (datasetId: string) => void;
}

export const useReportFilterStore = create<ReportFilterState>(set => ({
  byDataset: {},
  segmentLabelByDataset: {},
  appliedAtByDataset: {},
  set: (datasetId, filter, options) =>
    set(state => {
      const next = { ...state.byDataset };
      const segments = { ...state.segmentLabelByDataset };
      const applied = { ...state.appliedAtByDataset };
      if (reportFilterKey(filter)) {
        next[datasetId] = filter;
        const segment = String(options?.segmentLabel || '').trim();
        if (segment) segments[datasetId] = segment;
        else delete segments[datasetId];
        applied[datasetId] = new Date().toISOString();
      } else {
        delete next[datasetId];
        delete segments[datasetId];
        delete applied[datasetId];
      }
      return {
        byDataset: next,
        segmentLabelByDataset: segments,
        appliedAtByDataset: applied,
      };
    }),
  clear: datasetId =>
    set(state => {
      if (
        !state.byDataset[datasetId] &&
        !state.segmentLabelByDataset[datasetId] &&
        !state.appliedAtByDataset[datasetId]
      ) {
        return state;
      }
      const next = { ...state.byDataset };
      const segments = { ...state.segmentLabelByDataset };
      const applied = { ...state.appliedAtByDataset };
      delete next[datasetId];
      delete segments[datasetId];
      delete applied[datasetId];
      return {
        byDataset: next,
        segmentLabelByDataset: segments,
        appliedAtByDataset: applied,
      };
    }),
}));

const NO_FILTER: ReportFilter = [];

export function useReportFilter(datasetId: string | null | undefined): ReportFilter {
  return useReportFilterStore(state => (datasetId && state.byDataset[datasetId]) || NO_FILTER);
}

/** The filter as the API reads it ('' when none): safe to put in a query key. */
export function useReportFilterParam(datasetId: string | null | undefined): string {
  return useReportFilterStore(state =>
    datasetId && state.byDataset[datasetId] ? reportFilterParam(state.byDataset[datasetId]) : ''
  );
}

/** Banner leaf name when Segments applied the filter; empty when Filter or none. */
export function useReportFilterSegmentLabel(datasetId: string | null | undefined): string {
  return useReportFilterStore(state =>
    datasetId ? String(state.segmentLabelByDataset[datasetId] || '').trim() : ''
  );
}

/** ISO time the current filter/segment was applied. */
export function useReportFilterAppliedAt(datasetId: string | null | undefined): string {
  return useReportFilterStore(state =>
    datasetId ? String(state.appliedAtByDataset[datasetId] || '').trim() : ''
  );
}
