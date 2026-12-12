'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnalysisReportView } from '@/components/organisms/analysis-report-view';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { PublicShareDrill } from '@/components/flow/public-share-drill';
import {
  PublicShareCalculator,
  type PublicShareCalculatorDef,
} from '@/components/flow/public-share-calculator';
import { PublicShareSmallBase } from '@/components/flow/public-share-small-base';
import { runDocument } from '@/components/flow/run-document';
import { PublicShareGroupRail } from '@/components/flow/public-share-group-rail';
import { ShareViewerFilters } from '@/components/flow/share-viewer-filters';
import {
  formatShareUpdated,
  viewerBaseLabel,
  type HiddenRunNotice,
  type PublicSharePayload,
  type PublicShareReportPage,
} from '@/lib/public-share';
import { bannerBookFromPublicRun } from '@/lib/public-share-banner-book';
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
import { publicShareReportForViewer } from '@/lib/public-share-report';
import type { AnalysisReport } from '@/lib/analysis-report-types';
import type { PublicViewerControl, SavedViewerView } from '@/lib/share-viewer-controls';

function storedReport(run: Record<string, unknown> | undefined): AnalysisReport | null {
  if (!run) return null;
  const report = run.report;
  if (!report || typeof report !== 'object') return null;
  const record = report as AnalysisReport;
  if (!record.meta || typeof record.meta.title !== 'string' || !Array.isArray(record.tables)) {
    return null;
  }
  return publicShareReportForViewer(record);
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

export function RunBlock({ run }: { run: Record<string, unknown> }) {
  const bannerBook = bannerBookFromPublicRun(run);
  // Banner books: clickable number drill-down (TEN-171 / Paper TEN-171 · Number drill-down).
  // Prefer this over the static report grid so "Click any number…" works.
  if (bannerBook) {
    return <PublicShareDrill book={bannerBook} />;
  }
  const fullReport = storedReport(run);
  const document = runDocument(run);
  if (fullReport) {
    return (
      <AnalysisReportView
        report={fullReport}
        rawResult={
          run.result && typeof run.result === 'object'
            ? (run.result as Record<string, unknown>)
            : null
        }
        datasetId={String(run.dataset_id || '')}
        analysisRunId={String(run.id || '')}
      />
    );
  }
  return (
    <>
      {document?.summary ? <p className="pv-insight">{document.summary}</p> : null}
      {(document?.tables || []).map(table => (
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

export function PublicShareViewer({
  token,
  embedded = false,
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
  onPageTime?: (pageId: string, seconds: number) => void;
}) {
  const workspace = payload.workspace?.name?.trim() || 'this workspace';
  const projectName = payload.project.name?.trim() || 'Shared report';
  const updated =
    formatShareUpdated(payload.report?.updated_at || payload.project.updated_at) || '';
  const loginHref = `/login?${new URLSearchParams({ returnTo: `/s/${token}` })}`;
  const isOutput = payload.share.kind === 'output';
  const pages = payload.report?.pages || [];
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
  const headlineFallback = activePage?.title || payload.share.title || projectName;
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

  const pageStarted = useRef(Date.now());
  const lastPageId = useRef(String(activePage?.id || 'report'));
  const flushPageTime = () => {
    if (!onPageTime) return;
    const seconds = Math.round((Date.now() - pageStarted.current) / 1000);
    if (seconds > 0) onPageTime(lastPageId.current, seconds);
    pageStarted.current = Date.now();
  };
  useEffect(() => {
    pageStarted.current = Date.now();
    lastPageId.current = String(activePage?.id || 'report');
    return () => {
      flushPageTime();
    };
    // flushPageTime closes over the latest onPageTime / page id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage?.id, onPageTime]);
  useEffect(() => {
    if (!onPageTime) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushPageTime();
    };
    const onUnload = () => flushPageTime();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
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
                busy={filterBusy}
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
                        onClick={() => setActivePageId(String(page.id || ''))}
                      >
                        {index + 1} · {page.title || 'Page'}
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
                  <RunBlock run={outputRun} />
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
                  <div key={String(run.id)} className="pv-run">
                    <RunBlock run={run} />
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
                        {page.title || 'Evidence'}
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
