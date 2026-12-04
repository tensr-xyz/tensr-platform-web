import { create } from 'zustand';
import { reportFilterKey, reportFilterParam, type ReportFilter } from '@/lib/report-filter';

/**
 * The report filter in force, per file (TEN-152). The Slides and Overview panes and the
 * table reads under them all read it from here, so one pick re-runs every table.
 * It lives for the session; a reload opens the report unfiltered.
 */
interface ReportFilterState {
  byDataset: Record<string, ReportFilter>;
  set: (datasetId: string, filter: ReportFilter) => void;
  clear: (datasetId: string) => void;
}

export const useReportFilterStore = create<ReportFilterState>(set => ({
  byDataset: {},
  set: (datasetId, filter) =>
    set(state => {
      const next = { ...state.byDataset };
      if (reportFilterKey(filter)) next[datasetId] = filter;
      else delete next[datasetId];
      return { byDataset: next };
    }),
  clear: datasetId =>
    set(state => {
      if (!state.byDataset[datasetId]) return state;
      const next = { ...state.byDataset };
      delete next[datasetId];
      return { byDataset: next };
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
