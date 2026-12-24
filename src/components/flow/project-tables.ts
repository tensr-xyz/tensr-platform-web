import type { QueryClient } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { shareRequest } from '@/components/flow/report-pins';
import { PROJECT_STALE_MS, projectQueryKeys } from '@/lib/project-query-cache';

/** A saved table, with the file it was built on. */
export type ProjectTable = {
  id: string;
  label: string;
  datasetId: string;
  filename: string;
  /** The table's T number. It stays once given; a new table takes the next one. */
  number: number;
  stale?: boolean;
  detail?: string;
  parked?: boolean;
  hidden?: boolean;
  missingQuestions?: string[];
};

type RawRow = {
  spec_id?: string;
  id?: string;
  label?: string;
  name?: string;
  dataset_id?: string;
  filename?: string;
  table_number?: number | null;
  stale?: boolean;
  detail?: string;
  parked?: boolean;
  hidden?: boolean;
  missing_questions?: unknown;
  missingQuestions?: unknown;
};

function missingQuestionLabels(row: RawRow): string[] {
  const raw = row.missing_questions ?? row.missingQuestions;
  if (!Array.isArray(raw)) return [];
  return raw.map(item => String(item || '').trim()).filter(Boolean);
}

/** Saved tables across the screens that list them. The same id counts once. */
export function savedTableTotal(groups: { id?: string }[][]): number {
  const ids = new Set<string>();
  for (const group of groups) {
    for (const row of group) {
      const id = String(row?.id || '');
      if (id) ids.add(id);
    }
  }
  return ids.size;
}

/** Report header: how many tables are live against every saved table. */
export function liveOfTotalLabel(live: number, total: number): string {
  const open = Math.max(0, live);
  const all = Math.max(open, total);
  if (all <= 0) return '0 saved tables';
  if (all === open) return `${open} live table${open === 1 ? '' : 's'}`;
  return `${open} live of ${all}`;
}

/**
 * The Report header count while tables are still being checked and opened.
 *
 * The count of open tables is 0 until every book has loaded, which can take a while,
 * so the header must not read "0 live of 27". Until then it shows how many the file
 * check found live, or says it is still checking when that is not known yet.
 */
export function reportTableCountLabel(input: {
  opened: number;
  /** Live tables the overview found, null while the file check has not finished. */
  expected: number | null;
  /** Every saved table. */
  total: number;
  /** True once every live table has been opened, or opening failed. */
  settled: boolean;
}): string {
  if (input.settled) return liveOfTotalLabel(input.opened, input.total);
  // Nothing is known yet: a zero here would be a guess, and the Banner book card may already
  // show the real count. Say it is still checking until the tables have loaded.
  const known = Math.max(input.opened, input.expected ?? 0);
  if (input.expected === null || known <= 0) return 'Checking tables…';
  return liveOfTotalLabel(known, input.total);
}

export function projectTableRows(
  rows: RawRow[] | undefined,
  fallbackDataset = '',
  /** Open / in-use file: prefer its copy over a newer prepare (e.g. interview codes). */
  preferDatasetId = ''
): ProjectTable[] {
  const prefer = String(preferDatasetId || '').trim();
  const byId = new Map<string, ProjectTable>();
  const order: string[] = [];
  for (const row of rows || []) {
    const id = String(row.spec_id || row.id || '');
    const datasetId = String(row.dataset_id || fallbackDataset);
    // A table is one run id. The list, its keys and opening a table all go by that id,
    // so a repeat of the id (whatever file it names) is the same table.
    if (!id) continue;
    const next: ProjectTable = {
      id,
      label: row.label || row.name || id,
      datasetId,
      filename: row.filename || '',
      number: Number(row.table_number) > 0 ? Number(row.table_number) : 0,
      stale: Boolean(row.stale) || missingQuestionLabels(row).length > 0,
      detail: row.detail || '',
      missingQuestions: missingQuestionLabels(row),
      parked: Boolean(row.parked),
      hidden: Boolean(row.hidden),
    };
    const held = byId.get(id);
    if (!held) {
      order.push(id);
      byId.set(id, next);
      continue;
    }
    // Newest-first lists keep the first row unless the in-use file's copy arrives later.
    // Without this, a prepared (not activated) coding version steals the rail and File
    // picker adopts it on open (TEN-303 C8 QA 13 Dec 06:15).
    if (prefer && datasetId === prefer && held.datasetId !== prefer) {
      byId.set(id, {
        ...next,
        filename: next.filename || held.filename,
        number: next.number || held.number,
        detail: next.detail || held.detail,
      });
    }
  }
  return order.map(id => byId.get(id) as ProjectTable);
}

/**
 * Every table saved in the project, so the list stays put when the file in use changes.
 * Falls back to the one file's tables when the project list is unavailable.
 */
export async function loadProjectTables(
  projectId: string | undefined,
  datasetId: string | undefined,
  options: {
    /** The project's files the screen already holds, so the API reads those and skips its file scan. */
    fileIds?: string[];
    /** The open file's table list when the screen already asked for it, so it is not fetched twice. */
    filePage?: Promise<{ specs?: RawRow[] } | null>;
    /** The shared query cache: lists already read for this project/file cost no request. */
    client?: QueryClient;
  } = {}
): Promise<ProjectTable[]> {
  // Both lists, merged: the project's (every file) and the open file's own, so a gap in one never empties the rail.
  // Same files in any order, with repeats, are one request.
  const fileIds = [...new Set((options.fileIds || []).filter(Boolean))].sort();
  const { client } = options;
  const readFilePage = (id: string) =>
    client
      ? client.fetchQuery({
          queryKey: projectQueryKeys.tableList(id),
          queryFn: () => flowJson<{ specs?: RawRow[] }>(`/datasets/${id}/tables`),
          staleTime: PROJECT_STALE_MS.tables,
          retry: false,
        })
      : flowJson<{ specs?: RawRow[] }>(`/datasets/${id}/tables`);
  const filePagePromise =
    options.filePage ||
    (datasetId ? readFilePage(datasetId).catch(() => null) : Promise.resolve(null));
  const tablesPath = projectId ? projectTablesPath(projectId, fileIds) : '';
  const readProjectPage = () =>
    shareRequest(tablesPath, () =>
      flowJson<{ specs?: RawRow[]; stamps_pending?: boolean }>(tablesPath)
    );
  const projectPage = tablesPath
    ? await (
        client && projectId
          ? client.fetchQuery({
              queryKey: projectQueryKeys.projectTables(projectId, fileIds.join(',')),
              queryFn: readProjectPage,
              staleTime: PROJECT_STALE_MS.tables,
              retry: false,
            })
          : readProjectPage()
      ).catch(() => null)
    : null;
  const filePage = await filePagePromise;
  const openId = String(datasetId || '').trim();
  return numberTables(
    mergeTableLists(
      projectTableRows(projectPage?.specs, '', openId),
      projectTableRows(filePage?.specs, datasetId, openId),
      openId
    )
  );
}

/**
 * Keeps every saved T number. A table without one (just saved, not yet listed by the project)
 * takes the next number after the highest, oldest first. The list itself is newest first.
 */
export function numberTables<T extends { number?: number }>(tables: T[]): T[] {
  let next = Math.max(0, ...tables.map(table => table.number || 0)) + 1;
  const numbers = new Map<number, number>();
  for (let index = tables.length - 1; index >= 0; index -= 1) {
    if (!tables[index].number) numbers.set(index, next++);
  }
  return tables.map((table, index) =>
    numbers.has(index) ? { ...table, number: numbers.get(index) } : table
  );
}

export function projectTablesPath(projectId: string, fileIds: string[] = []): string {
  const ids = [...new Set(fileIds.filter(Boolean))];
  return ids.length
    ? `/api/projects/${projectId}/tables?dataset_ids=${encodeURIComponent(ids.join(','))}`
    : `/api/projects/${projectId}/tables`;
}

/**
 * Project tables first (newest first); the open file's tables the project list missed go on top.
 * A table is listed once per run id: when both lists have it, the project's row stays and takes
 * any file name, file or T number only the file's row carried — unless the open file owns a
 * copy, which wins so Tables stays on the in-use version (TEN-303 C8).
 */
export function mergeTableLists(
  project: ProjectTable[],
  file: ProjectTable[],
  preferDatasetId = ''
): ProjectTable[] {
  const prefer = String(preferDatasetId || '').trim();
  const fileById = new Map<string, ProjectTable>();
  for (const table of file) if (!fileById.has(table.id)) fileById.set(table.id, table);
  const known = new Set<string>();
  const kept: ProjectTable[] = [];
  for (const table of project) {
    if (known.has(table.id)) continue;
    known.add(table.id);
    const own = fileById.get(table.id);
    if (!own) {
      kept.push(table);
      continue;
    }
    const useOwnFile = Boolean(prefer && own.datasetId === prefer && table.datasetId !== prefer);
    kept.push({
      ...table,
      datasetId: useOwnFile ? own.datasetId : table.datasetId || own.datasetId,
      filename: useOwnFile ? own.filename || table.filename : table.filename || own.filename,
      number: table.number || own.number,
    });
  }
  const added: ProjectTable[] = [];
  for (const [id, table] of fileById) if (!known.has(id)) added.push(table);
  return [...added, ...kept];
}

/** "on cars_EN - weighted 3 Nov" when the table was built on a different file. */
export function tableFileNote(table: ProjectTable, openDatasetId: string | undefined): string {
  if (!table.datasetId || table.datasetId === openDatasetId) return '';
  if (table.filename) return `on ${table.filename}`;
  return 'on another file';
}

/** Report cards key by spec id and T number, so a repeated spec id does not collide. */
export function staleCardKey(table: { id: string; number: number }): string {
  return `${table.id}:${table.number}`;
}

export function uniqueStale<T extends { id: string; number: number }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = staleCardKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}
