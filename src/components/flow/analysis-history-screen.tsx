'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/rest';
import { Loader } from '@/components/molecules/loading';
import {
  filterHistoryRuns,
  formatHistoryWhen,
  historyRunTitle,
  historyStatusLabel,
  historyTypeLabel,
  type HistoryRunRow,
  type HistoryTableName,
} from '@/lib/analysis-history-filter';
import {
  fetchAnalysisRun,
  formatRunLabel,
  listDatasetAnalysisRuns,
  openStoredAnalysisRun,
  type AnalysisRunSummary,
} from '@/lib/analysis-runs';
import { flowJson } from '@/lib/flow-api';
import './analysis-history-screen.css';

function toRow(
  run: AnalysisRunSummary,
  tables: HistoryTableName[],
  body?: Record<string, unknown> | null
): HistoryRunRow {
  const named = historyRunTitle({ ...run, body }, tables);
  return {
    id: run.id,
    title: named || formatRunLabel(run) || run.title || run.op,
    op: run.op,
    created_at: run.created_at,
    status: run.status,
    who: run.who || 'You',
    source: 'project',
  };
}

async function tablesForFile(datasetId: string): Promise<HistoryTableName[]> {
  try {
    const page = await flowJson<{
      specs?: HistoryTableName[];
      tables?: HistoryTableName[];
    }>(`/datasets/${datasetId}/tables`);
    const rows = Array.isArray(page?.specs)
      ? page.specs
      : Array.isArray(page?.tables)
        ? page.tables
        : [];
    return rows;
  } catch {
    return [];
  }
}

export function AnalysisHistoryScreen({
  projectId,
  files,
  lead,
  ready = true,
}: {
  projectId: string;
  files: { id: string; name: string }[];
  lead?: ReactNode;
  ready?: boolean;
}) {
  const [runs, setRuns] = useState<HistoryRunRow[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [who, setWho] = useState('anyone');
  const [type, setType] = useState('any');
  const [status, setStatus] = useState('any');
  const [busyId, setBusyId] = useState('');
  const fileKey = files.map(file => file.id).join('|');
  const filesRef = useRef(files);
  filesRef.current = files;
  const loadGen = useRef(0);
  const hasRows = useRef(false);

  const nameHistoryRows = useCallback(
    async (currentFiles: { id: string; name: string }[], runIds: string[], gen: number) => {
      const tables: HistoryTableName[] = [];
      for (const file of currentFiles) {
        tables.push(...(await tablesForFile(file.id)));
      }
      if (gen !== loadGen.current || !tables.length) return;
      const bodies = new Map<string, Record<string, unknown> | null>();
      // Names can fill in after the list is on screen. A hung table body must
      // not keep History on the grey block.
      await Promise.all(
        runIds.map(async id => {
          try {
            const full = await fetchAnalysisRun(id);
            const body = full?.body && typeof full.body === 'object' ? full.body : null;
            bodies.set(id, body);
          } catch {
            bodies.set(id, null);
          }
        })
      );
      if (gen !== loadGen.current) return;
      setRuns(current =>
        current.map(row => {
          const named = historyRunTitle(
            { op: row.op, title: row.title, body: bodies.get(row.id) },
            tables
          );
          return named ? { ...row, title: named } : row;
        })
      );
    },
    []
  );

  const load = useCallback(async () => {
    const currentFiles = filesRef.current;
    const gen = ++loadGen.current;
    if (!currentFiles.length) {
      if (gen !== loadGen.current) return;
      setRuns([]);
      hasRows.current = false;
      setPhase(ready ? 'ready' : 'loading');
      return;
    }
    // A parent re-render hands a new files array with the same ids. Keep the
    // rows on screen; only the first load shows the grey placeholder.
    if (!hasRows.current) setPhase('loading');
    setError('');
    try {
      const collected: HistoryRunRow[] = [];
      const seen = new Set<string>();
      for (const file of currentFiles) {
        // Outputs already lists runs. History must not wait on the saved-tables
        // call, which can sit past the gateway while carry used to run.
        const list = await listDatasetAnalysisRuns(file.id, { fresh: true });
        for (const run of list) {
          if (seen.has(run.id)) continue;
          seen.add(run.id);
          collected.push(toRow(run, [], null));
        }
      }
      if (gen !== loadGen.current) return;
      collected.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      hasRows.current = collected.length > 0;
      setRuns(collected);
      setPhase('ready');
      void nameHistoryRows(
        currentFiles,
        collected.map(row => row.id),
        gen
      );
    } catch (err) {
      if (gen !== loadGen.current) return;
      setError(err instanceof Error ? err.message : 'Could not load analysis history');
      setPhase('error');
    }
  }, [fileKey, ready, nameHistoryRows]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => filterHistoryRuns(runs, { query, who, type, status }),
    [runs, query, who, type, status]
  );

  const typeOptions = useMemo(() => {
    const labels = new Set(runs.map(run => historyTypeLabel(run.op)));
    return Array.from(labels).filter(Boolean).sort();
  }, [runs]);

  const openRun = async (runId: string) => {
    setBusyId(runId);
    try {
      const full = await fetchAnalysisRun(runId);
      if (full) await openStoredAnalysisRun(full);
    } finally {
      setBusyId('');
    }
  };

  const rerun = async (run: HistoryRunRow) => {
    setBusyId(run.id);
    try {
      const full = await fetchAnalysisRun(run.id);
      const datasetId = full?.dataset_id || files[0]?.id;
      if (!datasetId) return;
      await flowJson(`/datasets/${datasetId}/analysis-runs/${run.id}/rerun`, {
        method: 'POST',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not re-run');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="analysis-history" data-testid="analysis-history-screen">
      <div className="analysis-history-toolbar">
        <h2>History</h2>
        {lead}
      </div>
      <div className="analysis-history-filters">
        <Input
          className="analysis-history-search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search runs"
          aria-label="Search runs"
        />
        <Select value={who} onValueChange={setWho}>
          <SelectTrigger aria-label="Filter by who">
            <SelectValue placeholder="Anyone" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="anyone">Anyone</SelectItem>
            <SelectItem value="you">You</SelectItem>
          </SelectContent>
        </Select>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger aria-label="Filter by type">
            <SelectValue placeholder="Any type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any type</SelectItem>
            {typeOptions.map(label => (
              <SelectItem key={label} value={label.toLowerCase()}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Filter by status">
            <SelectValue placeholder="Any status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any status</SelectItem>
            <SelectItem value="checked">Checked in R</SelectItem>
            <SelectItem value="outdated">Outdated</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {phase === 'loading' ? (
        <div aria-busy="true">
          <Loader size="sm" message="Loading history" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : null}
      {phase === 'error' ? (
        <p className="analysis-history-empty" role="alert">
          {error}{' '}
          <Button className="flow-btn" type="button" onClick={() => void load()}>
            Try again
          </Button>
        </p>
      ) : null}
      {phase === 'ready' && filtered.length === 0 ? (
        <p className="analysis-history-empty">No analyses yet</p>
      ) : null}
      {phase === 'ready' && filtered.length > 0 ? (
        <table className="analysis-history-table">
          <thead>
            <tr>
              <th>When</th>
              <th>What</th>
              <th>Type</th>
              <th>Who</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map(run => {
              const shown = historyStatusLabel(run.status);
              const failed = shown.tone === 'fail';
              return (
                <tr key={run.id} data-testid="analysis-history-row">
                  <td>{formatHistoryWhen(run.created_at)}</td>
                  <td className="analysis-history-what">{run.title}</td>
                  <td>{historyTypeLabel(run.op)}</td>
                  <td>
                    {run.who || 'You'}
                    {run.source ? ` · ${run.source}` : ''}
                  </td>
                  <td className={`analysis-history-status-${shown.tone}`}>{shown.label}</td>
                  <td>
                    <div className="analysis-history-actions">
                      <Button
                        className="flow-btn"
                        type="button"
                        disabled={busyId === run.id}
                        onClick={() => void openRun(run.id)}
                      >
                        {failed ? 'Details' : 'Open'}
                      </Button>
                      <Button
                        className={shown.tone === 'warn' ? 'flow-btn primary' : 'flow-btn'}
                        type="button"
                        disabled={busyId === run.id}
                        onClick={() => void rerun(run)}
                      >
                        {failed ? 'Retry' : 'Re-run'}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      <p className="analysis-history-foot">
        Every run in this project, from chat, menus or Tables. Re-run uses the file in use now and
        keeps the old result alongside.
      </p>
    </div>
  );
}
