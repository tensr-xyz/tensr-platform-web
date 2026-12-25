'use client';

import { useContext, useSyncExternalStore } from 'react';
import {
  QueryClient,
  QueryClientContext,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  applyServerPins,
  pinsFromRuns,
  rememberReportRuns,
  shareRequest,
  type RunSummary,
} from '@/components/flow/report-pins';
import { outputRuns, uniqueRuns, type OutputRun } from '@/components/flow/report-output-runs';
import { previewPageUrl } from '@/lib/dataset-open';
import { flowJson } from '@/lib/flow-api';
import { getFreshQueryData, PROJECT_STALE_MS, projectQueryKeys } from '@/lib/project-query-cache';
import { subscribeSurveyPassLive, surveyPassOverviewEpoch } from '@/lib/survey-pass-live';
import { getSessionMe } from '@/lib/session-me-cache';
import { tableBookPath } from '@/lib/report-filter';
import { tableListPath } from '@/lib/report-table-options';
import { useReportFilterParam } from '@/stores/report-filter-store';

/** A poll that ignores abort must not leave a slide on Preparing table (TEN-287 C2). */
function settleOnAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    const err = new Error('The table request timed out');
    err.name = 'TimeoutError';
    return Promise.reject(err);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      const err = new Error('The table request timed out');
      err.name = 'TimeoutError';
      reject(err);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    work.then(
      value => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      err => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export type DatasetColumnsPayload = {
  columns?: {
    name?: string;
    label?: string | null;
    type?: string;
    value_labels?: Record<string, string> | null;
    measure?: string;
    n_unique?: number | null;
    n_rows?: number | null;
    multi_response?: boolean;
    role?: string | null;
    producing_operation?: string | null;
    source_text_column?: string | null;
    open_end?: boolean | null;
  }[];
};

export type ProjectOverviewPayload = {
  ok?: boolean;
  stamps_pending?: boolean;
  tables?: {
    spec_id?: string;
    label?: string;
    dataset_id?: string;
    filename?: string;
    table_number?: number | null;
    stale?: boolean;
    detail?: string;
    missing_questions?: string[];
  }[];
  findings?: { id: string; title: string; number?: number | null }[];
  runs?: { id?: string; dataset_id?: string; in_report?: boolean; report_pin?: unknown }[];
};

export type ChatSessionRow = {
  session_id: string;
  title?: string;
  updated_at?: string;
  /** An asker asked the owner to check this chat. */
  check_requested?: boolean;
  check_requested_by?: string;
};

export type ReportDocumentPayload = {
  document?: Record<string, unknown> | null;
  has_document?: boolean;
};

function overviewPath(projectId: string, fileKey: string): string {
  return `/api/projects/${projectId}/overview${
    fileKey ? `?dataset_ids=${encodeURIComponent(fileKey)}` : ''
  }`;
}

export function useDatasetColumns(datasetId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.columns(datasetId || ''),
    queryFn: () => flowJson<DatasetColumnsPayload>(`/datasets/${datasetId}/metadata`),
    enabled: Boolean(datasetId),
    staleTime: PROJECT_STALE_MS.columns,
    refetchOnMount: false,
  });
}

/** 5xx: one retry. 4xx: never. Other network blips: up to three. */
export function shouldRetryProjectQuery(failureCount: number, error: unknown): boolean {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;
  if (status >= 400 && status < 500) return false;
  if (status >= 500) return failureCount < 1;
  return failureCount < 3;
}

export function useProjectOverview(
  projectId: string | undefined | null,
  fileKey: string,
  enabled = true,
  options?: { refetchInterval?: number | false }
) {
  const path = overviewPath(projectId || '', fileKey);
  // A survey pass that stops (finished or failed) bumps this, so Report does not
  // keep the overview cached before the tables landed (TEN-130).
  const overviewEpoch = useSyncExternalStore(
    subscribeSurveyPassLive,
    surveyPassOverviewEpoch,
    () => 0
  );
  return useQuery({
    queryKey: projectQueryKeys.overview(projectId || '', fileKey, overviewEpoch),
    // shareRequest collapses Report + Outputs + this hook when they race.
    queryFn: () =>
      shareRequest(path, () =>
        flowJson<ProjectOverviewPayload>(path, {
          signal: AbortSignal.timeout(30_000),
        })
      ),
    enabled: Boolean(projectId) && enabled,
    staleTime: PROJECT_STALE_MS.tables,
    refetchOnMount: false,
    refetchInterval: options?.refetchInterval,
    retry: shouldRetryProjectQuery,
  });
}

export function useProjectSessions(projectId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.sessions(projectId || ''),
    queryFn: async () => {
      const page = await flowJson<{ sessions?: ChatSessionRow[] }>(
        `/api/projects/${projectId}/sessions`,
        { signal: AbortSignal.timeout(15000) }
      );
      return page.sessions || [];
    },
    enabled: Boolean(projectId),
    staleTime: PROJECT_STALE_MS.sessions,
    refetchOnMount: true,
  });
}

/**
 * Client bound for report/document. Must stay well above a cold/gateway blip so
 * Slides never flips to "Couldn't load this report" just because the GET is slow
 * (TEN-287 Fails-if: Coffee stayed pending at 15 s). Hard failures still surface
 * via network/HTTP errors; this is not a substitute for a fast API.
 */
export const REPORT_DOCUMENT_CLIENT_TIMEOUT_MS = 120_000;

/** One file's stored Report, through the same cache the Report tab reads. */
export function fetchReportDocument(
  client: QueryClient,
  datasetId: string
): Promise<ReportDocumentPayload> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.reportDocument(datasetId),
    queryFn: () =>
      flowJson<ReportDocumentPayload>(`/datasets/${datasetId}/report/document`, {
        signal: AbortSignal.timeout(REPORT_DOCUMENT_CLIENT_TIMEOUT_MS),
      }),
    staleTime: PROJECT_STALE_MS.report,
  });
}

export function useReportDocument(
  datasetId: string | undefined | null,
  options?: { refetchInterval?: number | false }
) {
  return useQuery({
    queryKey: projectQueryKeys.reportDocument(datasetId || ''),
    queryFn: () =>
      flowJson<ReportDocumentPayload>(`/datasets/${datasetId}/report/document`, {
        // Upper bound only — never the old 15 s abort that turned slow into error.
        signal: AbortSignal.timeout(REPORT_DOCUMENT_CLIENT_TIMEOUT_MS),
      }),
    enabled: Boolean(datasetId),
    staleTime: PROJECT_STALE_MS.report,
    refetchOnMount: true,
    refetchInterval: options?.refetchInterval,
    // One hard failure must surface Retry, not spin on Loading pages… (TEN-287).
    retry: false,
  });
}

export function usePageTableBook(
  datasetId: string | undefined | null,
  pageId: string,
  specId: string
) {
  // A report filter re-runs the table on the kept respondents; its books are cached apart.
  const reportFilter = useReportFilterParam(datasetId);
  return useQuery({
    queryKey: [...projectQueryKeys.pageTable(datasetId || '', pageId, specId), reportFilter],
    queryFn: async ({ signal }) => {
      const { asPendingTablePayload, isUsableTableBook, resolveTablePayload } =
        await import('@/lib/tables-async');
      const { flowFetch, readableApiError } = await import('@/lib/flow-api');
      // Filtered opens may queue (202) on the gateway; allow time to poll the worker
      // instead of treating a cold re-tabulate as a hard 30s failure (TEN-287).
      const timeout = AbortSignal.timeout(reportFilter ? 120_000 : 30_000);
      const combined =
        typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : timeout;
      const path = tableBookPath(datasetId || '', specId, reportFilter);
      const response = await flowFetch(path, { signal: combined });
      const text = await response.text();
      let body: Record<string, unknown> = {};
      if (text.trim()) {
        try {
          body = JSON.parse(text) as Record<string, unknown>;
        } catch {
          const err = new Error(readableApiError(text, response.statusText, response.status));
          (err as Error & { status?: number }).status = response.status;
          throw err;
        }
      }
      if (!response.ok && response.status !== 202) {
        const err = new Error(readableApiError(text, response.statusText, response.status));
        (err as Error & { status?: number }).status = response.status;
        throw err;
      }
      if (isUsableTableBook(body)) return body;
      const pending = asPendingTablePayload(body, response.status);
      const opened = pending
        ? resolveTablePayload(pending, { signal: combined, httpStatus: response.status })
        : resolveTablePayload(body, { signal: combined, httpStatus: response.status });
      return settleOnAbort(opened, combined);
    },
    enabled: Boolean(datasetId && pageId && specId),
    staleTime: PROJECT_STALE_MS.page,
    refetchOnMount: true,
    retry: false,
  });
}

/** Page id used for books read on behalf of live text, so they share one cache entry per table. */
export const LIVE_TEXT_PAGE_ID = 'live-text';

/** True when a table read failed because the table is gone or was built on older data. */
export function isTableGoneError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === 404 || status === 409;
}

/**
 * The current book for each saved table that live text reads. Uses the same cache
 * as the page tables, so a new filter or wave that refreshes them refreshes these.
 */
export function useLiveTextBooks(datasetId: string | undefined | null, specIds: string[]) {
  const reportFilter = useReportFilterParam(datasetId);
  return useQueries({
    queries: specIds.map(specId => ({
      queryKey: [
        ...projectQueryKeys.pageTable(datasetId || '', LIVE_TEXT_PAGE_ID, specId),
        reportFilter,
      ],
      queryFn: async ({ signal }: { signal?: AbortSignal }) => {
        const { asPendingTablePayload, isUsableTableBook, resolveTablePayload } =
          await import('@/lib/tables-async');
        const { flowFetch, readableApiError } = await import('@/lib/flow-api');
        const timeout = AbortSignal.timeout(reportFilter ? 120_000 : 30_000);
        const combined =
          typeof AbortSignal.any === 'function'
            ? AbortSignal.any([signal, timeout].filter(Boolean) as AbortSignal[])
            : timeout;
        const response = await flowFetch(tableBookPath(datasetId || '', specId, reportFilter), {
          signal: combined,
        });
        const text = await response.text();
        let body: Record<string, unknown> = {};
        if (text.trim()) {
          try {
            body = JSON.parse(text) as Record<string, unknown>;
          } catch {
            const err = new Error(readableApiError(text, response.statusText, response.status));
            (err as Error & { status?: number }).status = response.status;
            throw err;
          }
        }
        if (!response.ok && response.status !== 202) {
          const err = new Error(readableApiError(text, response.statusText, response.status));
          (err as Error & { status?: number }).status = response.status;
          throw err;
        }
        if (isUsableTableBook(body)) return body;
        const pending = asPendingTablePayload(body, response.status);
        const opened = pending
          ? resolveTablePayload(pending, { signal: combined, httpStatus: response.status })
          : resolveTablePayload(body, { signal: combined, httpStatus: response.status });
        return settleOnAbort(opened, combined);
      },
      enabled: Boolean(datasetId && specId),
      staleTime: PROJECT_STALE_MS.page,
      retry: (count: number, error: unknown) => !isTableGoneError(error) && count < 2,
    })),
  });
}

let standaloneClient: QueryClient | null = null;

/**
 * The shared client when a provider is mounted; a private one otherwise (isolated
 * renders), so a read never throws for lack of a provider.
 */
export function useOptionalQueryClient(): QueryClient {
  const client = useContext(QueryClientContext);
  if (client) return client;
  standaloneClient ||= new QueryClient();
  return standaloneClient;
}

/** Whole-file column metadata (GET /datasets/:id/metadata). Callers narrow T to what they read. */
export type DatasetMetadataPayload = DatasetColumnsPayload & Record<string, unknown>;

/**
 * Cached reads for the Tables and Report tabs. Each goes through fetchQuery, so a fresh
 * entry costs no request, two callers share one in-flight request, and an invalidated
 * entry refetches. Errors are rethrown as-is (never cached).
 */
export function fetchDatasetMetadata<T = DatasetMetadataPayload>(
  client: QueryClient,
  datasetId: string
): Promise<T> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.columns(datasetId),
    queryFn: () => flowJson<T>(`/datasets/${datasetId}/metadata`),
    staleTime: PROJECT_STALE_MS.columns,
    retry: false,
  }) as Promise<T>;
}

export function fetchDatasetTableList<T = { specs?: Record<string, unknown>[] }>(
  client: QueryClient,
  datasetId: string
): Promise<T> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.tableList(datasetId),
    queryFn: () => flowJson<T>(`/datasets/${datasetId}/tables`),
    staleTime: PROJECT_STALE_MS.tables,
    retry: false,
  }) as Promise<T>;
}

/** Saved tables of a project, for the Report editor's table source picker. */
/**
 * Saved tables of one file. `acrossVersions` also lists tables saved on other versions of the
 * project's file, so a version made before saved work was carried still shows the project's
 * tables (the Report's table picker). The key keeps `tableList` and the file id first, so a
 * change to the file refreshes both.
 */
export function useDatasetTableList(
  datasetId: string | undefined | null,
  options: { acrossVersions?: boolean; fileIds?: readonly string[] } = {}
) {
  const across = Boolean(options.acrossVersions);
  const fileIds = [
    ...new Set((options.fileIds || []).map(id => String(id || '').trim()).filter(Boolean)),
  ].sort();
  const fileKey = fileIds.join(',');
  return useQuery({
    queryKey: across
      ? ([...projectQueryKeys.tableList(datasetId || ''), 'acrossVersions', fileKey] as const)
      : projectQueryKeys.tableList(datasetId || ''),
    queryFn: () =>
      flowJson<{ specs?: Record<string, unknown>[] }>(
        tableListPath(datasetId || '', across, fileIds),
        {
          signal: AbortSignal.timeout(30_000),
        }
      ),
    enabled: Boolean(datasetId),
    staleTime: PROJECT_STALE_MS.tables,
    retry: false,
  });
}

export function fetchDatasetBannerBooks<T = { books?: unknown[] }>(
  client: QueryClient,
  datasetId: string
): Promise<T> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.bannerBooks(datasetId),
    queryFn: () => flowJson<T>(`/datasets/${datasetId}/banner-books`),
    staleTime: PROJECT_STALE_MS.tables,
    retry: false,
  }) as Promise<T>;
}

export function fetchDatasetAudiencesCached(
  client: QueryClient,
  datasetId: string
): Promise<DatasetAudiencesPayload> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.audiences(datasetId),
    queryFn: () => fetchDatasetAudiences(datasetId),
    staleTime: PROJECT_STALE_MS.details,
    retry: false,
  });
}

/** Distinct values of one column; shared by nets, filters, value pickers and previews. */
export function fetchColumnValues<T = { values?: string[] }>(
  client: QueryClient,
  datasetId: string,
  column: string,
  path?: string
): Promise<T> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.columnValues(datasetId, column),
    queryFn: () =>
      flowJson<T>(path || `/datasets/${datasetId}/columns/${encodeURIComponent(column)}/values`),
    staleTime: PROJECT_STALE_MS.columns,
    retry: false,
  }) as Promise<T>;
}

export function fetchColumnDependencies<T = Record<string, unknown>>(
  client: QueryClient,
  datasetId: string,
  column: string
): Promise<T> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.columnDependencies(datasetId, column),
    queryFn: () =>
      flowJson<T>(`/datasets/${datasetId}/columns/${encodeURIComponent(column)}/dependencies`),
    staleTime: PROJECT_STALE_MS.columns,
    retry: false,
  }) as Promise<T>;
}

/** One saved table's tabulated book, cached per file + spec. */
export function fetchTableBook(
  client: QueryClient,
  datasetId: string,
  specId: string,
  options: {
    timeoutMs?: number;
    onPending?: (run: { status?: string; result?: unknown } | null) => void;
  } = {}
): Promise<Record<string, unknown>> {
  const key = projectQueryKeys.tableBook(datasetId, specId);
  // Drop a prior failed open so a second click retries the network (TEN-253 C11).
  const prior = client.getQueryState(key);
  if (prior?.status === 'error') {
    client.removeQueries({ queryKey: key, exact: true });
  }
  return client.fetchQuery({
    queryKey: key,
    queryFn: async () => {
      const { asPendingTablePayload, isUsableTableBook, resolveTablePayload } =
        await import('@/lib/tables-async');
      const { flowFetch, readableApiError } = await import('@/lib/flow-api');
      const path = `/datasets/${datasetId}/tables/${encodeURIComponent(specId)}`;
      const init = options.timeoutMs
        ? { signal: AbortSignal.timeout(options.timeoutMs) }
        : undefined;

      const loadOnce = async (): Promise<Record<string, unknown>> => {
        if (init?.signal?.aborted) {
          const err = new Error('The table request timed out');
          err.name = 'TimeoutError';
          throw err;
        }
        const response = await flowFetch(path, init);
        const text = await response.text();
        let body: Record<string, unknown> = {};
        if (text.trim()) {
          try {
            body = JSON.parse(text) as Record<string, unknown>;
          } catch {
            const err = new Error(readableApiError(text, response.statusText, response.status));
            (err as Error & { status?: number }).status = response.status;
            throw err;
          }
        }
        // 202 Accepted is success for the queue; never treat it as a hard failure (TEN-253 C11).
        if (!response.ok && response.status !== 202) {
          const err = new Error(readableApiError(text, response.statusText, response.status));
          (err as Error & { status?: number }).status = response.status;
          throw err;
        }
        // A usable book on 202 is rare; prefer it over polling a run_id on the same payload.
        if (isUsableTableBook(body)) {
          return body;
        }
        const pending = asPendingTablePayload(body, response.status);
        const opened = pending
          ? resolveTablePayload(pending, {
              signal: init?.signal,
              httpStatus: response.status,
              onPending: options.onPending,
            })
          : resolveTablePayload(body, {
              signal: init?.signal,
              httpStatus: response.status,
              onPending: options.onPending,
            });
        return init?.signal ? settleOnAbort(opened, init.signal) : opened;
      };

      // Worker may finish into the table-book cache while the analysis-run result stays thin
      // or the run row is marked failed after a cache write (TEN-253 C11 / QA coded stubs).
      // Several GETs so a warm cache hit opens after a cold worker (TEN-287 T6 Fails-if);
      // keep fingerprint 409 for rebuild. 400 (missing columns) stops immediately.
      // Brief pauses between attempts avoid hammering.
      const maxAttempts = 8;
      let book: Record<string, unknown> | undefined;
      let lastErr: unknown;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          book = await loadOnce();
          if (isUsableTableBook(book)) return book;
        } catch (err) {
          lastErr = err;
          const status = (err as Error & { status?: number })?.status;
          if (status === 409 || status === 400) throw err;
          if (status !== 202 && status !== 500) throw err;
        }
        if (attempt + 1 < maxAttempts) {
          await new Promise<void>(resolve => {
            setTimeout(resolve, Math.min(250 * (attempt + 1), 1500));
          });
        }
      }
      if (book && isUsableTableBook(book)) return book;
      if (lastErr instanceof Error) throw lastErr;
      const err = new Error('Tensr could not open that saved table. Try again in a moment.');
      (err as Error & { status?: number }).status = 202;
      throw err;
    },
    staleTime: PROJECT_STALE_MS.tables,
    retry: false,
  });
}

/** Chat sessions for one project (the rail). Shares the key with useProjectSessions. */
export function fetchProjectSessions(
  client: QueryClient,
  projectId: string
): Promise<ChatSessionRow[]> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.sessions(projectId),
    queryFn: async () => {
      const page = await flowJson<{ sessions?: ChatSessionRow[] }>(
        `/api/projects/${projectId}/sessions`,
        { signal: AbortSignal.timeout(15000) }
      );
      return page.sessions || [];
    },
    staleTime: PROJECT_STALE_MS.sessions,
    retry: false,
  });
}

/** Books already cached and fresh for these specs; the rest still need a request. */
export function splitCachedTableBooks<T extends { datasetId: string; specId: string }>(
  client: QueryClient,
  rows: T[]
): { cached: Map<string, Record<string, unknown>>; missing: T[] } {
  const cached = new Map<string, Record<string, unknown>>();
  const missing: T[] = [];
  for (const row of rows) {
    const book = getFreshQueryData<Record<string, unknown>>(
      client,
      projectQueryKeys.tableBook(row.datasetId, row.specId),
      PROJECT_STALE_MS.tables
    );
    if (book) cached.set(row.specId, book);
    else missing.push(row);
  }
  return { cached, missing };
}

export function seedTableBook(
  client: QueryClient,
  datasetId: string,
  specId: string,
  book: Record<string, unknown>
): void {
  client.setQueryData(projectQueryKeys.tableBook(datasetId, specId), book);
}

/** Prefetch the heavy reads a tab needs so a hover/switch paints from cache. */
export async function prefetchProjectTab(
  client: QueryClient,
  tab: string,
  args: { projectId: string; datasetId?: string; fileKey?: string }
): Promise<void> {
  const { projectId, datasetId, fileKey = '' } = args;
  if (!projectId) return;
  const jobs: Promise<unknown>[] = [];
  if (
    tab === 'chat' ||
    tab === 'details' ||
    tab === 'responses' ||
    tab === 'tables' ||
    tab === 'report'
  ) {
    if (datasetId) {
      jobs.push(
        client.prefetchQuery({
          queryKey: projectQueryKeys.columns(datasetId),
          queryFn: () => flowJson<DatasetColumnsPayload>(`/datasets/${datasetId}/metadata`),
          staleTime: PROJECT_STALE_MS.columns,
        })
      );
    }
  }
  if (tab === 'details') {
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.contextDocs(projectId),
        queryFn: () => fetchProjectContextDocs(projectId),
        staleTime: PROJECT_STALE_MS.details,
      }),
      client.prefetchQuery({
        queryKey: projectQueryKeys.members(projectId),
        queryFn: () => fetchProjectMembers(projectId),
        staleTime: PROJECT_STALE_MS.details,
      }),
      client.prefetchQuery({
        queryKey: projectQueryKeys.me(),
        queryFn: fetchMe,
        staleTime: PROJECT_STALE_MS.session,
      }),
      (async () => {
        await client.prefetchQuery({
          queryKey: projectQueryKeys.detail(projectId),
          queryFn: () => fetchProjectDetail(projectId),
          staleTime: PROJECT_STALE_MS.details,
        });
        const page = client.getQueryData<ProjectDetailPayload>(projectQueryKeys.detail(projectId));
        if (page) {
          client.setQueryData(projectQueryKeys.datasets(projectId), page.datasets || []);
        }
      })()
    );
    if (datasetId) {
      jobs.push(
        client.prefetchQuery({
          queryKey: projectQueryKeys.preview(datasetId),
          queryFn: () => fetchDatasetPreview(datasetId),
          staleTime: PROJECT_STALE_MS.columns,
        }),
        client.prefetchQuery({
          queryKey: projectQueryKeys.audiences(datasetId),
          queryFn: () => fetchDatasetAudiences(datasetId),
          staleTime: PROJECT_STALE_MS.details,
        })
      );
    }
  }
  if (tab === 'chat') {
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.sessions(projectId),
        queryFn: async () => {
          const page = await flowJson<{ sessions?: ChatSessionRow[] }>(
            `/api/projects/${projectId}/sessions`,
            { signal: AbortSignal.timeout(15000) }
          );
          return page.sessions || [];
        },
        staleTime: PROJECT_STALE_MS.sessions,
      })
    );
  }
  if (tab === 'tables' && datasetId) {
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.tableList(datasetId),
        queryFn: () => flowJson(`/datasets/${datasetId}/tables`),
        staleTime: PROJECT_STALE_MS.tables,
      }),
      client.prefetchQuery({
        queryKey: projectQueryKeys.bannerBooks(datasetId),
        queryFn: () => flowJson(`/datasets/${datasetId}/banner-books`),
        staleTime: PROJECT_STALE_MS.tables,
      }),
      client.prefetchQuery({
        queryKey: projectQueryKeys.audiences(datasetId),
        queryFn: () => fetchDatasetAudiences(datasetId),
        staleTime: PROJECT_STALE_MS.details,
      })
    );
  }
  // Named file ids only — an empty fileKey forces the owner-scan overview (TEN-55).
  if ((tab === 'report' || tab === 'tables') && fileKey) {
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.overview(projectId, fileKey, surveyPassOverviewEpoch()),
        queryFn: () => flowJson<ProjectOverviewPayload>(overviewPath(projectId, fileKey)),
        staleTime: PROJECT_STALE_MS.tables,
        retry: shouldRetryProjectQuery,
      })
    );
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.outputs(projectId, fileKey),
        queryFn: async () => {
          const files = fileKey
            ? fileKey
                .split(',')
                .filter(Boolean)
                .map(id => ({ id, name: id }))
            : [];
          const payload = await fetchProjectOutputs(projectId, files);
          rememberReportRuns(projectId, payload.raw);
          applyServerPins(projectId, pinsFromRuns(payload.raw));
          return payload;
        },
        staleTime: PROJECT_STALE_MS.outputs,
      })
    );
    if (datasetId) {
      jobs.push(
        client.prefetchQuery({
          queryKey: projectQueryKeys.reportDocument(datasetId),
          queryFn: () =>
            flowJson<ReportDocumentPayload>(`/datasets/${datasetId}/report/document`, {
              signal: AbortSignal.timeout(REPORT_DOCUMENT_CLIENT_TIMEOUT_MS),
            }),
          staleTime: PROJECT_STALE_MS.report,
        })
      );
    }
  }
  if (tab === 'responses' && datasetId) {
    const pageKey = responsesSheetPageKey(0, 50);
    jobs.push(
      client.prefetchQuery({
        queryKey: projectQueryKeys.sheetPage(datasetId, pageKey),
        queryFn: () => fetchResponsesSheetPage(datasetId, 0, 50),
        staleTime: PROJECT_STALE_MS.columns,
      })
    );
  }
  await Promise.all(jobs);
  if (tab === 'report' && datasetId && fileKey) {
    // Overview is in cache now: open the live tables so the Report paints them at once.
    await prefetchReportTableBooks(client, projectId, fileKey, datasetId);
  }
}

/** Max tables opened by a hover prefetch; the Report itself loads the rest. */
const PREFETCH_BOOK_LIMIT = 12;

/**
 * Prefetch live Report books via per-table GET.
 *
 * POST tables/open only classifies (deferred, no book). Waiting on it before
 * every GET added a full round-trip with nothing to seed (TEN-55).
 */
export async function prefetchReportTableBooks(
  client: QueryClient,
  projectId: string,
  fileKey: string,
  datasetId: string
): Promise<void> {
  const overview = client.getQueryData<ProjectOverviewPayload>(
    projectQueryKeys.overview(projectId, fileKey, surveyPassOverviewEpoch())
  );
  if (!overview?.ok || !Array.isArray(overview.tables)) return;
  const live = overview.tables
    .filter(row => row.spec_id && !row.stale)
    .map(row => ({
      specId: String(row.spec_id),
      datasetId: String(row.dataset_id || datasetId),
    }));
  const { missing } = splitCachedTableBooks(client, live);
  const batch = missing.slice(0, PREFETCH_BOOK_LIMIT);
  if (!batch.length) return;
  await Promise.all(
    batch.map(row =>
      fetchTableBook(client, row.datasetId, row.specId, { timeoutMs: 30_000 }).catch(() => null)
    )
  );
}

export function usePrefetchProjectTab() {
  const client = useQueryClient();
  return (tab: string, args: { projectId: string; datasetId?: string; fileKey?: string }) => {
    void prefetchProjectTab(client, tab, args);
  };
}

export type ProjectContextDoc = {
  id?: string;
  name?: string;
  kind?: string;
  text?: string;
  excerpt?: string;
  updated_at?: string;
};

export type ProjectMemberRow = { user_id: string; role?: string };

export type MePayload = {
  email?: string;
  user?: { id?: string; email?: string; name?: string };
  user_id?: string;
  active_organization?: { id?: string; name?: string };
};

export type DatasetPreviewPayload = {
  rows?: unknown[][];
  headers?: string[];
};

export type DatasetAudiencesPayload = {
  audiences?: {
    name?: string;
    label?: string;
    description?: string;
    filter?: { combine?: string; filters?: unknown[] };
    n?: number;
    n_total?: number;
    share?: number;
    weighted_share?: number | null;
    projected_people?: number | null;
    used_in?: number;
  }[];
  unmatched?: string[];
};

export type ProjectDetailPayload = {
  project?: {
    id?: string;
    name?: string;
    ai_enabled?: boolean;
    ai_settings?: unknown;
    highlight?: unknown;
    [key: string]: unknown;
  };
  datasets?: unknown[];
};

/** Shared fetchers so every caller hits the same TanStack Query key. */
export function fetchMe(): Promise<MePayload> {
  // Same session slot as auth fetchMeProfile — one /api/me on the wire.
  return getSessionMe(() => flowJson<MePayload>('/api/me'));
}

export async function fetchProjectMembers(projectId: string): Promise<ProjectMemberRow[]> {
  const page = await flowJson<{ members?: ProjectMemberRow[] }>(
    `/api/projects/${projectId}/members`
  );
  return page.members || [];
}

export async function fetchProjectContextDocs(projectId: string): Promise<ProjectContextDoc[]> {
  const page = await flowJson<{ docs?: ProjectContextDoc[] }>(
    `/api/projects/${projectId}/context-docs`
  );
  return page.docs || [];
}

export function fetchDatasetAudiences(datasetId: string): Promise<DatasetAudiencesPayload> {
  return flowJson<DatasetAudiencesPayload>(`/datasets/${datasetId}/audiences`);
}

export function fetchDatasetPreview(datasetId: string): Promise<DatasetPreviewPayload> {
  return flowJson<DatasetPreviewPayload>(
    `/datasets/${datasetId}/preview?limit=60&offset=0&slim=true`
  );
}

export function fetchProjectDetail(projectId: string): Promise<ProjectDetailPayload> {
  return flowJson<ProjectDetailPayload>(`/api/projects/${projectId}`);
}

/** Tips-only workspace file list. Shared across home / Datasets; skipped on project tabs. */
export async function fetchWorkspaceDatasets(): Promise<unknown[]> {
  const page = await flowJson<unknown[] | { datasets?: unknown[] }>('/datasets?scope=all');
  return Array.isArray(page) ? page : page.datasets || [];
}

export function ensureWorkspaceDatasets(client: QueryClient): Promise<unknown[]> {
  return client.ensureQueryData({
    queryKey: projectQueryKeys.workspaceDatasets(),
    queryFn: fetchWorkspaceDatasets,
    staleTime: PROJECT_STALE_MS.details,
  });
}

/** Ensure one in-flight / cached read for session profile. */
export function ensureMe(client: QueryClient): Promise<MePayload> {
  return client.ensureQueryData({
    queryKey: projectQueryKeys.me(),
    queryFn: fetchMe,
    staleTime: PROJECT_STALE_MS.session,
  });
}

/** One /api/projects/:id fetch shared by shell, Details, and tab prefetch. */
export function ensureProjectDetail(
  client: QueryClient,
  projectId: string
): Promise<ProjectDetailPayload> {
  return client.ensureQueryData({
    queryKey: projectQueryKeys.detail(projectId),
    queryFn: () => fetchProjectDetail(projectId),
    staleTime: PROJECT_STALE_MS.details,
  });
}

/** Read /api/projects/:id again, skipping the cache, after a version is saved or undone. */
export function refreshProjectDetail(
  client: QueryClient,
  projectId: string
): Promise<ProjectDetailPayload> {
  return client.fetchQuery({
    queryKey: projectQueryKeys.detail(projectId),
    queryFn: () => fetchProjectDetail(projectId),
    staleTime: 0,
  });
}

export function ensureProjectMembers(
  client: QueryClient,
  projectId: string
): Promise<ProjectMemberRow[]> {
  return client.ensureQueryData({
    queryKey: projectQueryKeys.members(projectId),
    queryFn: () => fetchProjectMembers(projectId),
    staleTime: PROJECT_STALE_MS.details,
  });
}

export function useProjectDetail(projectId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.detail(projectId || ''),
    queryFn: () => fetchProjectDetail(projectId || ''),
    enabled: Boolean(projectId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

/** Project-scoped dataset list (seeded from /api/projects/:id). */
export function useProjectDatasets(projectId: string | undefined | null) {
  const client = useQueryClient();
  return useQuery({
    queryKey: projectQueryKeys.datasets(projectId || ''),
    queryFn: async () => {
      const page = await ensureProjectDetail(client, projectId || '');
      return page.datasets || [];
    },
    enabled: Boolean(projectId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useDatasetAudiences(datasetId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.audiences(datasetId || ''),
    queryFn: () => fetchDatasetAudiences(datasetId || ''),
    enabled: Boolean(datasetId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useProjectContextDocs(projectId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.contextDocs(projectId || ''),
    queryFn: () => fetchProjectContextDocs(projectId || ''),
    enabled: Boolean(projectId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useProjectMembers(projectId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.members(projectId || ''),
    queryFn: () => fetchProjectMembers(projectId || ''),
    enabled: Boolean(projectId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useMe(enabled = true) {
  return useQuery({
    queryKey: projectQueryKeys.me(),
    queryFn: fetchMe,
    enabled,
    staleTime: PROJECT_STALE_MS.session,
    refetchOnMount: false,
  });
}

export function useOrganizationMembers(orgId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.orgMembers(orgId || ''),
    queryFn: async () => {
      const body = await flowJson<{ members?: Record<string, unknown>[] }>(
        `/api/organizations/${orgId}/members`
      );
      return body.members || [];
    },
    enabled: Boolean(orgId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useOrganizationDetail(orgId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.orgDetail(orgId || ''),
    queryFn: () =>
      flowJson<{ organization?: { ai_enabled?: boolean } }>(`/api/organizations/${orgId}`),
    enabled: Boolean(orgId),
    staleTime: PROJECT_STALE_MS.details,
    refetchOnMount: false,
  });
}

export function useDatasetPreview(datasetId: string | undefined | null) {
  return useQuery({
    queryKey: projectQueryKeys.preview(datasetId || ''),
    queryFn: () => fetchDatasetPreview(datasetId || ''),
    enabled: Boolean(datasetId),
    staleTime: PROJECT_STALE_MS.columns,
    refetchOnMount: false,
  });
}

export type ResponsesSheetPagePayload = {
  columns: {
    name?: string;
    label?: string | null;
    value_labels?: Record<string, string> | null;
    measure?: string;
    role?: string | null;
    [key: string]: unknown;
  }[];
  headers: string[];
  variableNames: string[];
  rows: unknown[][];
  n: number;
};

/** Stable page slot for the Responses sheet grid (offset + filter set + page size). */
export function responsesSheetPageKey(offset: number, limit: number, filtersKey = '[]'): string {
  return `${Math.max(0, offset)}:${Math.max(1, limit)}:${filtersKey}`;
}

export async function fetchResponsesSheetPage(
  datasetId: string,
  offset: number,
  limit: number
): Promise<ResponsesSheetPagePayload> {
  const page = await flowJson<{
    rows?: unknown[][];
    headers?: string[];
    variable_names?: string[];
    n_rows?: number;
    columns?: ResponsesSheetPagePayload['columns'];
  }>(previewPageUrl(datasetId, offset, limit));
  return {
    columns: page.columns || [],
    headers: page.headers || [],
    variableNames: page.variable_names || [],
    rows: page.rows || [],
    n: page.n_rows || 0,
  };
}

/**
 * Responses sheet grid pages. Cached by dataset + page slot so tab switches and
 * revisits paint from the shared query cache instead of a module Map.
 */
export function useResponsesSheetPage(
  datasetId: string | undefined | null,
  offset: number,
  limit: number,
  filtersKey = '[]',
  enabled = true
) {
  const pageKey = responsesSheetPageKey(offset, limit, filtersKey);
  return useQuery({
    queryKey: projectQueryKeys.sheetPage(datasetId || '', pageKey),
    queryFn: () => fetchResponsesSheetPage(datasetId || '', offset, limit),
    enabled: Boolean(datasetId) && enabled,
    staleTime: PROJECT_STALE_MS.columns,
    refetchOnMount: false,
    retry: (failureCount, error) => shouldRetryProjectQuery(failureCount, error),
    retryDelay: attempt => (attempt === 0 ? 1200 : 2000),
  });
}

export type ProjectOutputsPayload = {
  raw: RunSummary[];
  runs: OutputRun[];
};

export type ProjectOutputFile = { id: string; name: string };

/** Joined dataset ids — same shape as the Report overview fileKey. */
export function projectOutputsFileKey(files: ProjectOutputFile[]): string {
  return files
    .map(file => file.id)
    .filter(Boolean)
    .join(',');
}

/**
 * Load the Outputs list once per project+files set. Prefer overview runs; fall
 * back to per-file /runs when overview has none.
 */
export async function fetchProjectOutputs(
  projectId: string,
  files: ProjectOutputFile[]
): Promise<ProjectOutputsPayload> {
  const fileIds = files.map(file => file.id).filter(Boolean);
  const nameById = new Map(files.map(file => [file.id, file.name]));
  const overviewUrl = `/api/projects/${projectId}/overview${
    fileIds.length ? `?dataset_ids=${encodeURIComponent(fileIds.join(','))}` : ''
  }`;

  const labelRuns = (raw: RunSummary[]): ProjectOutputsPayload => {
    const labeled = outputRuns(raw).map(run => ({
      ...run,
      file: run.file || nameById.get(run.datasetId || '') || run.file,
    }));
    const runs = uniqueRuns(labeled).sort((left, right) =>
      right.created_at.localeCompare(left.created_at)
    );
    return { raw, runs };
  };

  const loadPerFile = async (): Promise<ProjectOutputsPayload> => {
    const rawRuns: RunSummary[] = [];
    const pages = await Promise.all(
      files.map(async file => {
        const page = await flowJson<{ runs?: unknown[] }>(`/datasets/${file.id}/runs`);
        rawRuns.push(...((page.runs || []) as RunSummary[]));
        return outputRuns(page.runs || []).map(run => ({ ...run, file: file.name }));
      })
    );
    const runs = uniqueRuns(pages.flat()).sort((left, right) =>
      right.created_at.localeCompare(left.created_at)
    );
    return { raw: rawRuns, runs };
  };

  try {
    const overview = await shareRequest(overviewUrl, () =>
      flowJson<{ ok?: boolean; runs?: unknown[] }>(overviewUrl, {
        signal: AbortSignal.timeout(30_000),
      })
    );
    if (overview?.ok && Array.isArray(overview.runs) && overview.runs.length) {
      return labelRuns(overview.runs as RunSummary[]);
    }
    return await loadPerFile();
  } catch {
    return await loadPerFile();
  }
}

/** Seed / read the Outputs list under projectQueryKeys.outputs. */
export function useProjectOutputs(
  projectId: string | undefined | null,
  files: ProjectOutputFile[],
  enabled = true
) {
  const fileKey = projectOutputsFileKey(files);
  return useQuery({
    queryKey: projectQueryKeys.outputs(projectId || '', fileKey),
    queryFn: async () => {
      const payload = await fetchProjectOutputs(projectId || '', files);
      if (projectId) {
        rememberReportRuns(projectId, payload.raw);
        applyServerPins(projectId, pinsFromRuns(payload.raw));
      }
      return payload;
    },
    enabled: Boolean(projectId) && enabled,
    staleTime: PROJECT_STALE_MS.outputs,
    refetchOnMount: false,
    retry: shouldRetryProjectQuery,
  });
}

/** Write overview runs into the Outputs query slot so the pane opens from cache. */
export function seedProjectOutputs(
  client: QueryClient,
  projectId: string,
  fileKey: string,
  raw: RunSummary[],
  files: ProjectOutputFile[] = []
): ProjectOutputsPayload {
  const nameById = new Map(files.map(file => [file.id, file.name]));
  const labeled = outputRuns(raw).map(run => ({
    ...run,
    file: run.file || nameById.get(run.datasetId || '') || run.file,
  }));
  const payload: ProjectOutputsPayload = {
    raw,
    runs: uniqueRuns(labeled).sort((left, right) =>
      right.created_at.localeCompare(left.created_at)
    ),
  };
  client.setQueryData(projectQueryKeys.outputs(projectId, fileKey), payload);
  rememberReportRuns(projectId, raw);
  return payload;
}
