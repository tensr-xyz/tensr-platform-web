'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { PublicShareDrill } from '@/components/flow/public-share-drill';
import {
  PublicShareCalculator,
  type PublicShareCalculatorDef,
} from '@/components/flow/public-share-calculator';
import { PublicShareSmallBase } from '@/components/flow/public-share-small-base';
import { TypingShortForm } from '@/components/organisms/typing-short-form';
import { typingShortFormFromResult } from '@/lib/segment-typing-short-form';
import { runDocument } from '@/components/flow/run-document';
import { PublicShareGroupRail } from '@/components/flow/public-share-group-rail';
import { ShareViewerFilters } from '@/components/flow/share-viewer-filters';
import { TableBars } from '@/components/flow/table-bars';
import {
  formatShareUpdated,
  viewerBaseLabel,
  type HiddenRunNotice,
  type PublicSharePayload,
  type PublicShareReportPage,
} from '@/lib/public-share';
import { bannerBookFromPublicRun } from '@/lib/public-share-banner-book';
import { chartSeriesFromBook, type BannerChartKind } from '@/lib/flow-survey';
import {
  evidencePageIdsFromPage,
  publicTextSegments,
  resolvePublicNavTarget,
  type PublicPageLinkTarget,
  type PublicTextSegment,
} from '@/lib/public-share-page-links';
import {
  controlsWithoutGroupSwitcher,
  groupSwitcherControl,
} from '@/lib/public-share-group-switcher';
import type { PageNavKind } from '@/lib/report-document';
import { plainQuestionLabel } from '@/lib/question-label';
import type { PublicViewerControl, SavedViewerView } from '@/lib/share-viewer-controls';

/** Page title a reader sees: no [NET] tag and no trailing variable code. */
function readerPageTitle(title: string | undefined, fallback: string): string {
  return plainQuestionLabel(String(title || '')) || fallback;
}

/** Page / filter base the public Base line shows — drill-down must use the same n. */
function pageBaseFromRun(
  run: Record<string, unknown>,
  book: Record<string, unknown>
): number | null {
  const filter = run.viewer_filter;
  if (filter && typeof filter === 'object') {
    const base = Number((filter as { base_n?: unknown }).base_n);
    if (Number.isFinite(base) && base > 0) return Math.round(base);
  }
  const used = Number(book.n_used ?? run.base_n);
  if (Number.isFinite(used) && used > 0) return Math.round(used);
  return null;
}

function pageTextObjects(page: PublicShareReportPage | undefined) {
  if (!page?.objects?.length) return [];
  return [...page.objects]
    .filter(obj => obj.kind === 'text' && (String(obj.text || '').trim() || obj.runs?.length))
    .sort((a, b) => Number(a.frame?.y || 0) - Number(b.frame?.y || 0));
}

function pageRunIds(page: PublicShareReportPage | undefined): string[] {
  if (!page?.objects?.length) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const obj of page.objects) {
    const id = String(obj.run_id || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function isPublicCanvasTable(table: { title: string; columns: string[] }): boolean {
  const title = String(table.title || '')
    .trim()
    .toLowerCase();
  if (title === 'stub' || title === 'stubs') return false;
  if (
    title.includes('syntax') &&
    (title.includes('r') || title.includes('spss') || title.includes('equivalent'))
  ) {
    return false;
  }
  const first = String(table.columns[0] || '')
    .trim()
    .toLowerCase();
  if (first === 'stub' || first === 'stubs') return false;
  return true;
}

const VIEWER_CHART_KIND: Record<string, BannerChartKind> = {
  column: 'bar',
  bar: 'horizontal',
  line: 'line',
  area: 'area',
  pie: 'pie',
  donut: 'donut',
  stacked_column: 'stacked',
  stacked_bar: 'stacked',
};

export function RunBlock({
  run,
  chartKind = '',
}: {
  run: Record<string, unknown>;
  /** Viewer visualisation pick. Empty or table keeps the drill-down table. */
  chartKind?: string;
}) {
  const bannerBook = bannerBookFromPublicRun(run);
  const mapped = VIEWER_CHART_KIND[String(chartKind || '').trim()];
  // Banner books: clickable number drill-down (TEN-171 / Paper TEN-171 · Number drill-down).
  // Never AnalysisReportView on a public link — that card shows Traceability /
  // Approach / Interpretation / analysis log (TEN-171 C9 regression).
  if (bannerBook && mapped) {
    const series = chartSeriesFromBook(bannerBook);
    if (series.length) {
      return (
        <div data-testid="public-share-chart">
          <TableBars series={series} chartKind={mapped} />
        </div>
      );
    }
  }
  if (bannerBook) {
    return <PublicShareDrill book={bannerBook} pageBaseN={pageBaseFromRun(run, bannerBook)} />;
  }
  const document = runDocument(run);
  // All view without a book: never dump the analysis sentence, Stub/idx/DEFF grid,
  // or Equivalent R/SPSS syntax (TEN-171 C9 QA 12 Dec).
  const tables = (document?.tables || []).filter(isPublicCanvasTable);
  const typingForm = typingShortFormFromResult(run.result);
  return (
    <>
      {typingForm ? <TypingShortForm form={typingForm} /> : null}
      {tables.map(table => (
        <section key={table.title} className="output-section">
          <h2>{table.title}</h2>
          <Table className="flow-table output-grid">
            <thead>
              <tr>
                {table.columns.map(column => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map(row => (
                <tr key={row.join('|')}>
                  {row.map((cell, cellIndex) => (
                    <td key={`${cell}-${cellIndex}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      ))}
    </>
  );
}

function LinkedSegments({
  segments,
  className,
  as: Tag = 'p',
  onPageLink,
  onNavLink,
}: {
  segments: PublicTextSegment[];
  className?: string;
  as?: 'p' | 'h1';
  onPageLink: (pageId: string) => void;
  onNavLink: (nav: PageNavKind) => void;
}) {
  if (!segments.length) return null;
  return (
    <Tag className={className}>
      {segments.map((segment, index) => {
        const key = `${segment.text}-${index}`;
        if (!segment.target) {
          return <span key={key}>{segment.text}</span>;
        }
        return (
          <PageLink key={key} target={segment.target} onPageLink={onPageLink} onNavLink={onNavLink}>
            {segment.text}
          </PageLink>
        );
      })}
    </Tag>
  );
}

function PageLink({
  target,
  onPageLink,
  onNavLink,
  children,
}: {
  target: PublicPageLinkTarget;
  onPageLink: (pageId: string) => void;
  onNavLink: (nav: PageNavKind) => void;
  children: ReactNode;
}) {
  if (target.kind === 'url') {
    return (
      <a className="pv-page-link" href={target.url} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  if (target.kind === 'nav') {
    return (
      <Button type="button" className="pv-page-link" onClick={() => onNavLink(target.nav)}>
        {children}
      </Button>
    );
  }
  return (
    <Button type="button" className="pv-page-link" onClick={() => onPageLink(target.pageId)}>
      {children}
    </Button>
  );
}

const PAGE_TIME_IDLE_MS = 60_000;

export function PublicShareViewer({
  token,
  embedded = false,
  objectId = '',
  payload,
  hiddenRuns = {},
  controls,
  savedViews,
  filterValues,
  filterBusy,
  filterError,
  onFilterChange,
  onSaveView,
  onApplyView,
  calculators = [],
  onCalculate,
  onPageTime,
}: {
  token: string;
  /** Opened inside an iframe (`?embed=1`): no sign-in or print actions around the report. */
  embedded?: boolean;
  /** `?object=` on a per-object embed: show only that output. */
  objectId?: string;
  payload: PublicSharePayload;
  /** Outputs not shown under the viewer's picks (too few respondents), by output id. */
  hiddenRuns?: Record<string, HiddenRunNotice>;
  controls: PublicViewerControl[];
  savedViews: SavedViewerView[];
  filterValues: Record<string, unknown>;
  filterBusy: boolean;
  filterError: string;
  onFilterChange: (next: Record<string, unknown>) => void;
  onSaveView: (name: string, values: Record<string, unknown>) => void;
  onApplyView: (view: SavedViewerView) => void;
  calculators?: PublicShareCalculatorDef[];
  onCalculate?: (
    calculatorId: string,
    values: Record<string, number>
  ) => Promise<{ value: number; output_label?: string }>;
  onPageTime?: (pageId: string, seconds: number, opts?: { unload?: boolean }) => void;
}) {
  const workspace = payload.workspace?.name?.trim() || 'this workspace';
  const projectName = payload.project.name?.trim() || 'Shared report';
  const updated =
    formatShareUpdated(payload.report?.updated_at || payload.project.updated_at) || '';
  const loginHref = `/login?${new URLSearchParams({ returnTo: `/s/${token}` })}`;
  const isOutput = payload.share.kind === 'output';
  const wantedObject = String(objectId || '').trim();
  const pages = useMemo(() => {
    const all = payload.report?.pages || [];
    if (!wantedObject) return all;
    return all
      .map(page => ({
        ...page,
        objects: (page.objects || []).filter(
          obj => String(obj.run_id || '') === wantedObject || String(obj.id || '') === wantedObject
        ),
      }))
      .filter(page => (page.objects || []).length > 0);
  }, [payload.report?.pages, wantedObject]);
  const sharedPageIds = useMemo(
    () => new Set(pages.map(page => String(page.id || '')).filter(Boolean)),
    [pages]
  );
  const [activePageId, setActivePageId] = useState(pages[0]?.id || '');
  const [pageHistory, setPageHistory] = useState<string[]>([]);
  const activePage = useMemo(() => {
    if (!pages.length) return undefined;
    return pages.find(page => page.id === activePageId) || pages[0];
  }, [pages, activePageId]);
  const textObjects = pageTextObjects(activePage);
  const headlineSegments = publicTextSegments(textObjects[0], sharedPageIds);
  const insightBlocks = textObjects.slice(1).map(obj => publicTextSegments(obj, sharedPageIds));
  const headlineFallback =
    readerPageTitle(activePage?.title, '') || payload.share.title || projectName;
  const runMap = payload.report?.runs || {};
  const pageRunIdList = pageRunIds(activePage);
  const pageRuns = pageRunIdList
    .map(id => runMap[id])
    .filter((row): row is Record<string, unknown> => Boolean(row));
  const pageHidden = pageRunIdList.filter(id => hiddenRuns[id]);
  const outputRun = payload.run;
  const sharedCount = payload.report?.shared_count ?? pages.length;
  const totalCount = payload.report?.total_count ?? pages.length;
  const groupControl = useMemo(
    () => (!isOutput ? groupSwitcherControl(controls) : null),
    [controls, isOutput]
  );
  const visualization = controls.find(control => control.type === 'visualization');
  const chartKind = visualization ? String(filterValues[visualization.id] || '') : '';
  const barControls = useMemo(
    () => controlsWithoutGroupSwitcher(controls, groupControl),
    [controls, groupControl]
  );
  const showPageList = !isOutput && pages.length > 0;
  const showLeftRail = Boolean(groupControl) || showPageList;
  const appendixHidden = !isOutput && totalCount > sharedCount;
  const evidenceIds = evidencePageIdsFromPage(activePage, sharedPageIds);
  const evidencePages = evidenceIds
    .map(id => pages.find(page => page.id === id))
    .filter((page): page is PublicShareReportPage => Boolean(page));
  const orderedPageIds = useMemo(
    () => pages.map(page => String(page.id || '')).filter(Boolean),
    [pages]
  );

  const goToPage = (pageId: string) => {
    if (!sharedPageIds.has(pageId)) return;
    setPageHistory(previous => {
      const current = String(activePageId || '');
      if (!current || current === pageId) return previous;
      return [...previous, current].slice(-40);
    });
    setActivePageId(pageId);
  };

  const goNav = (nav: PageNavKind) => {
    const nextId = resolvePublicNavTarget(nav, {
      pageIds: orderedPageIds,
      currentPageId: String(activePageId || ''),
      history: pageHistory,
    });
    if (nextId) goToPage(nextId);
  };

  const lastPageId = useRef(String(activePage?.id || 'report'));
  const flushedForUnload = useRef(false);
  const activeMs = useRef(0);
  const sliceStarted = useRef(Date.now());
  const lastActivity = useRef(Date.now());
  const counting = useRef(typeof document === 'undefined' || document.visibilityState !== 'hidden');
  const accruePageTime = () => {
    if (!counting.current) return;
    const now = Date.now();
    const idleAt = lastActivity.current + PAGE_TIME_IDLE_MS;
    const end = Math.min(now, idleAt);
    if (end > sliceStarted.current) activeMs.current += end - sliceStarted.current;
    sliceStarted.current = now;
    if (now >= idleAt) counting.current = false;
  };
  const flushPageTime = (minimumSeconds = 0, opts?: { unload?: boolean }) => {
    if (!onPageTime) return;
    accruePageTime();
    const elapsed = Math.round(activeMs.current / 1000);
    const seconds = Math.max(elapsed, minimumSeconds);
    activeMs.current = 0;
    sliceStarted.current = Date.now();
    if (seconds > 0) {
      onPageTime(lastPageId.current, seconds, opts);
      if (opts?.unload) flushedForUnload.current = true;
    }
  };
  useEffect(() => {
    activeMs.current = 0;
    sliceStarted.current = Date.now();
    lastActivity.current = Date.now();
    counting.current = document.visibilityState !== 'hidden';
    lastPageId.current = String(activePage?.id || 'report');
    flushedForUnload.current = false;
    // Heartbeat so a short open still lands in Time per page (TEN-171 C7).
    if (onPageTime) onPageTime(lastPageId.current, 1);
    return () => {
      // Page change: flush at least 1s so a quick flip still lands (TEN-171 C7).
      if (!flushedForUnload.current) flushPageTime(1);
    };
    // flushPageTime closes over the latest onPageTime / page id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage?.id, onPageTime]);
  useEffect(() => {
    if (!onPageTime) return;
    const onActivity = () => {
      accruePageTime();
      lastActivity.current = Date.now();
      if (document.visibilityState !== 'hidden') {
        counting.current = true;
        sliceStarted.current = Date.now();
      }
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        flushPageTime(1, { unload: true });
        counting.current = false;
        return;
      }
      lastActivity.current = Date.now();
      sliceStarted.current = Date.now();
      counting.current = true;
    };
    const onUnload = () => flushPageTime(1, { unload: true });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    window.addEventListener('scroll', onActivity, true);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('scroll', onActivity, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPageTime, activePage?.id]);

  return (
    <div className="pv" data-embedded={embedded ? 'true' : 'false'}>
      <header className="pv-header">
        <div className="pv-brand">
          <span className="pv-logo" aria-hidden="true" />
          <span className="pv-titles">
            <strong>
              {isOutput ? String(payload.share.title || headlineFallback) : projectName}
            </strong>
            <span>
              Shared by {workspace}
              {updated ? ` · updated ${updated}` : ''} · read-only
            </span>
          </span>
        </div>
        <div className="pv-actions">
          {embedded ? null : (
            <>
              <Button type="button" className="pv-btn" onClick={() => window.print()}>
                Download PDF
              </Button>
              <Link className="pv-btn" href={loginHref}>
                Sign in to comment
              </Link>
            </>
          )}
          <span className="pv-made">Made with Tensr</span>
        </div>
      </header>
      <div className="pv-body">
        {showLeftRail ? (
          <aside
            className="pv-pages"
            aria-label={groupControl ? 'Groups and pages' : 'Shared pages'}
          >
            {groupControl ? (
              <PublicShareGroupRail
                control={groupControl}
                value={filterValues[groupControl.id]}
                onPick={next => {
                  const values = { ...filterValues };
                  if (next === '__all__') delete values[groupControl.id];
                  else values[groupControl.id] = next;
                  onFilterChange(values);
                }}
              />
            ) : null}
            {showPageList ? (
              <>
                <p className="pv-pages-label">Pages · {sharedCount} shared</p>
                <nav className="pv-page-list">
                  {pages.map((page, index) => {
                    const id = String(page.id || index);
                    const selected = (activePage?.id || pages[0]?.id) === page.id;
                    return (
                      <Button
                        key={id}
                        type="button"
                        className="pv-page-item"
                        data-active={selected ? 'true' : 'false'}
                        onClick={() => goToPage(String(page.id || ''))}
                      >
                        {index + 1} · {readerPageTitle(page.title, 'Page')}
                      </Button>
                    );
                  })}
                </nav>
                {appendixHidden ? (
                  <p className="pv-pages-note">
                    The appendix isn&apos;t shared. Ask {workspace} for the full report.
                  </p>
                ) : null}
              </>
            ) : null}
          </aside>
        ) : null}
        <main className="pv-main">
          {!isOutput && (barControls.length || groupControl) ? (
            <div className="pv-switcher">
              <ShareViewerFilters
                controls={barControls}
                savedViews={savedViews}
                values={filterValues}
                busy={filterBusy}
                error={filterError}
                onChange={onFilterChange}
                onSaveView={onSaveView}
                onApplyView={onApplyView}
                viewsOnly={Boolean(groupControl) && !barControls.length}
              />
            </div>
          ) : null}
          <article className="pv-slide">
            {isOutput ? (
              <>
                <h1 className="pv-headline">{String(payload.share.title || 'Output')}</h1>
                <ShareViewerFilters
                  controls={controls}
                  savedViews={savedViews}
                  values={filterValues}
                  busy={filterBusy}
                  error={filterError}
                  onChange={onFilterChange}
                  onSaveView={onSaveView}
                  onApplyView={onApplyView}
                />
                {outputRun ? (
                  <RunBlock run={outputRun} chartKind={chartKind} />
                ) : (
                  <p className="pv-muted">This output has nothing to show.</p>
                )}
              </>
            ) : (
              <>
                {headlineSegments.length ? (
                  <LinkedSegments
                    as="h1"
                    className="pv-headline"
                    segments={headlineSegments}
                    onPageLink={goToPage}
                    onNavLink={goNav}
                  />
                ) : (
                  <h1 className="pv-headline">{headlineFallback}</h1>
                )}
                {insightBlocks.map((segments, index) => (
                  <LinkedSegments
                    key={`insight-${index}`}
                    className="pv-insight"
                    segments={segments}
                    onPageLink={goToPage}
                    onNavLink={goNav}
                  />
                ))}
                {pageRuns.map(run => (
                  <div key={String(run.id)} className="pv-run" data-run={String(run.id || '')}>
                    <RunBlock run={run} chartKind={chartKind} />
                    {viewerBaseLabel(run) ? (
                      <p className="pv-run-base">{viewerBaseLabel(run)}</p>
                    ) : null}
                  </div>
                ))}
                {pageHidden.map(id => (
                  <PublicShareSmallBase
                    key={id}
                    title={hiddenRuns[id].title}
                    reason={hiddenRuns[id].reason}
                    onWiden={() => onFilterChange({})}
                  />
                ))}
                {!pageRuns.length &&
                !pageHidden.length &&
                !headlineSegments.length &&
                !insightBlocks.length ? (
                  <p className="pv-muted">This page has nothing to show yet.</p>
                ) : null}
                {evidencePages.length ? (
                  <nav className="pv-evidence" aria-label="Evidence pages">
                    {evidencePages.map(page => (
                      <Button
                        key={String(page.id)}
                        type="button"
                        className="pv-evidence-link"
                        onClick={() => goToPage(String(page.id || ''))}
                      >
                        {readerPageTitle(page.title, 'Evidence')}
                      </Button>
                    ))}
                  </nav>
                ) : null}
                <p className="pv-base">Click any number to see where it came from.</p>
                {calculators.length && onCalculate
                  ? calculators.map(calc => (
                      <PublicShareCalculator
                        key={calc.id}
                        calculator={calc}
                        onEvaluate={values => onCalculate(calc.id, values)}
                      />
                    ))
                  : null}
              </>
            )}
            {isOutput && calculators.length && onCalculate
              ? calculators.map(calc => (
                  <PublicShareCalculator
                    key={calc.id}
                    calculator={calc}
                    onEvaluate={values => onCalculate(calc.id, values)}
                  />
                ))
              : null}
          </article>
        </main>
      </div>
    </div>
  );
}
