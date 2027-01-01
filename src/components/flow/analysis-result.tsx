'use client';

import { useEffect, useRef, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import { normalizeProjectTableSettings } from '@/lib/project-table-settings';
import './analysis-result.css';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import type { RunTable } from '@/components/flow/run-document';
import { FlowMarkdown } from '@/components/flow/flow-markdown';
import { formatDecimalText } from '@/components/flow/result-tables';
import { answerWithoutTables, guardUserText } from '@/components/flow/chat-output';
import { fetchAnalysisRun, R_CHECK_POLL_MS, rCheckPhase } from '@/lib/analysis-runs';
import { ChoiceSelect } from '@/components/ui/select';
import {
  loadOutputPreferences,
  loadResultDecimals,
  OUTPUT_PREFERENCES_EVENT,
  resolvedDecimalPlaces,
  saveResultDecimals,
} from '@/lib/output-preferences';
import { decimalPlaceOptions } from '@/lib/output-preferences';
import { exportTableAsImage } from '@/utils/table-export';
import { appendResultToDeck, exportResultAsPptx } from '@/lib/output-pptx';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { dedupeSameFigures } from '@/lib/flow-result-charts';
import { AgentInlineChart } from '@/components/organisms/agent-inline-chart';
import { exportSvgElementAsPng } from '@/utils/chart-export';
import { ExplainThisPanel } from '@/components/flow/explain-this-panel';
import { DuplicationPanel, type DuplicationPanelData } from '@/components/flow/duplication-panel';
import { TURF_PANEL_TABLES, TurfPanel, turfPanelFromTables } from '@/components/flow/turf-panel';
import {
  DRIVERS_PANEL_CHART,
  DRIVERS_PANEL_TABLES,
  DriversPanel,
  driversPanelFromTables,
} from '@/components/flow/drivers-panel';
import {
  MAXDIFF_PANEL_CHART,
  MAXDIFF_PANEL_TABLES,
  MaxDiffPanel,
  maxdiffPanelFromTables,
} from '@/components/flow/maxdiff-panel';
import {
  VAN_WESTENDORP_PANEL_CHART,
  VAN_WESTENDORP_PANEL_TABLES,
  VanWestendorpPanel,
  vanWestendorpPanelFromTables,
} from '@/components/flow/van-westendorp-panel';
import {
  GABOR_GRANGER_PANEL_CHART,
  GABOR_GRANGER_PANEL_TABLES,
  GaborGrangerPanel,
  gaborGrangerPanelFromTables,
} from '@/components/flow/gabor-granger-panel';
import {
  CONJOINT_PANEL_CHART,
  CONJOINT_PANEL_TABLES,
  ConjointPanel,
  conjointPanelFromTables,
} from '@/components/flow/conjoint-panel';
import { ChoiceSavePanel } from '@/components/flow/choice-save-panel';
import {
  StandoutStatsPanel,
  standoutMetaLine,
  type StandoutPanelData,
} from '@/components/flow/standout-stats-panel';
import { workbookFromRunDocument } from '@/components/flow/export-dialog';
import { useOutputStyle } from '@/hooks/use-output-style';
import {
  getOutputStyle,
  isItalicHeader,
  reportedWriteUp,
  restyleColumnHeaders,
  restylePValueCells,
  tableCaption,
  type OutputStyleId,
  type ReportedMetric,
  type WriteUpFigures,
} from '@/lib/output-styles';

/** Column role for a theme table so the count, share, and quote each keep their own space. */
export function quoteColumnFit(header: string): 'count' | 'share' | 'quote' | 'label' {
  const name = header.trim().toLowerCase();
  if (name === 'quote') return 'quote';
  if (name === 'count' || name === 'n') return 'count';
  if (name.includes('%')) return 'share';
  return 'label';
}

/** The shared result: a lead, charts, the tables, one footnote, and checks folded away. */
export function AnalysisResult({
  lead,
  tables,
  charts = [],
  footnote,
  checks,
  script,
  pythonScript,
  rCheck,
  rStatement,
  rReason,
  runId,
  datasetId,
  projectId,
  templateName,
  templateBase64,
  duplication,
  standout,
  audience,
  onStandoutAddProfileSlide,
  onStandoutCompare,
  standoutCompareAudienceLabel,
  askOnly = false,
  outputStyle,
  metrics,
  writeUp,
  projectDecimalPlaces,
}: {
  lead?: string;
  tables: RunTable[];
  charts?: AnalysisReportChart[];
  footnote?: string;
  checks?: string[];
  script?: string;
  /** Python that reproduces the same figures (TEN-174 C9). */
  pythonScript?: string;
  rCheck?: string;
  rStatement?: string;
  /** figures_differ: the independent R run printed different figures (TEN-192). */
  rReason?: string;
  runId?: string;
  datasetId?: string;
  projectId?: string;
  templateName?: string;
  templateBase64?: string;
  duplication?: DuplicationPanelData;
  standout?: StandoutPanelData;
  audience?: string;
  onStandoutAddProfileSlide?: () => void;
  onStandoutCompare?: () => void;
  standoutCompareAudienceLabel?: string;
  /** Can ask members download answers but cannot append to a saved deck. */
  askOnly?: boolean;
  /** The academic style to print in. Defaults to the project's style (APA 7 until changed). */
  outputStyle?: OutputStyleId;
  /** The run's headline figures, used to write the reported result in the style. */
  metrics?: ReportedMetric[];
  /** The figures behind a written result, so the write-up names the test, df, M and SD. */
  writeUp?: WriteUpFigures | null;
  /** Project table decimals. Used when this card has no override of its own. */
  projectDecimalPlaces?: number | null;
}) {
  const [projectStyle] = useOutputStyle(projectId);
  const style = getOutputStyle(outputStyle ?? projectStyle);
  const styleId = (outputStyle ?? projectStyle) as OutputStyleId;
  const [decimalOverride, setDecimalOverride] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = loadResultDecimals(runId);
    if (saved !== undefined) return saved;
    return loadOutputPreferences().decimalPlaces;
  });
  const [loadedProjectPlaces, setLoadedProjectPlaces] = useState<number | null>(
    typeof projectDecimalPlaces === 'number' ? projectDecimalPlaces : null
  );
  useEffect(() => {
    if (typeof projectDecimalPlaces === 'number' && Number.isFinite(projectDecimalPlaces)) {
      setLoadedProjectPlaces(projectDecimalPlaces);
      return;
    }
    if (!projectId) return;
    let cancelled = false;
    void flowJson<{ project?: { table_settings?: unknown } }>(
      `/api/projects/${encodeURIComponent(projectId)}`
    )
      .then(page => {
        const places = normalizeProjectTableSettings(page.project?.table_settings).decimals
          ?.decimal_places;
        if (!cancelled && typeof places === 'number') setLoadedProjectPlaces(places);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, projectDecimalPlaces]);
  const places =
    typeof decimalOverride === 'number'
      ? decimalOverride
      : typeof loadedProjectPlaces === 'number' && Number.isFinite(loadedProjectPlaces)
        ? Math.max(0, Math.min(6, Math.round(loadedProjectPlaces)))
        : resolvedDecimalPlaces({ decimalPlaces: null }, styleId);
  // Chat shares stay at 1 decimal (53.6%) unless the card decimal control is changed.
  const sharePlaces = typeof decimalOverride === 'number' ? places : 1;
  const [checksOpen, setChecksOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportNote, setExportNote] = useState('');
  const [exportBusy, setExportBusy] = useState('');
  const card = useRef<HTMLDivElement>(null);
  const download = (kind: 'xlsx' | 'png') => {
    if (kind === 'xlsx') {
      if (!tables.length) {
        setExportNote('This output has no table to put in Excel.');
        return;
      }
      const stem =
        tables
          .find(table => table.title)
          ?.title?.replace(/[^\w.-]+/g, '-')
          .slice(0, 40) || 'table';
      runExport('xlsx', () =>
        workbookFromRunDocument(
          {
            title: stem,
            op: 'table',
            summary: leadText || '',
            base: null,
            createdAt: new Date().toISOString(),
            tables,
            checks: checks || [],
            script: script || '',
          },
          stem,
          { datasetId }
        )
      );
      return;
    }
    if (charts.length) {
      const svg = card.current?.querySelector('.analysis-charts svg, svg');
      if (svg instanceof SVGSVGElement) {
        const title = 'title' in charts[0] ? String(charts[0].title || 'chart') : 'chart';
        void exportSvgElementAsPng(svg, title);
        return;
      }
    }
    const table = card.current?.querySelector('table');
    if (!(table instanceof HTMLElement)) return;
    void exportTableAsImage(table, { filename: 'table' });
  };
  const runExport = (name: string, action: () => Promise<void>) => {
    setExportBusy(name);
    setExportNote('');
    void action()
      .then(() =>
        setExportNote(
          name === 'pptx'
            ? 'PowerPoint slide downloaded.'
            : name === 'xlsx'
              ? 'Excel table downloaded.'
              : 'Added to the deck.'
        )
      )
      .catch(err =>
        setExportNote(err instanceof Error ? err.message : 'The export did not finish.')
      )
      .finally(() => setExportBusy(''));
  };
  const [scriptOpen, setScriptOpen] = useState<'r' | 'python' | null>(null);
  const [mark, setMark] = useState({
    kind: rCheck || '',
    statement: rStatement || '',
    reason: rReason || '',
  });
  const [showAnyway, setShowAnyway] = useState(false);
  useEffect(() => {
    setMark({ kind: rCheck || '', statement: rStatement || '', reason: rReason || '' });
  }, [rCheck, rStatement, rReason]);
  useEffect(() => {
    const apply = () => {
      const saved = loadResultDecimals(runId);
      if (saved !== undefined) {
        setDecimalOverride(saved);
        return;
      }
      setDecimalOverride(loadOutputPreferences().decimalPlaces);
    };
    apply();
    window.addEventListener(OUTPUT_PREFERENCES_EVENT, apply);
    return () => window.removeEventListener(OUTPUT_PREFERENCES_EVENT, apply);
  }, [outputStyle, projectStyle, runId]);
  const setCardDecimals = (value: number | null) => {
    setDecimalOverride(value);
    saveResultDecimals(runId, value);
  };
  useEffect(() => {
    if ((rCheck || '') !== 'pending') return;
    if (!runId) {
      setMark({ kind: 'unknown', statement: 'R check unavailable.', reason: '' });
      return;
    }
    let cancelled = false;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (rCheckPhase(polls) === 'unavailable') {
        window.clearInterval(timer);
        if (!cancelled) setMark({ kind: 'unknown', statement: 'R check unavailable.', reason: '' });
        return;
      }
      void fetchAnalysisRun(runId).then(run => {
        const next = run?.report?.r_syntax_verification;
        if (cancelled || !next || next.kind === 'pending') return;
        setMark({ kind: next.kind, statement: next.statement || '', reason: next.reason || '' });
        window.clearInterval(timer);
      });
    }, R_CHECK_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [rCheck, runId]);
  const shownCheck = mark.kind || rCheck;
  const rawStatement = mark.statement || rStatement;
  // The independent R run printed different figures (a different base, say). The
  // figures stay behind a notice until the person chooses to look (TEN-192). A check
  // that failed to run is not a mismatch and holds nothing back (TEN-40).
  const figuresDiffer =
    shownCheck === 'mismatch' ||
    (shownCheck === 'not_verified' && mark.reason === 'figures_differ');
  const shownStatement =
    guardUserText(rawStatement || '') || (figuresDiffer ? 'The check did not match.' : '');
  // "unknown" means R did not stamp this table. Do not put "Check not run" on the
  // footnote while a Checks fold may list explanatory notes (TEN-249).
  // Pending stays off the footnote once the reply has landed (TEN-245) — poll still
  // upgrades to "Checked in R" / mismatch when the verification finishes.
  const held = figuresDiffer && !showAnyway;
  const checkLabel =
    shownCheck === 'pending'
      ? ''
      : figuresDiffer
        ? 'R mismatch'
        : shownCheck === 'unknown' || shownCheck === 'not_verified'
          ? ''
          : shownCheck
            ? 'Checked in R'
            : '';
  const checkDetail =
    shownCheck === 'unknown' || shownCheck === 'pending' || !figuresDiffer
      ? ''
      : shownStatement && shownStatement !== 'R check unavailable.'
        ? ` · ${shownStatement}`
        : '';
  const checkNote = checkLabel ? `${checkLabel}${checkDetail}` : '';
  const leadText =
    lead && shownStatement && lead.includes(shownStatement)
      ? lead
          .split('\n')
          .map(line => line.replace(shownStatement, '').trim())
          .filter(Boolean)
          .join('\n')
      : lead;
  const foot = duplication || standout ? '' : [footnote, checkNote].filter(Boolean).join(' · ');
  if (!leadText && !tables.length && !charts.length && !foot && !duplication && !standout) {
    return null;
  }
  const explainTitle =
    (duplication ? 'Duplication' : '') ||
    (standout ? 'Standout stats' : '') ||
    tables.find(table => table.title)?.title ||
    (charts[0] && 'title' in charts[0] ? String(charts[0].title || '') : '') ||
    'This output';
  const turf = duplication || standout || held ? null : turfPanelFromTables(tables);
  const drivers = duplication || standout || held || turf ? null : driversPanelFromTables(tables);
  const maxdiff =
    duplication || standout || held || turf || drivers ? null : maxdiffPanelFromTables(tables);
  const vanWestendorp =
    duplication || standout || held || turf || drivers || maxdiff
      ? null
      : vanWestendorpPanelFromTables(tables);
  const gaborGranger =
    duplication || standout || held || turf || drivers || maxdiff || vanWestendorp
      ? null
      : gaborGrangerPanelFromTables(tables);
  const conjoint =
    duplication || standout || held || turf || drivers || maxdiff || vanWestendorp || gaborGranger
      ? null
      : conjointPanelFromTables(tables);
  const shownTables =
    duplication || standout || held
      ? []
      : turf
        ? tables.filter(table => !TURF_PANEL_TABLES.includes(String(table.title || '').trim()))
        : drivers
          ? tables.filter(table => !DRIVERS_PANEL_TABLES.includes(String(table.title || '').trim()))
          : maxdiff
            ? tables.filter(table => {
                const title = String(table.title || '').trim();
                const countScore = tables.some(
                  other =>
                    String(other.title || '')
                      .trim()
                      .toLowerCase() === 'preference score'
                );
                return (
                  !MAXDIFF_PANEL_TABLES.includes(title) &&
                  !/^best and worst counts/i.test(title) &&
                  !/^preference score$/i.test(title) &&
                  !(countScore && /^utilities$/i.test(title))
                );
              })
            : vanWestendorp
              ? tables.filter(
                  table => !VAN_WESTENDORP_PANEL_TABLES.includes(String(table.title || '').trim())
                )
              : gaborGranger
                ? tables.filter(
                    table => !GABOR_GRANGER_PANEL_TABLES.includes(String(table.title || '').trim())
                  )
                : conjoint
                  ? tables.filter(
                      table => !CONJOINT_PANEL_TABLES.includes(String(table.title || '').trim())
                    )
                  : tables;
  const shownCharts = held
    ? []
    : dedupeSameFigures(
        drivers
          ? charts.filter(
              chart =>
                !('title' in chart) || String(chart.title || '').trim() !== DRIVERS_PANEL_CHART
            )
          : maxdiff
            ? charts.filter(
                chart =>
                  !('title' in chart) || String(chart.title || '').trim() !== MAXDIFF_PANEL_CHART
              )
            : vanWestendorp
              ? charts.filter(
                  chart =>
                    !('title' in chart) ||
                    String(chart.title || '').trim() !== VAN_WESTENDORP_PANEL_CHART
                )
              : gaborGranger
                ? charts.filter(
                    chart =>
                      !('title' in chart) ||
                      String(chart.title || '').trim() !== GABOR_GRANGER_PANEL_CHART
                  )
                : conjoint
                  ? charts.filter(
                      chart =>
                        !('title' in chart) ||
                        String(chart.title || '').trim() !== CONJOINT_PANEL_CHART
                    )
                  : charts
      );
  const splitLead = leadText
    ? leadText
        .split(/\n\n+/)
        .map(part => part.trim())
        .filter(Boolean)
    : [];
  const standoutHeadline = standout
    ? String(standout.lead || '').trim() || (splitLead.length ? splitLead[0] : leadText || '')
    : '';
  const headline = duplication && splitLead.length > 1 ? splitLead[0] : '';
  const bodyLead = duplication && splitLead.length > 1 ? splitLead.slice(1).join('\n\n') : leadText;
  const leadPlaces = leadText?.match(/=\s*-?\d+\.(\d+)/)?.[1]?.length;
  const reportedPlaces =
    typeof decimalOverride === 'number'
      ? places
      : typeof leadPlaces === 'number'
        ? leadPlaces
        : places;
  const reported = shownTables.length
    ? reportedWriteUp(style, { metrics, writeUp }, { markup: 'html', decimals: reportedPlaces })
    : '';
  const shownLead = shownTables.length ? answerWithoutTables(bodyLead || '') : bodyLead || '';
  return (
    <div className="analysis-result" ref={card}>
      <ExplainThisPanel
        title={explainTitle}
        lead={held ? '' : leadText}
        footnote={footnote}
        checks={checks}
        projectId={projectId}
        datasetId={datasetId}
      />
      {figuresDiffer ? (
        held ? (
          <div className="analysis-held" role="alert" data-testid="analysis-held">
            <h3 className="analysis-held-title">
              The R check did not match, so these figures are held back
            </h3>
            <p className="analysis-held-copy">
              An independent run in R printed different figures for this output, for example a
              different base. Don&apos;t quote or export them. Ask again to rerun, or open the R
              script to compare.
            </p>
            <div className="analysis-held-actions">
              <Button type="button" className="flow-btn" onClick={() => setShowAnyway(true)}>
                Show figures anyway
              </Button>
              <span className="flow-muted">
                The notice stays on the card until the check passes.
              </span>
            </div>
          </div>
        ) : (
          <p className="analysis-held-strip" role="status" data-testid="analysis-held-strip">
            <strong>Not confirmed</strong> The R check did not match. Treat these figures as
            unchecked.
          </p>
        )
      ) : null}
      {shownTables.length || shownCharts.length ? (
        <div className="analysis-export">
          <Button type="button" className="flow-btn" onClick={() => setExportOpen(open => !open)}>
            {exportOpen ? 'Close export' : 'Export'}
          </Button>
          {exportOpen ? (
            <div className="analysis-export-menu" role="menu">
              <Button
                type="button"
                className="flow-btn"
                role="menuitem"
                // Only the in-flight format is disabled so a second format stays
                // clickable while the first download settles (overview-deck export test).
                disabled={exportBusy === 'pptx'}
                onClick={() =>
                  runExport('pptx', () =>
                    exportResultAsPptx({
                      runId,
                      lead: leadText,
                      tables,
                      footnote,
                      projectId,
                      templateBase64,
                      templateName,
                    })
                  )
                }
              >
                PowerPoint slide
              </Button>
              <p className="flow-muted">
                {templateName
                  ? `On ${templateName.replace(/\.(pptx|potx)$/i, '')} · editable chart`
                  : 'On the template chosen for this project · editable chart'}
              </p>
              {askOnly ? null : (
                <>
                  <Button
                    type="button"
                    className="flow-btn"
                    role="menuitem"
                    disabled={exportBusy === 'deck' || !datasetId}
                    onClick={() =>
                      runExport('deck', () =>
                        appendResultToDeck({
                          datasetId: datasetId || '',
                          lead: leadText,
                          tables,
                          footnote,
                          templateBase64,
                          templateName,
                        })
                      )
                    }
                  >
                    Add to a deck…
                  </Button>
                  <p className="flow-muted">Append to a saved deck in Report</p>
                </>
              )}
              {tables.length ? (
                <Button
                  type="button"
                  className="flow-btn"
                  role="menuitem"
                  disabled={exportBusy === 'xlsx'}
                  onClick={() => download('xlsx')}
                >
                  Excel table
                </Button>
              ) : null}
              <Button
                type="button"
                className="flow-btn"
                role="menuitem"
                onClick={() => download('png')}
              >
                Image (PNG)
              </Button>
              {exportNote ? <p className="flow-muted">{exportNote}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {duplication && !held ? (
        <div className="duplication-output">
          <div className="duplication-meta">
            <span className="duplication-badge">Duplication</span>
            <span className="duplication-meta-line">
              {[
                audience?.trim() || 'All respondents',
                'weighted to people',
                checkLabel || undefined,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          {headline ? <p className="duplication-headline">{headline}</p> : null}
          {bodyLead ? (
            <div className="analysis-lead duplication-lead">
              <FlowMarkdown>{bodyLead}</FlowMarkdown>
            </div>
          ) : null}
          <DuplicationPanel
            panel={duplication}
            rCheck={shownCheck}
            rStatement={shownStatement}
            audience={audience}
          />
        </div>
      ) : null}
      {standout && !duplication && !held ? (
        <div className="standout-stats-output" data-testid="standout-stats-output">
          <div className="standout-stats-meta">
            <span className="standout-stats-badge">Standout stats</span>
            <span className="standout-stats-meta-line">{standoutMetaLine(standout)}</span>
          </div>
          {standoutHeadline ? <p className="standout-stats-headline">{standoutHeadline}</p> : null}
          <StandoutStatsPanel
            panel={standout}
            onAddProfileSlide={onStandoutAddProfileSlide}
            onCompare={onStandoutCompare}
            compareAudienceLabel={standoutCompareAudienceLabel}
          />
        </div>
      ) : null}
      {!duplication && !standout && !held && shownLead ? (
        <div className="analysis-lead">
          <FlowMarkdown>{shownLead}</FlowMarkdown>
        </div>
      ) : null}
      {reported ? (
        <div>
          <p
            className="analysis-reported"
            data-testid="analysis-reported"
            dangerouslySetInnerHTML={{ __html: reported }}
          />
          <p className="analysis-reported-note">Reported in {style.label}</p>
        </div>
      ) : null}
      {shownTables.length ? (
        <label className="analysis-decimals">
          <span className="analysis-decimals-label">Decimals</span>
          <ChoiceSelect
            aria-label="Decimal places"
            className="flow-input analysis-decimals-select"
            value={decimalOverride === null ? '' : String(decimalOverride)}
            onValueChange={value => setCardDecimals(value === '' ? null : Number(value))}
            options={decimalPlaceOptions(styleId, loadedProjectPlaces)}
          />
        </label>
      ) : null}
      {turf ? <TurfPanel panel={turf} /> : null}
      {drivers ? <DriversPanel panel={drivers} /> : null}
      {maxdiff ? <MaxDiffPanel panel={maxdiff} /> : null}
      {vanWestendorp ? <VanWestendorpPanel panel={vanWestendorp} /> : null}
      {gaborGranger ? <GaborGrangerPanel panel={gaborGranger} /> : null}
      {conjoint ? <ConjointPanel panel={conjoint} datasetId={datasetId} /> : null}
      <ChoiceSavePanel runId={runId} datasetId={datasetId} />
      {shownCharts.length ? (
        <div className="analysis-charts">
          {shownCharts.map((chart, index) => (
            <AgentInlineChart
              key={`${chart.kind}-${'title' in chart ? chart.title : index}-${index}`}
              chart={chart}
            />
          ))}
        </div>
      ) : null}
      {shownTables.map((table, index) => {
        const sourceColumns = Array.isArray(table.columns) ? table.columns : [];
        const sourceRows = Array.isArray(table.rows) ? table.rows : [];
        if (!sourceColumns.length || !sourceRows.length) return null;
        const quoteTable = sourceColumns.includes('Quote');
        // Every table prints in the style: p values, the p heading, italic symbols, the caption.
        const columns = restyleColumnHeaders(sourceColumns, style);
        const rows = restylePValueCells(sourceRows, sourceColumns, style);
        const [captionLabel, captionTitle] = table.title
          ? tableCaption(style, index + 1, table.title)
          : ['', ''];
        return (
          <section
            key={`${table.title}-${index}-${columns.join('-')}`}
            className={quoteTable ? 'analysis-table analysis-table-quote' : 'analysis-table'}
            data-rules={style.tableRules}
          >
            {table.title ? (
              <h3>
                {captionTitle ? (
                  <>
                    <span className="analysis-table-label">{captionLabel}</span>
                    <span className="analysis-table-title">{captionTitle}</span>
                  </>
                ) : (
                  captionLabel
                )}
              </h3>
            ) : null}
            <Table className="flow-table output-grid">
              {quoteTable ? (
                <colgroup>
                  {columns.map((column, index) => (
                    <col key={`${column}-${index}`} data-fit={quoteColumnFit(column)} />
                  ))}
                </colgroup>
              ) : null}
              <thead>
                <tr>
                  {columns.map((column, index) => (
                    <th
                      key={`${column}-${index}`}
                      data-fit={quoteTable ? quoteColumnFit(column) : undefined}
                    >
                      {isItalicHeader(column, style) ? <i>{column}</i> : column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${table.title}-${index}`}>
                    {row.map((value, cellIndex) => (
                      <td
                        key={`${index}-${cellIndex}`}
                        data-fit={quoteTable ? quoteColumnFit(columns[cellIndex] || '') : undefined}
                      >
                        {cellIndex === 0
                          ? value
                          : formatDecimalText(value, sharePlaces, columns[cellIndex] || '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
        );
      })}
      {foot ? <p className="flow-muted analysis-footnote">{foot}</p> : null}
      {!duplication && checks && checks.length ? (
        <div className="analysis-fold">
          <Button type="button" className="flow-btn" onClick={() => setChecksOpen(open => !open)}>
            {checksOpen ? 'Hide checks' : `Checks (${checks.length})`}
          </Button>
          {checksOpen ? (
            <ul>
              {checks.map(check => (
                <li key={check}>{check}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {script || pythonScript ? (
        <div className="analysis-fold analysis-scripts">
          {script ? (
            <Button
              type="button"
              className="flow-btn"
              onClick={() => setScriptOpen(open => (open === 'r' ? null : 'r'))}
            >
              {scriptOpen === 'r' ? 'Hide R script' : 'R script'}
            </Button>
          ) : null}
          {pythonScript ? (
            <Button
              type="button"
              className="flow-btn"
              onClick={() => setScriptOpen(open => (open === 'python' ? null : 'python'))}
            >
              {scriptOpen === 'python' ? 'Hide Python' : 'Python'}
            </Button>
          ) : null}
          {scriptOpen === 'r' && script ? <pre className="analysis-script">{script}</pre> : null}
          {scriptOpen === 'python' && pythonScript ? (
            <pre className="analysis-script">{pythonScript}</pre>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
