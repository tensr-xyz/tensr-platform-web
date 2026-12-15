'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/flow/side-panel';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ChoiceSelect } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { Switch } from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import { fetchMe } from '@/hooks/api/use-project-data';
import { analysisDisplayName } from '@/lib/analysis-definitions';
import { clearPin, savePin, useProjectPins } from '@/components/flow/report-pins';
import { analysisSlideHref } from '@/components/flow/chat-output';
import { ExportDialog, copyText, figureSvg } from '@/components/flow/export-dialog';
import { useOutputStyle } from '@/hooks/use-output-style';
import {
  OUTPUT_STYLES,
  OUTPUT_STYLE_ORDER,
  parseWriteUp,
  resolveOutputStyleId,
  restyleProseP,
  type OutputStyleId,
} from '@/lib/output-styles';
import {
  dedupeLeveneTables,
  reportedIndependentTtestLead,
  unwrapTtestRecord,
} from '@/lib/independent-ttest';
import {
  decimalPlaceOptions,
  loadResultDecimals,
  saveResultDecimals,
} from '@/lib/output-preferences';
import {
  documentStyled,
  enrichPinFromRunDocument,
  runDocument,
  type ReportPin,
  type RunTable,
} from '@/components/flow/run-document';
import { resultViewFromToolResults } from '@/components/flow/result-tables';
import { AnalysisReportView } from '@/components/organisms/analysis-report-view';
import type { AnalysisReport } from '@/lib/analysis-report-types';
import {
  filterMentionPeople,
  insertMentionAt,
  markMentionsSeen,
  mentionQueryAt,
  mentionsForReport,
  notifyMentionReceived,
  personInitials,
  roleLabel,
  unseenMentionIds,
  type MentionNotice,
  type MentionPerson,
} from '@/lib/comment-mentions';
import { recipeStampFromRun } from '@/lib/live-recipe-pin';
import { ProvenanceInspectorPanel } from '@/components/flow/provenance-inspector-panel';
import type { ProvenanceInspector } from '@/lib/number-trace';
import './live-recipe-pin.css';

function storedReport(run: Record<string, unknown>): AnalysisReport | null {
  const report = run.report;
  if (!report || typeof report !== 'object') return null;
  const record = report as AnalysisReport;
  if (!record.meta || typeof record.meta.title !== 'string' || !Array.isArray(record.tables)) {
    return null;
  }
  return record;
}

/** Several stub labels joined with commas become "stem and N more". */
function shortOutputTitle(title: string): string {
  const text = title.trim();
  if (!text.includes(',') || !text.includes('×')) return text;
  const [left, right] = text.split('×', 2);
  const parts = left
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
  if (parts.length <= 1) return text;
  const stems = parts.map(part => (part.includes(':') ? part.split(':', 1)[0].trim() : part));
  const shared =
    stems.every(stem => stem.toLowerCase() === stems[0].toLowerCase()) && stems[0]
      ? stems[0]
      : parts[0];
  return `${shared} and ${parts.length - 1} more × ${right.trim()}`;
}

function runSummaryLine(run: Record<string, unknown>): string {
  const report =
    run.report && typeof run.report === 'object' ? (run.report as Record<string, unknown>) : {};
  if (
    typeof report.answer === 'string' &&
    report.answer_from_result === true &&
    report.answer.trim()
  ) {
    return report.answer.trim();
  }
  if (typeof report.summary === 'string' && report.summary.trim()) return report.summary.trim();
  const layers = [run, run.result, (run.result as { result?: unknown } | undefined)?.result];
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue;
    const summary = (layer as { summary?: unknown }).summary;
    if (!summary || typeof summary !== 'object') continue;
    const line = (summary as { line?: unknown }).line;
    if (typeof line === 'string' && line.trim()) return line.trim();
  }
  return '';
}

type Comment = {
  id: string;
  author_name?: string;
  text?: string;
  created_at?: string;
  parent_id?: string | null;
  resolved?: boolean;
  anchor?: { id?: string; kind?: string } | null;
};

export function OutputPage({
  projectId,
  datasetId,
  runId,
  run,
  findings,
  onBack,
}: {
  projectId: string;
  datasetId: string;
  runId: string;
  run: Record<string, unknown>;
  findings: { id: string; label: string }[];
  onBack: () => void;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [draftCaret, setDraftCaret] = useState(0);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [commentError, setCommentError] = useState('');
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [projectStyle] = useOutputStyle(projectId);
  const [resultStyle, setResultStyle] = useState<OutputStyleId | null>(null);
  const style = resultStyle ?? projectStyle;
  const [resultDecimals, setResultDecimals] = useState<number | null>(() => {
    const saved = loadResultDecimals(runId);
    return saved === undefined ? null : saved;
  });
  const document = useMemo(() => {
    const base = runDocument(run);
    const view = resultViewFromToolResults([
      {
        procedure: run.op,
        result: run.result,
        report: run.report,
        summary: (run.result as { summary?: unknown } | undefined)?.summary,
      },
    ]);
    const tables = dedupeLeveneTables(
      (base.tables.length ? base.tables : view.tables) as RunTable[]
    );
    const raw = unwrapTtestRecord(
      run.result && typeof run.result === 'object' ? (run.result as Record<string, unknown>) : null
    );
    const report =
      run.report && typeof run.report === 'object'
        ? (run.report as { write_up?: unknown; metrics?: Array<{ label: string; value: string }> })
        : {};
    const rebuilt = raw
      ? reportedIndependentTtestLead({
          style,
          decimals: resultDecimals,
          writeUp: parseWriteUp(report.write_up) || view.writeUp,
          metrics: report.metrics || base.metrics || view.metrics,
          record: raw,
        })
      : '';
    const summary = rebuilt || base.summary || runSummaryLine(run) || view.baseDetail || '';
    return {
      ...base,
      title: shortOutputTitle(base.title),
      tables,
      summary,
      metrics: view.metrics || base.metrics,
      writeUp: view.writeUp || base.writeUp,
    };
  }, [run, style, resultDecimals]);
  const fullReport = useMemo(() => storedReport(run), [run]);
  const [rerunNote, setRerunNote] = useState('');
  const [panel, setPanel] = useState<'info' | 'comments' | 'provenance'>('info');
  const [cellAnchor, setCellAnchor] = useState('');
  const [cellInspector, setCellInspector] = useState<ProvenanceInspector | null>(null);
  const [people, setPeople] = useState<MentionPerson[]>([]);
  const [myMentions, setMyMentions] = useState<MentionNotice[]>([]);
  const draftRef = useRef<HTMLTextAreaElement | null>(null);
  const pins = useProjectPins(projectId, datasetId ? [datasetId] : []);
  const pinned = pins.some(pin => pin.runId === runId);
  const plot = figureSvg(
    document.tables.find(table => table.title === 'Group means') || document.tables[0]
  );
  const mentionActive = mentionQueryAt(draft, draftCaret);
  const mentionChoices = mentionActive ? filterMentionPeople(people, mentionActive.query) : [];
  const reportMentions = useMemo(() => mentionsForReport(myMentions, runId), [myMentions, runId]);

  const loadComments = () => {
    void flowJson<{ comments?: Comment[] }>(
      `/reports/${runId}/comments?dataset_id=${encodeURIComponent(datasetId)}`
    )
      .then(page => setComments(page.comments || []))
      .catch(err =>
        setCommentError(err instanceof Error ? err.message : 'Could not load comments')
      );
  };

  const loadMentions = () => {
    void flowJson<{ mentions?: MentionNotice[] }>('/reports/mentions')
      .then(page => {
        const notes = page.mentions || [];
        setMyMentions(notes);
        const mine = mentionsForReport(notes, runId);
        const fresh = unseenMentionIds(mine);
        if (!fresh.length) return;
        const first = mine.find(
          note =>
            `${note.report_id || ''}#${note.comment_id || ''}#${note.created_at || ''}` === fresh[0]
        );
        if (first) {
          notifyMentionReceived({
            authorName: first.author_name || 'Someone',
            text: first.text,
          });
        }
        markMentionsSeen(mine);
      })
      .catch(() => setMyMentions([]));
  };

  useEffect(() => {
    loadComments();
    loadMentions();
  }, [datasetId, runId]);

  useEffect(() => {
    let live = true;
    void fetchMe()
      .then(async me => {
        const orgId = me.active_organization?.id || '';
        const [members, workspace] = await Promise.all([
          flowJson<{ members?: { user_id?: string; role?: string }[] }>(
            `/api/projects/${projectId}/members`
          ),
          orgId
            ? flowJson<{
                members?: { user_id?: string; email?: string; display_name?: string }[];
              }>(`/api/organizations/${orgId}/members`).catch(() => ({ members: [] }))
            : Promise.resolve({ members: [] }),
        ]);
        if (!live) return;
        const byId = new Map(
          (workspace.members || []).map(person => [person.user_id || '', person])
        );
        setPeople(
          (members.members || [])
            .filter(member => member.user_id)
            .map(member => {
              const profile = byId.get(member.user_id || '');
              const display = String(profile?.display_name || '').trim();
              const email = String(profile?.email || '').trim();
              const fromEmail = email ? email.split('@', 1)[0].replace(/[._]/g, ' ').trim() : '';
              const name = display || fromEmail;
              return {
                user_id: String(member.user_id),
                name,
                role: member.role,
              };
            })
            .filter(person => person.name.length >= 2)
        );
      })
      .catch(() => {
        if (live) setPeople([]);
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  const pickMention = (person: MentionPerson) => {
    const next = insertMentionAt(draft, draftCaret, person.name);
    if (!next) return;
    setDraft(next.text);
    setDraftCaret(next.caret);
    requestAnimationFrame(() => {
      const node = draftRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.caret, next.caret);
    });
  };

  const post = () => {
    const text = draft.trim();
    if (!text) return;
    setCommentError('');
    void flowJson(`/reports/${runId}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        text,
        dataset_id: datasetId,
        parent_id: replyTo || undefined,
        anchor: cellAnchor
          ? { kind: 'cell', id: cellAnchor }
          : { kind: 'section', id: document.title },
      }),
    })
      .then(() => {
        setDraft('');
        setDraftCaret(0);
        setReplyTo(null);
        setCellAnchor('');
        loadComments();
        loadMentions();
      })
      .catch(err =>
        setCommentError(err instanceof Error ? err.message : 'Could not post the comment')
      );
  };

  const resolve = (comment: Comment) => {
    void flowJson(`/reports/${runId}/comments/${comment.id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolved: !comment.resolved, dataset_id: datasetId }),
    })
      .then(() => loadComments())
      .catch(err =>
        setCommentError(err instanceof Error ? err.message : 'Could not update the comment')
      );
  };

  const rerun = () => {
    setRerunNote('');
    void flowJson(`/datasets/${datasetId}/analysis-runs/${runId}/rerun`, { method: 'POST' })
      .then(() => setRerunNote('Rerun saved as a new analysis. It is in Outputs.'))
      .catch(err => setRerunNote(err instanceof Error ? err.message : 'Could not rerun'));
  };

  const open = comments.filter(comment => !comment.resolved);
  const roots = comments.filter(comment => !comment.parent_id);

  const pin = pins.find(item => item.runId === runId);
  const kind =
    (
      {
        anova_oneway: 'ANOVA · Compare means',
        banner_table: 'Crosstab',
        descriptives: 'Descriptives',
        chi_square: 'Chi-square',
      } as Record<string, string>
    )[document.op] || analysisDisplayName(document.op);
  const styledSummary = document.summary ? restyleProseP(document.summary, style) : '';
  const [answer, ...rest] = styledSummary.split(/(?<=[.!?])\s+/);
  const when = document.createdAt
    ? new Date(document.createdAt).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="output-page">
      <div className="output-toolbar">
        <div className="output-crumbs">
          <Button className="output-crumb" type="button" onClick={onBack}>
            ‹ Report
          </Button>
          <span>/</span>
          <Button className="output-crumb" type="button" onClick={onBack}>
            Outputs
          </Button>
          <span>/</span>
          <strong>{document.title}</strong>
        </div>
        <div className="output-actions">
          <Button className="flow-btn" type="button" onClick={rerun}>
            ↻ Rerun
          </Button>
          <Button className="flow-btn" type="button" asChild>
            <Link href={`/flow/p/${projectId}/chat`}>Ask agent</Link>
          </Button>
          <Button
            className="flow-btn"
            type="button"
            data-active={panel === 'comments'}
            onClick={() => setPanel(current => (current === 'comments' ? 'info' : 'comments'))}
          >
            Comments
            {open.length ? ` · ${open.length}` : ''}
            {reportMentions.length ? ` · @${reportMentions.length}` : ''}
          </Button>
          <ChoiceSelect
            aria-label="Style for this result"
            className="flow-input output-style-select"
            value={style}
            onValueChange={value => setResultStyle(resolveOutputStyleId(value))}
            options={OUTPUT_STYLE_ORDER.map(id => ({ value: id, label: OUTPUT_STYLES[id].label }))}
          />
          <ChoiceSelect
            aria-label="Decimal places"
            className="flow-input output-style-select"
            value={resultDecimals === null ? '' : String(resultDecimals)}
            onValueChange={value => {
              const next = value === '' ? null : Number(value);
              setResultDecimals(next);
              saveResultDecimals(runId, next);
            }}
            options={decimalPlaceOptions(style)}
          />
          <Button
            className="flow-btn"
            type="button"
            onClick={() =>
              void copyText(
                documentStyled(document, style, {
                  decimals: resultDecimals ?? undefined,
                })
              )
            }
          >
            Copy {OUTPUT_STYLES[style].label}
          </Button>
          <Button className="flow-btn" type="button" onClick={() => setAdding(true)}>
            {pinned ? 'In report' : 'Add to report'}
          </Button>
          <Button
            className="flow-btn primary output-export-btn"
            type="button"
            onClick={() => setExporting(true)}
          >
            Export <span>PDF · CSV · Markdown · DOCX</span>
          </Button>
        </div>
      </div>
      <div className="output-body">
        <article className="output-doc">
          <div className="output-badges">
            <span className="output-badge-kind">{kind}</span>
            <span className="output-badge-saved">Saved</span>
            {pinned ? <span className="output-badge-in">In report</span> : null}
          </div>
          {fullReport ? null : (
            <>
              <h1>{document.title}</h1>
              <p className="output-meta">
                {[when, document.base != null ? `n = ${document.base}` : '']
                  .filter(Boolean)
                  .join('  |  ')}
              </p>
            </>
          )}
          {fullReport ? (
            <AnalysisReportView
              report={fullReport}
              outputStyle={style}
              rawResult={
                run.result && typeof run.result === 'object'
                  ? (run.result as Record<string, unknown>)
                  : null
              }
              provenance={
                run.provenance && typeof run.provenance === 'object'
                  ? (run.provenance as Record<string, unknown>)
                  : null
              }
              datasetId={datasetId}
              analysisRunId={runId}
            />
          ) : null}
          {document.summary && !fullReport ? (
            <div className="output-answer">
              <span>Answer</span>
              <p className="output-answer-lead">{answer}</p>
              {rest.length ? <p className="output-answer-rest">{rest.join(' ')}</p> : null}
            </div>
          ) : fullReport ? null : (
            <p className="flow-muted">This run has no stored summary.</p>
          )}
          {fullReport
            ? null
            : document.tables
                .filter(table => !/syntax/i.test(table.title))
                .map((table, index) => (
                  <section key={table.title} className="output-section">
                    <div className="output-section-head">
                      <h2>{table.title}</h2>
                    </div>
                    <div className={index === 0 && plot ? 'output-split' : undefined}>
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
                                <td key={`${cell}-${cellIndex}`}>
                                  <Button
                                    type="button"
                                    className="output-cell"
                                    onClick={() => {
                                      const rowLabel = row[0] || 'row';
                                      const columnLabel = table.columns[cellIndex] || 'column';
                                      const anchor = `${table.title} / ${rowLabel} / ${columnLabel}`;
                                      setCellAnchor(anchor);
                                      const base =
                                        typeof run.base === 'number'
                                          ? run.base
                                          : typeof document.base === 'number'
                                            ? document.base
                                            : null;
                                      setCellInspector({
                                        value: String(cell),
                                        context: `${rowLabel} · ${columnLabel}`,
                                        question: document.title || table.title,
                                        countsAs: rowLabel,
                                        group: columnLabel,
                                        filter: 'None',
                                        weight: 'None',
                                        people:
                                          base != null ? `${base} respondents on this run` : '—',
                                        test: 'None',
                                        run: analysisDisplayName(
                                          String(run.op || run.analysis_type || 'Analysis')
                                        ),
                                        respondentCount: base,
                                        showRespondentsLabel:
                                          base != null
                                            ? `See the ${base} people`
                                            : 'See the people',
                                        rChecked: Boolean(
                                          run.r_check === 'verified' ||
                                          (run.provenance as { r_verified?: boolean } | undefined)
                                            ?.r_verified
                                        ),
                                      });
                                      setPanel('provenance');
                                    }}
                                  >
                                    {cell}
                                  </Button>
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                      {index === 0 && plot ? (
                        <div className="output-plot" dangerouslySetInnerHTML={{ __html: plot }} />
                      ) : null}
                    </div>
                  </section>
                ))}
          {document.checks.length ? (
            <section className="output-section">
              <h2>Checks</h2>
              <div className="output-checks">
                {document.checks.map(check => (
                  <span key={check}>{check}</span>
                ))}
              </div>
            </section>
          ) : null}
          {rerunNote ? <p className="flow-muted">{rerunNote}</p> : null}
        </article>
        {panel === 'provenance' && cellInspector ? (
          <ProvenanceInspectorPanel
            inspector={cellInspector}
            onClose={() => {
              setCellInspector(null);
              setPanel('info');
            }}
            onComment={() => setPanel('comments')}
          />
        ) : panel === 'info' ? (
          <SidePanel id="output-info" defaultWidth={260} className="output-side">
            <div className="output-card">
              <span className="output-card-label">Used in</span>
              {pin ? (
                <div className="output-used-links">
                  <Link
                    className="output-used-link"
                    href={`/flow/p/${projectId}/report?pane=overview`}
                  >
                    <strong>Report · Key findings</strong>
                    <span>{pin.headline || 'Finding'}</span>
                  </Link>
                  <Link
                    className="output-used-link"
                    href={analysisSlideHref(`/flow/p/${projectId}`, runId)}
                  >
                    <strong>Client deck · slide</strong>
                    <span>{pin.headline || document.title || 'Pinned output'}</span>
                  </Link>
                </div>
              ) : (
                <p className="flow-muted">Not in the report yet.</p>
              )}
            </div>
            <div className="output-card">
              <span className="output-card-label">Versions</span>
              <div className="output-version">
                <i />
                <div>
                  <strong>This run{when ? ` · ${when}` : ''}</strong>
                  <span>{document.base != null ? `n = ${document.base}` : 'Saved run'}</span>
                </div>
                <span className="output-current">Current</span>
              </div>
              <div className="output-auto">
                <div>
                  <strong>Auto-rerun on new waves</strong>
                  <span>
                    Connected sources refresh from{' '}
                    <Link href="/flow/settings/schedules">Settings → Schedules</Link>. File waves use
                    Sources → Update with a new wave.
                  </span>
                </div>
              </div>
            </div>
            {document.script ? (
              <div className="output-card">
                <div className="output-card-head">
                  <span className="output-card-label">Script</span>
                  <Button
                    className="output-link"
                    type="button"
                    onClick={() => void copyText(document.script)}
                  >
                    Copy
                  </Button>
                </div>
                <pre className="output-script">{document.script}</pre>
                <span className="flow-muted output-script-note">
                  Runs the same in RStudio or a Tensr notebook.
                </span>
              </div>
            ) : null}
            {document.base != null ? (
              <div className="output-card output-traced">Traced to {document.base} respondents</div>
            ) : null}
          </SidePanel>
        ) : (
          <SidePanel id="output-comments" defaultWidth={320} className="output-comments">
            <div className="output-comments-head">
              <strong>Comments</strong>
              <span>{open.length} open</span>
              <Button className="output-link" type="button" onClick={() => setPanel('info')}>
                ×
              </Button>
            </div>
            {reportMentions.length ? (
              <div className="output-mentions-banner" role="status">
                {reportMentions[0]?.author_name || 'Someone'} mentioned you
                {reportMentions.length > 1 ? ` · ${reportMentions.length} mentions` : ''}
              </div>
            ) : null}
            <div className="output-comments-list">
              {roots.length === 0 ? (
                <p className="flow-muted output-comments-empty">No comments yet.</p>
              ) : null}
              {roots.map(comment => (
                <div
                  key={comment.id}
                  className="output-comment"
                  data-resolved={comment.resolved || undefined}
                >
                  <div className="output-comment-top">
                    <span className="output-avatar">
                      {personName(comment.author_name).slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p>
                        <strong>{personName(comment.author_name)}</strong>{' '}
                        <span className="flow-muted">{commentWhen(comment.created_at)}</span>
                      </p>
                      {comment.anchor?.id && comment.anchor.kind === 'cell' ? (
                        <p className="flow-muted">{comment.anchor.id}</p>
                      ) : null}
                      <p>{comment.text}</p>
                    </div>
                    <Button
                      className="output-resolve"
                      type="button"
                      onClick={() => resolve(comment)}
                    >
                      {comment.resolved ? 'Reopen' : '✓ Resolve'}
                    </Button>
                  </div>
                  {comments
                    .filter(reply => reply.parent_id === comment.id)
                    .map(reply => (
                      <div key={reply.id} className="output-reply">
                        <span className="output-avatar">
                          {personName(reply.author_name).slice(0, 2).toUpperCase()}
                        </span>
                        <p>
                          <strong>{personName(reply.author_name)}</strong>{' '}
                          <span className="flow-muted">{commentWhen(reply.created_at)}</span>
                          <br />
                          {reply.text}
                        </p>
                      </div>
                    ))}
                  <Button
                    className="output-reply-btn"
                    type="button"
                    onClick={() => {
                      setReplyTo(comment.id);
                      setDraft(current =>
                        current ? current : `@${comment.author_name || 'Someone'} `
                      );
                    }}
                  >
                    Reply
                  </Button>
                </div>
              ))}
            </div>
            <div className="output-compose">
              <Textarea
                ref={draftRef}
                aria-label="Comment"
                value={draft}
                placeholder={replyTo ? 'Reply to this comment' : 'Worth a look before Friday @'}
                onChange={event => {
                  setDraft(event.target.value);
                  setDraftCaret(event.target.selectionStart ?? event.target.value.length);
                }}
                onSelect={event =>
                  setDraftCaret(event.currentTarget.selectionStart ?? draft.length)
                }
                onKeyUp={event => setDraftCaret(event.currentTarget.selectionStart ?? draft.length)}
                onClick={event => setDraftCaret(event.currentTarget.selectionStart ?? draft.length)}
              />
              {mentionChoices.length ? (
                <div className="output-mention-menu" role="listbox" aria-label="Mention someone">
                  {mentionChoices.map(person => (
                    <Button
                      key={person.user_id}
                      type="button"
                      role="option"
                      className="output-mention-option"
                      onClick={() => pickMention(person)}
                    >
                      <span className="output-avatar">{personInitials(person.name)}</span>
                      <span className="share-who">
                        <strong>{person.name}</strong>
                        <span>{roleLabel(person.role)}</span>
                      </span>
                    </Button>
                  ))}
                </div>
              ) : null}
              <div className="output-compose-row">
                <span className="flow-muted">
                  {mentionActive ? (
                    <>
                      <span className="output-mention-hint">@</span>{' '}
                      {replyTo ? 'Replying' : cellAnchor ? `On ${cellAnchor}` : 'On this output'}
                    </>
                  ) : replyTo ? (
                    'Replying'
                  ) : cellAnchor ? (
                    `On ${cellAnchor}`
                  ) : (
                    'On this output'
                  )}
                </span>
                {cellAnchor && !replyTo ? (
                  <Button className="output-link" type="button" onClick={() => setCellAnchor('')}>
                    Clear cell
                  </Button>
                ) : null}
                {replyTo ? (
                  <Button className="output-link" type="button" onClick={() => setReplyTo(null)}>
                    Cancel
                  </Button>
                ) : null}
                <Button className="flow-btn primary" type="button" onClick={post}>
                  {replyTo ? 'Reply' : 'Comment'}
                </Button>
              </div>
              {commentError ? <p className="flow-error">{commentError}</p> : null}
            </div>
          </SidePanel>
        )}
      </div>
      {adding ? (
        <AddToReport
          projectId={projectId}
          datasetId={datasetId}
          runId={runId}
          pinned={pinned}
          headline={document.summary.split(/(?<=[.!?])\s+/)[0] || document.title}
          support={document.summary}
          citation={document.title}
          findings={findings}
          crosstab={/crosstab|banner|frequency/i.test(document.op)}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {exporting ? (
        <ExportDialog
          kind="table"
          title={document.title}
          document={document}
          svg={plot || undefined}
          runIds={[runId]}
          initialStyle={style}
          styleProjectId={projectId}
          onClose={() => setExporting(false)}
        />
      ) : null}
    </div>
  );
}

function AddToReport({
  projectId,
  datasetId,
  runId,
  pinned,
  headline,
  support,
  citation,
  findings,
  crosstab,
  onClose,
}: {
  projectId: string;
  datasetId: string;
  runId: string;
  pinned: boolean;
  headline: string;
  support: string;
  citation: string;
  findings: { id: string; label: string }[];
  crosstab: boolean;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(headline);
  const [body, setBody] = useState(support);
  const [afterId, setAfterId] = useState(findings.at(-1)?.id || 'end');
  const [deck, setDeck] = useState(true);
  const [topline, setTopline] = useState(true);
  const [keepLive, setKeepLive] = useState(true);
  const [liveRecipe, setLiveRecipe] = useState<{
    recipeId: string;
    recipeName: string;
    recipeVersion?: number;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void import('@/lib/analysis-runs')
      .then(({ fetchAnalysisRun }) => fetchAnalysisRun(runId))
      .then(run => {
        if (cancelled) return;
        const stamp = recipeStampFromRun(run);
        if (stamp) {
          setLiveRecipe(stamp);
          setKeepLive(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLiveRecipe(null);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  const save = () => {
    const pin: ReportPin = {
      id: `pin-${runId}`,
      runId,
      datasetId,
      headline: title.trim() || headline,
      support: body.trim(),
      citation,
      afterId,
      deck,
      topline,
      keepLive: liveRecipe ? true : keepLive,
      recipeId: liveRecipe?.recipeId,
      recipeName: liveRecipe?.recipeName,
      recipeVersion: liveRecipe?.recipeVersion,
    };
    setSaving(true);
    setSaveError('');
    void (async () => {
      const { fetchAnalysisRun } = await import('@/lib/analysis-runs');
      let next = pin;
      const run = await fetchAnalysisRun(runId);
      if (run) {
        const stamp = recipeStampFromRun(run) || liveRecipe;
        const document = runDocument({
          op: run.op,
          title: run.report?.meta?.title,
          report: run.report,
          result: run.result,
          created_at: run.created_at,
        });
        // Keep the user's edited wording; only fill bars from the run.
        const enriched = enrichPinFromRunDocument(next, document);
        next = {
          ...enriched,
          headline: pin.headline,
          support: pin.support || enriched.support,
          recipeId: stamp?.recipeId || pin.recipeId,
          recipeName: stamp?.recipeName || pin.recipeName,
          recipeVersion: stamp?.recipeVersion || pin.recipeVersion,
          keepLive: stamp ? true : pin.keepLive,
        };
      }
      await savePin(projectId, datasetId, next);
      onClose();
    })()
      .catch(err =>
        setSaveError(err instanceof Error ? err.message : 'Could not add to the report')
      )
      .finally(() => setSaving(false));
  };

  const remove = () => {
    setSaving(true);
    setSaveError('');
    void clearPin(projectId, datasetId, runId)
      .then(onClose)
      .catch(err => setSaveError(err instanceof Error ? err.message : 'Could not remove it'))
      .finally(() => setSaving(false));
  };

  const rows: {
    key: string;
    title: string;
    detail: string;
    ext: string;
    checked: boolean;
    set?: (v: boolean) => void;
  }[] = [
    {
      key: 'deck',
      title: 'Client deck',
      detail: 'Adds this finding to the report export the deck is built with',
      ext: '.PPTX',
      checked: deck,
      set: setDeck,
    },
    {
      key: 'topline',
      title: 'Topline summary',
      detail: 'Adds the finding as a plain-English paragraph',
      ext: '.DOCX',
      checked: topline,
      set: setTopline,
    },
    {
      key: 'banner',
      title: 'Banner book',
      detail: crosstab
        ? 'Export the saved table from Tables'
        : 'Not available for this output, banner books hold crosstabs only',
      ext: '.XLSX',
      checked: false,
    },
  ];

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="pin-dialog">
        <DialogHeader className="pin-head">
          <p className="pin-eyebrow">{citation}</p>
          <DialogTitle>Add to report</DialogTitle>
          <DialogDescription className="sr-only">
            Choose where this finding goes and edit its wording.
          </DialogDescription>
        </DialogHeader>
        <div className="pin-body">
          <span className="pin-label">Destination</span>
          <div className="pin-pair">
            <label>
              <span>Report section</span>
              <ChoiceSelect
                aria-label="Report section"
                value="key"
                onValueChange={() => undefined}
                options={[{ value: 'key', label: 'Key findings' }]}
              />
            </label>
            <label>
              <span>Position</span>
              <ChoiceSelect
                aria-label="Position in the report"
                value={afterId}
                onValueChange={setAfterId}
                options={[
                  { value: 'start', label: 'Start' },
                  ...findings.map(finding => ({
                    value: finding.id,
                    label: `After ${finding.label}`,
                  })),
                  { value: 'end', label: 'End' },
                ]}
              />
            </label>
          </div>
          <span className="pin-label">Also add to deliverables</span>
          <div className="pin-list">
            {rows.map(row => (
              <label key={row.key} className="pin-row" data-disabled={!row.set || undefined}>
                <Checkbox
                  checked={row.checked}
                  disabled={!row.set}
                  onCheckedChange={value => row.set?.(value === true)}
                />
                <span className="pin-row-copy">
                  <strong>{row.title}</strong>
                  <span>{row.detail}</span>
                </span>
                <span className="pin-ext">{row.ext}</span>
              </label>
            ))}
          </div>
          <div className="pin-finding-head">
            <span className="pin-label">
              Finding · {String(findings.length + 1).padStart(2, '0')}
            </span>
            <span className="pin-drafted">Drafted from the output, edit freely</span>
          </div>
          <div className="pin-finding">
            <Textarea
              className="pin-headline"
              aria-label="Finding"
              rows={2}
              value={title}
              onChange={event => setTitle(event.target.value)}
            />
            <Textarea
              className="pin-support"
              aria-label="Finding detail"
              rows={2}
              value={body}
              onChange={event => setBody(event.target.value)}
            />
            <div className="pin-chips">
              <span className="pin-chip accent">{citation}</span>
            </div>
          </div>
          {liveRecipe ? (
            <div className="live-recipe-pin" data-testid="live-recipe-pin">
              <strong>Live recipe · {liveRecipe.recipeName}</strong>
              <span>
                Re-runs on this file when you swap the wave or refresh live numbers. The figure on
                the Report page updates.
              </span>
            </div>
          ) : null}
          <label className="pin-live">
            <span>
              <strong>
                {liveRecipe ? 'Keep live (required for a recipe pin)' : 'Keep this finding'}
              </strong>
              <span>
                {liveRecipe
                  ? 'Figures update when the data changes. Your edits to the wording are kept.'
                  : 'Stays in key findings when they are regenerated. Your edits to the wording are kept.'}
              </span>
            </span>
            <Switch
              checked={liveRecipe ? true : keepLive}
              disabled={Boolean(liveRecipe)}
              onCheckedChange={setKeepLive}
              aria-label={
                liveRecipe ? 'Keep live (required for a recipe pin)' : 'Keep this finding'
              }
            />
          </label>
        </div>
        <div className="pin-foot">
          <span className="flow-muted">
            {saveError ? (
              <span className="flow-error">{saveError}</span>
            ) : (
              'The output stays in Outputs too'
            )}
          </span>
          {pinned ? (
            <Button className="flow-btn" type="button" disabled={saving} onClick={remove}>
              Remove from report
            </Button>
          ) : null}
          <Button className="flow-btn" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flow-btn primary" type="button" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : pinned ? 'Update' : 'Add to report'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function commentWhen(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const today = new Date().toDateString() === date.toDateString();
  return today
    ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
}

function personName(value?: string): string {
  const text = (value || 'Someone').trim();
  return text.includes('@') ? text.split('@')[0] : text;
}
