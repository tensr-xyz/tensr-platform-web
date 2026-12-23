'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/flow/side-panel';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import { AnalysisResult } from '@/components/flow/analysis-result';
import { OutputPage } from '@/components/flow/output-page';
import { savePin, useProjectPins } from '@/components/flow/report-pins';
import { downloadExport } from '@/components/flow/survey-screens';
import {
  documentCsv,
  documentMarkdown,
  documentStyled,
  pinStory,
  runDocument,
} from '@/components/flow/run-document';
import { useOutputStyle } from '@/hooks/use-output-style';
import { OUTPUT_STYLES } from '@/lib/output-styles';
import { resultViewFromToolResults } from '@/components/flow/result-tables';
import {
  baseCount,
  runState,
  clockLabel,
  dayLabel,
  metricLines,
  outputCounts,
  outputKindLabel,
  summaryText,
  weightedBaseLabel,
  type OutputRun,
} from '@/components/flow/report-output-runs';
import { REPORT_VIEW_OPTIONS, type ReportView } from '@/components/flow/report-view';
import { useProjectOutputs } from '@/hooks/api/use-project-data';
import { invalidateProjectOutputs } from '@/lib/project-query-cache';

function downloadText(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ReportPaneSwitch({
  pane,
  onChange,
}: {
  pane: ReportView;
  onChange: (pane: ReportView) => void;
}) {
  return (
    <Segmented
      className="home-segment report-pane"
      aria-label="Report view"
      value={pane}
      onValueChange={onChange}
      options={REPORT_VIEW_OPTIONS}
    />
  );
}

export function ReportOutputs({
  projectId,
  files,
  findings = [],
  lead,
  openRunId = '',
  refreshKey = 0,
  ready = true,
}: {
  projectId: string;
  files: { id: string; name: string }[];
  findings?: { id: string; label: string }[];
  lead?: ReactNode;
  openRunId?: string;
  refreshKey?: number;
  ready?: boolean;
}) {
  const queryClient = useQueryClient();
  const [outputStyle] = useOutputStyle(projectId);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [oldest, setOldest] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailPhase, setDetailPhase] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [exportError, setExportError] = useState('');
  const [opened, setOpened] = useState(false);
  const fileKey = files.map(file => `${file.id}:${file.name}`).join('|');
  const filesRef = useMemo(() => files, [fileKey]);
  const outputsQuery = useProjectOutputs(
    projectId,
    filesRef,
    Boolean(projectId) && filesRef.length > 0
  );
  const runs = !filesRef.length ? [] : outputsQuery.data?.runs || [];
  const phase: 'loading' | 'ready' | 'error' = !filesRef.length
    ? ready
      ? 'ready'
      : 'loading'
    : outputsQuery.isError
      ? 'error'
      : outputsQuery.data
        ? 'ready'
        : 'loading';
  const error = outputsQuery.isError
    ? outputsQuery.error instanceof Error
      ? outputsQuery.error.message
      : 'Could not load saved analyses'
    : '';

  const detailView = useMemo(() => (detail ? resultViewFromToolResults([detail]) : null), [detail]);
  const detailTables = detailView?.tables ?? [];

  useEffect(() => {
    if (!refreshKey) return;
    void invalidateProjectOutputs(queryClient, projectId);
  }, [refreshKey, queryClient, projectId]);

  useEffect(() => {
    if (phase !== 'ready') return;
    if (openRunId) {
      setSelectedId(openRunId);
      setOpened(true);
      return;
    }
    if (!runs.length) return;
    setSelectedId(current => (runs.some(run => run.id === current) ? current : runs[0]?.id || ''));
  }, [phase, runs, openRunId, refreshKey]);

  useEffect(() => {
    if (!openRunId) return;
    setSelectedId(openRunId);
    setOpened(true);
    setDetail(null);
    setDetailPhase('loading');
  }, [openRunId, refreshKey]);

  useEffect(() => {
    if (!openRunId || phase !== 'ready') return;
    const row = Array.from(document.querySelectorAll<HTMLElement>('.outputs-row')).find(
      el => el.getAttribute('data-run-id') === openRunId
    );
    row?.scrollIntoView({ block: 'nearest' });
  }, [openRunId, phase, refreshKey, runs]);

  const selectedOverview = runs.find(
    run => run.id === selectedId && run.op === 'audience_overview'
  );

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailPhase('idle');
      return;
    }
    // Overview cards are deck exports, not analysis runs (TEN-206 C9).
    if (selectedOverview) {
      setDetail(null);
      setDetailPhase('ready');
      setExportError('');
      return;
    }
    let live = true;
    setDetail(null);
    setDetailPhase('loading');
    setExportError('');
    void flowJson<Record<string, unknown>>(`/datasets/analysis-runs/${selectedId}`)
      .then(run => {
        if (!live) return;
        setDetail(run);
        setDetailPhase('ready');
      })
      .catch(err => {
        if (!live) return;
        setDetail(null);
        setExportError(err instanceof Error ? err.message : 'Could not open this analysis');
        setDetailPhase('error');
      });
    return () => {
      live = false;
    };
  }, [selectedId, selectedOverview]);

  const pins = useProjectPins(projectId, []);
  const pinnedRuns = useMemo(() => {
    const ids = new Set(pins.map(pin => pin.runId));
    for (const run of runs) {
      if (run.inReport) ids.add(run.id);
    }
    return ids;
  }, [pins, runs]);
  const stateOf = (run: OutputRun) =>
    runState(run.status, pinnedRuns.has(run.id) || run.inReport === true);
  const tally = useMemo(() => outputCounts(runs, pinnedRuns), [runs, pinnedRuns]);
  const counts = tally.counts;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matched = runs.filter(run => {
      if (status !== 'all') {
        const state = stateOf(run);
        if (status === 'Saved' ? state === 'Draft' : state !== status) return false;
      }
      if (!needle) return true;
      return `${run.title} ${run.op}`.toLowerCase().includes(needle);
    });
    return oldest ? [...matched].reverse() : matched;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oldest, query, runs, status, pinnedRuns]);
  const groups = useMemo(() => {
    const order: string[] = [];
    const buckets = new Map<string, OutputRun[]>();
    for (const run of visible) {
      const label = dayLabel(run.created_at) || 'Undated';
      if (!buckets.has(label)) {
        buckets.set(label, []);
        order.push(label);
      }
      buckets.get(label)?.push(run);
    }
    return order.map(label => ({ label, runs: buckets.get(label) || [] }));
  }, [visible]);
  const selected =
    runs.find(run => run.id === selectedId) ||
    (opened && selectedId && detail
      ? {
          id: selectedId,
          title: String(detail.title || detail.op || 'Analysis'),
          op: String(detail.op || detail.analysis_type || ''),
          created_at: String(detail.created_at || ''),
          status: String(detail.status || 'complete'),
          file: String(detail.dataset_id || ''),
          datasetId: String(detail.dataset_id || ''),
        }
      : null);
  const base = detail ? baseCount(detail) : null;
  const summary = detail ? summaryText(detail) : '';
  const metrics = detail ? metricLines(detail) : [];

  const download = (format: 'pdf' | 'html' | 'docx', filename: string) => {
    if (!selectedId) return;
    setExportError('');
    void downloadExport(`/datasets/reports/pipeline/export?format=${format}`, filename, {
      method: 'POST',
      body: JSON.stringify({
        run_id: selectedId,
        style: outputStyle,
        // Single-result academic Word/PDF: Table N + sentence + refs (TEN-251 C4).
        include_methods: false,
      }),
    }).catch(err =>
      setExportError(err instanceof Error ? err.message : 'Could not export this analysis')
    );
  };

  const downloadOverview = (exportId: string | undefined, ext: 'pptx' | 'pdf') => {
    if (!exportId || !selected) return;
    const stem = (selected.title || 'audience-overview').replace(/[^\w.-]+/g, '-').slice(0, 60);
    setExportError('');
    void Promise.resolve(downloadExport(`/exports/${exportId}`, `${stem}.${ext}`)).catch(err =>
      setExportError(err instanceof Error ? err.message : 'Could not download this overview')
    );
  };

  const downloadLocal = (format: 'csv' | 'md' | 'apa') => {
    if (!detail) return;
    const document = runDocument(detail);
    const stem = (document.title || 'analysis').replace(/[^\w.-]+/g, '-').slice(0, 40);
    if (format === 'csv') downloadText(`${stem}.csv`, documentCsv(document), 'text/csv');
    else if (format === 'md')
      downloadText(`${stem}.md`, documentMarkdown(document), 'text/markdown');
    else
      downloadText(
        `${stem}-${outputStyle}.txt`,
        documentStyled(document, outputStyle),
        'text/plain'
      );
  };

  if (opened && detailPhase === 'error') {
    return (
      <div className="outputs-missing">
        <h2>This output was deleted or isn&apos;t in this project</h2>
        <Button
          className="flow-btn"
          type="button"
          onClick={() => {
            setOpened(false);
            setSelectedId('');
          }}
        >
          Back to Outputs
        </Button>
      </div>
    );
  }

  if (opened && detailPhase === 'loading') {
    return (
      <div className="outputs-board" aria-busy="true">
        <p className="flow-muted">Opening this result…</p>
        <Skeleton className="outputs-skeleton" />
      </div>
    );
  }

  if (opened && selected && detail && detailPhase === 'ready') {
    const datasetId = String(detail.dataset_id || selected.file || '');
    const fileId =
      files.find(file => file.name === selected.file)?.id || String(detail.dataset_id || '');
    return (
      <OutputPage
        projectId={projectId}
        datasetId={fileId || datasetId}
        runId={selected.id}
        run={detail}
        findings={findings}
        onBack={() => setOpened(false)}
      />
    );
  }

  if (phase === 'loading') {
    return (
      <div className="outputs-board" aria-busy="true">
        <Skeleton className="outputs-skeleton" />
        <Skeleton className="outputs-skeleton" />
        <Skeleton className="outputs-skeleton" />
      </div>
    );
  }

  if (phase === 'error') {
    return <p className="flow-error">{error || 'Could not load saved analyses.'}</p>;
  }

  const kindLabel = outputKindLabel;

  return (
    <div className="outputs-shell">
      <div className="outputs-top">
        {lead}
        <span className="sheet-spacer" />
        <label className="outputs-search">
          <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M9 9l3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <Input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search outputs"
            aria-label="Search outputs"
          />
        </label>
        <Button className="flow-btn" type="button" onClick={() => setOldest(current => !current)}>
          {oldest ? 'Oldest first' : 'Newest first'}
        </Button>
        <Button
          className="flow-btn"
          type="button"
          disabled
          title="Selecting several outputs is coming soon"
        >
          Select
        </Button>
      </div>
      <div className="outputs-board">
        <aside className="outputs-filters">
          <p className="outputs-label">Status</p>
          <Button
            className="outputs-filter"
            type="button"
            data-active={status === 'all'}
            onClick={() => setStatus('all')}
          >
            <span>All outputs</span>
            <span>{tally.all}</span>
          </Button>
          {counts.map(item => (
            <Button
              key={item.status}
              className="outputs-filter"
              type="button"
              data-active={status === item.status}
              onClick={() => setStatus(item.status)}
            >
              <span>
                <i data-status={item.status} />
                {item.status}
              </span>
              <span>{item.count}</span>
            </Button>
          ))}
          <span className="sheet-spacer" />
          <div className="outputs-howto">
            <strong>How outputs work</strong>
            <span>
              Every finished analysis in this project is kept here. Add to report puts it in the
              curated report and deliverables.
            </span>
          </div>
        </aside>
        <div className="outputs-list">
          <div className="outputs-list-head">
            <div>
              <h2>Outputs</h2>
              <p>Every analysis you run on this project&apos;s files is kept here.</p>
            </div>
          </div>
          <div className="outputs-cols">
            <span />
            <span>Base n</span>
            <span>Ran</span>
            <span>Status</span>
          </div>
          {groups.length ? (
            groups.map(group => (
              <section key={group.label}>
                <p className="outputs-day">{group.label}</p>
                {group.runs.map(run => (
                  <Button
                    key={run.id}
                    className="outputs-row"
                    type="button"
                    data-run-id={run.id}
                    data-active={run.id === selectedId}
                    onClick={() => setSelectedId(run.id)}
                    onDoubleClick={() => {
                      setSelectedId(run.id);
                      setOpened(true);
                    }}
                  >
                    <span className="outputs-kind">{kindLabel(run.op)}</span>
                    <span className="outputs-title">
                      <strong>{run.title}</strong>
                      <span>
                        {[
                          run.file,
                          run.weightedBase != null
                            ? weightedBaseLabel(run.weightedBase)
                            : run.weighting,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="outputs-base">
                      {run.base != null ? run.base.toLocaleString('en-GB') : '—'}
                    </span>
                    <span className="outputs-time">{clockLabel(run.created_at)}</span>
                    <span className="outputs-states">
                      <span className="outputs-status" data-state={stateOf(run)}>
                        {stateOf(run)}
                      </span>
                      {stateOf(run) === 'In report' ? (
                        <span className="outputs-status" data-state="Saved">
                          Saved
                        </span>
                      ) : null}
                    </span>
                  </Button>
                ))}
              </section>
            ))
          ) : (
            <p className="flow-muted">
              {runs.length
                ? 'No analyses match this search.'
                : 'No saved analyses in this project yet. Run one from Tables, Responses, or Chat.'}
            </p>
          )}
        </div>
        <SidePanel id="outputs-detail" defaultWidth={320} className="outputs-detail">
          {selected ? (
            <>
              <div className="outputs-detail-body">
                <p className="outputs-detail-meta">
                  <span className="outputs-kind">{kindLabel(selected.op)}</span>
                  {selected.file ? ` ${selected.file}` : ''}
                  {selected.created_at ? ` · ${clockLabel(selected.created_at)}` : ''}
                </p>
                <h2>{selected.title}</h2>
                <p className="flow-muted outputs-detail-sub">
                  {[
                    stateOf(selected),
                    base != null || selected.base != null ? `n = ${base ?? selected.base}` : '',
                    selected.weighting,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {detailPhase === 'loading' ? <Skeleton className="outputs-skeleton" /> : null}
                {detailPhase === 'error' ? <p className="flow-error">{exportError}</p> : null}
                {detailPhase === 'ready' && detailTables.length ? (
                  <AnalysisResult
                    lead={summary}
                    tables={detailTables}
                    projectId={projectId}
                    outputStyle={outputStyle}
                    metrics={detailView?.metrics}
                    writeUp={detailView?.writeUp}
                    runId={selectedId}
                    datasetId={
                      selected?.datasetId ||
                      (detail && typeof detail.dataset_id === 'string'
                        ? detail.dataset_id
                        : undefined)
                    }
                  />
                ) : summary ? (
                  <p className="outputs-summary">{summary}</p>
                ) : null}
                {/* Raw Key stat is only a fallback when the styled write-up cannot run (no tables). */}
                {detailPhase === 'ready' && !detailTables.length && metrics.length ? (
                  <div className="outputs-block">
                    <span className="outputs-label">Key stat</span>
                    {metrics.slice(0, 3).map(metric => (
                      <p key={metric.label}>
                        {metric.label}: {metric.value}
                      </p>
                    ))}
                  </div>
                ) : null}
                {!summary &&
                !detailTables.length &&
                detailPhase === 'ready' &&
                selected.op !== 'audience_overview' ? (
                  <p className="flow-muted">This run has no stored summary.</p>
                ) : null}
                {selected.op === 'audience_overview' ? (
                  <div className="outputs-export">
                    <span className="outputs-label">Export</span>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      disabled={!selected.exportId}
                      onClick={() => downloadOverview(selected.exportId, 'pptx')}
                    >
                      PowerPoint
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      disabled={!selected.pdfExportId}
                      onClick={() => downloadOverview(selected.pdfExportId, 'pdf')}
                    >
                      PDF
                    </Button>
                  </div>
                ) : (
                  <div className="outputs-export">
                    <span className="outputs-label">Export</span>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      onClick={() => download('pdf', 'analysis.pdf')}
                    >
                      PDF
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      onClick={() => download('docx', 'analysis.docx')}
                    >
                      Word
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      onClick={() => download('html', 'analysis.html')}
                    >
                      HTML
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      disabled={!detail}
                      onClick={() => downloadLocal('csv')}
                    >
                      CSV
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      disabled={!detail}
                      onClick={() => downloadLocal('md')}
                    >
                      Markdown
                    </Button>
                    <Button
                      className="outputs-fmt"
                      type="button"
                      disabled={!detail}
                      onClick={() => downloadLocal('apa')}
                    >
                      {OUTPUT_STYLES[outputStyle].label}
                    </Button>
                  </div>
                )}
                {exportError && detailPhase !== 'error' ? (
                  <p className="flow-error">{exportError}</p>
                ) : null}
              </div>
              {selected.op === 'audience_overview' ? null : (
                <div className="outputs-detail-foot">
                  <Button
                    className="flow-btn"
                    type="button"
                    disabled={!detail || !selected || pinnedRuns.has(selected.id)}
                    onClick={() => {
                      if (!detail || !selected) return;
                      const document = runDocument(detail);
                      const story = pinStory(document);
                      const datasetId = String(detail.dataset_id || '');
                      if (!datasetId) return;
                      void savePin(projectId, datasetId, {
                        id: selected.id,
                        runId: selected.id,
                        datasetId,
                        headline: document.title || selected.title,
                        support:
                          story.support || (document.base != null ? `n = ${document.base}` : ''),
                        bars: story.bars,
                        citation: kindLabel(selected.op),
                        afterId: '',
                        deck: true,
                        topline: true,
                        keepLive: true,
                      }).catch(err =>
                        setExportError(
                          err instanceof Error ? err.message : 'Could not add this to the report.'
                        )
                      );
                    }}
                  >
                    {selected && pinnedRuns.has(selected.id) ? 'In report' : 'Add to report'}
                  </Button>
                  <Button
                    className="flow-btn primary"
                    type="button"
                    onClick={() => setOpened(true)}
                  >
                    Open
                  </Button>
                </div>
              )}
            </>
          ) : (
            <p className="flow-muted outputs-detail-body">Select an analysis.</p>
          )}
        </SidePanel>
      </div>
    </div>
  );
}
