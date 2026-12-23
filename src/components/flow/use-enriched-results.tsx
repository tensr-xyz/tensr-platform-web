'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  attachStoredRuns,
  fetchAnalysisRun,
  storedRunIsPending,
  waitForAnalysisRun,
  type StoredAnalysisRun,
} from '@/lib/analysis-runs';
import { AnalysisResult } from '@/components/flow/analysis-result';
import { QualGroupComparison } from '@/components/flow/qual-group-comparison';
import { QualMixedAnswer } from '@/components/flow/qual-mixed-answer';
import { ChatTurnExtras } from '@/components/flow/chat-turn-extras';
import { outputKind, outputRunIds } from '@/components/flow/chat-output';
import { displayFooter, displayLead } from '@/lib/api-result-copy';
import { FlowMarkdown } from '@/components/flow/flow-markdown';
import {
  answerResultTables,
  resultFootnote,
  resultViewFromToolResults,
  type ColumnLabels,
} from '@/components/flow/result-tables';

function runIds(results: unknown[] | undefined): string {
  return (results || [])
    .map(item => {
      if (!item || typeof item !== 'object') return '';
      const record = item as {
        name?: unknown;
        run_id?: unknown;
        analysis_type?: unknown;
        result?: {
          run_id?: unknown;
          procedure?: unknown;
          analysis_type?: unknown;
          job_id?: unknown;
          pending?: unknown;
        };
      };
      const nested = record.result && typeof record.result === 'object' ? record.result : null;
      const procedure = String(record.name || nested?.procedure || '');
      const analysisType = String(record.analysis_type || nested?.analysis_type || '');
      // A pending standout can arrive with procedure rewritten to build_client_deck.
      // Its analysis_type stays standout_stats, so the stored scan still loads.
      const deck =
        (!analysisType || analysisType === 'build_client_deck') &&
        (procedure === 'build_client_deck' || nested?.procedure === 'build_client_deck');
      // Deck progress is polled via the client-deck job endpoint; the run id is
      // the same job id and stays pending until the worker finishes.
      if (deck) {
        if (nested?.pending === true || nested?.job_id) return '';
      }
      return String(record.run_id || nested?.run_id || '');
    })
    .filter(Boolean)
    .join('|');
}

/** The streamed summary has no grid. Load the stored run and keep its tables. */
export function useEnrichedToolResults<T>(results: T[] | undefined): T[] | undefined {
  const [runs, setRuns] = useState<StoredAnalysisRun[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const ids = runIds(results);
  useEffect(() => {
    if (!ids) return;
    let cancelled = false;
    const controller = new AbortController();
    const seen = new Map<string, StoredAnalysisRun>();
    // A run still building shows how far the worker is ("12 of 28 tables") on every poll,
    // not only once it lands.
    const show = (run: StoredAnalysisRun) => {
      if (cancelled) return;
      seen.set(run.id, run);
      setRuns([...seen.values()]);
      setLoadedFor(ids);
    };
    void Promise.all(
      ids.split('|').map(async id => {
        const first = await fetchAnalysisRun(id);
        if (!first) return null;
        if (!storedRunIsPending(first)) return first;
        show(first);
        // Backoff lives in waitForAnalysisRun (1s → 2s → 4s → max 10s).
        return waitForAnalysisRun(id, { signal: controller.signal, onPending: show });
      })
    ).then(loaded => {
      if (cancelled) return;
      setRuns(loaded.filter((run): run is StoredAnalysisRun => Boolean(run)));
      setLoadedFor(ids);
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [ids]);
  if (!results) return results;
  const ready = ids && loadedFor === ids ? runs : [];
  if (!ready.length) return results;
  return attachStoredRuns(results, ready) as T[];
}

type ToolResults = Parameters<typeof outputKind>[0];

/** One earlier reply. Tables load from the stored run; a sentence alone stays prose. */
export function ThreadResult({
  results,
  answer,
  columns = [],
  projectId,
}: {
  results: ToolResults;
  answer: string;
  columns?: ColumnLabels[];
  projectId?: string | null;
}) {
  const enriched = useEnrichedToolResults(results);
  const view = useMemo(() => resultViewFromToolResults(enriched), [enriched]);
  const tables = view.tables.length ? view.tables : answerResultTables(answer);
  const charts = view.charts;
  const lead = displayLead(answer, enriched);
  const readable = lead;
  const extras = <ChatTurnExtras results={enriched as ToolResults} projectId={projectId} />;
  if (view.qualMixed) {
    return (
      <>
        <QualMixedAnswer projectId={projectId || undefined} payload={view.qualMixed} />
        {extras}
      </>
    );
  }
  if (view.qualGroupComparison) {
    return (
      <>
        <QualGroupComparison
          projectId={projectId || undefined}
          payload={view.qualGroupComparison}
        />
        {extras}
      </>
    );
  }
  if (!tables.length && !charts.length && !view.duplication && !view.standout) {
    // Finished numbers in the summary still count as a reply when prose was blank.
    if (!readable && !lead) return extras;
    if (!readable && lead) {
      return (
        <>
          <AnalysisResult lead={lead} tables={[]} />
          {extras}
        </>
      );
    }
    return (
      <>
        <FlowMarkdown className="chat-prose">{readable}</FlowMarkdown>
        {extras}
      </>
    );
  }
  return (
    <>
      <AnalysisResult
        lead={lead}
        tables={tables}
        charts={charts}
        footnote={resultFootnote(view, displayFooter(enriched), outputKind(enriched), columns)}
        checks={view.checks}
        script={view.script}
        rCheck={view.rCheck}
        rStatement={view.rStatement}
        rReason={view.rReason}
        runId={outputRunIds(enriched)[0]}
        duplication={view.duplication}
        standout={view.standout}
        audience={view.audience}
        metrics={view.metrics}
        writeUp={view.writeUp}
      />
      {extras}
    </>
  );
}
