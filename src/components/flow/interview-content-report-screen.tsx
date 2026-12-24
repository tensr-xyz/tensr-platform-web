'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { flowJson } from '@/lib/flow-api';
import { downloadStartedJob } from '@/lib/dataset-job';
import { CheckedQuotes } from '@/components/flow/checked-quotes';
import { guideMarkdownFromSections } from '@/components/flow/interview-summary-panel';
import './interview-content-report-screen.css';
import { Loader } from '@/components/molecules/loading';

export type ReportQuestion = {
  id: string;
  number?: number;
  title?: string;
  probes?: string[];
  probe_count?: number;
  interview_count?: number;
  skipped_count?: number;
};

export type ReportPerson = {
  id: string;
  label: string;
  segment?: string | null;
  segment_color?: string;
};

export type ReportSubTheme = { label: string; people_count: number };

export type ReportTheme = {
  label: string;
  people_count: number;
  people?: ReportPerson[];
  sub_themes?: ReportSubTheme[];
  summary?: string;
};

export type ReportQuote = {
  text?: string;
  summary?: string;
  person_label?: string;
  segment?: string | null;
  theme?: string;
  sub_theme?: string | null;
  checked?: boolean;
  held_back?: boolean;
  kind?: string;
  marker?: string;
  timestamp?: string | null;
  passage_id?: string | null;
  interview_id?: string | null;
  locator?: string | null;
  section_id?: string | null;
  section_number?: number | null;
  provenance?: {
    pseudonym?: string | null;
    segment?: string | null;
    locator?: string | null;
    open_target?: { href?: string; interview_id?: string; passage_id?: string | null };
  };
  open_target?: { href?: string; interview_id?: string; passage_id?: string | null } | null;
};

export type ReportPage = {
  question_id?: string | null;
  number?: number | null;
  title?: string | null;
  probes?: string[];
  probe_count?: number;
  interview_count?: number;
  skipped_count?: number;
  scope_label?: string;
  themes?: ReportTheme[];
  quotes?: ReportQuote[];
  objectives?: { id: string; label: string }[];
  segment_legend?: { label: string; color: string }[];
  tab?: string;
  show_objectives?: boolean;
};

export type ReportView = {
  id?: string;
  title?: string;
  questions?: ReportQuestion[];
  question_count?: number;
  interview_count?: number;
  segment_filter?: string;
  show_objectives?: boolean;
  page?: ReportPage;
};

export type ReportListItem = {
  id: string;
  title?: string;
  question_count?: number;
  interview_count?: number;
};

/** Visible who-chips: show up to 5 names then +N (J9). */
export function visiblePeople(
  people: ReportPerson[] | undefined,
  limit = 5
): {
  shown: ReportPerson[];
  overflow: number;
} {
  const rows = people || [];
  if (rows.length <= limit) return { shown: rows, overflow: 0 };
  return { shown: rows.slice(0, limit), overflow: rows.length - limit };
}

export function subThemeLine(subThemes: ReportSubTheme[] | undefined): string {
  if (!subThemes?.length) return '';
  return subThemes.map(sub => `${sub.label} · ${sub.people_count}`).join(' · ');
}

type Props = {
  projectId: string;
  guideText?: string;
  canEdit?: boolean;
  objectives?: { id: string; label: string; question_ids?: string[] }[];
  participants?: {
    id: string;
    label: string;
    segments?: Record<string, string>;
  }[];
};

export function InterviewContentReportScreen({
  projectId,
  guideText = '',
  canEdit = true,
  objectives = [],
  participants = [],
}: Props) {
  const [list, setList] = useState<ReportListItem[] | null>(null);
  const [view, setView] = useState<ReportView | null>(null);
  const [tab, setTab] = useState<'overview' | 'quotes'>('overview');
  const [segment, setSegment] = useState('All');
  const [showObjectives, setShowObjectives] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [guideDraft, setGuideDraft] = useState(guideText);

  const reportId = view?.id;

  useEffect(() => {
    setGuideDraft(guideText);
  }, [guideText]);

  useEffect(() => {
    if (guideText.trim()) return;
    let cancelled = false;
    void flowJson<{
      guide?: {
        sections?: {
          index?: number;
          title?: string;
          blurb?: string;
          questions?: string[];
          objectives?: string[];
        }[];
      } | null;
    }>(`/api/projects/${projectId}/discussion-guide`)
      .then(page => {
        if (cancelled) return;
        const markdown = guideMarkdownFromSections(page?.guide?.sections);
        if (markdown.trim()) setGuideDraft(markdown);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, guideText]);

  const loadList = async () => {
    const page = await flowJson<{ reports?: ReportListItem[] }>(
      `/api/projects/${projectId}/interview-content-report`
    );
    setList(page.reports || []);
    return page.reports || [];
  };

  const loadView = async (
    id: string,
    opts?: { questionId?: string; segment?: string; tab?: string; showObjectives?: boolean }
  ) => {
    const params = new URLSearchParams();
    if (opts?.questionId) params.set('question_id', opts.questionId);
    if (opts?.segment && opts.segment !== 'All') params.set('segment', opts.segment);
    params.set('tab', opts?.tab || tab);
    params.set('show_objectives', String(opts?.showObjectives ?? showObjectives));
    const qs = params.toString();
    const page = await flowJson<{ view?: ReportView }>(
      `/api/projects/${projectId}/interview-content-report/${id}${qs ? `?${qs}` : ''}`
    );
    setView(page.view || null);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const reports = await loadList();
        if (cancelled) return;
        if (reports.length) {
          await loadView(reports[0]!.id);
        } else {
          setView(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load content report');
          setList([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount bootstrap
  }, [projectId]);

  const segmentOptions = useMemo(() => {
    const labels = (view?.page?.segment_legend || []).map(row => row.label);
    return ['All', ...labels];
  }, [view?.page?.segment_legend]);

  const createReport = async () => {
    setBusy(true);
    setError('');
    try {
      const created = await flowJson<{ view?: ReportView }>(
        `/api/projects/${projectId}/interview-content-report`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Content analysis',
            guide_text: guideDraft,
            participants,
            objectives,
            evidence: [],
          }),
        }
      );
      setView(created.view || null);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create content report');
    } finally {
      setBusy(false);
    }
  };

  const selectQuestion = async (questionId: string) => {
    if (!reportId) return;
    setBusy(true);
    try {
      await loadView(reportId, {
        questionId,
        segment,
        tab,
        showObjectives,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open question');
    } finally {
      setBusy(false);
    }
  };

  const changeTab = async (next: 'overview' | 'quotes') => {
    setTab(next);
    if (!reportId || !view?.page?.question_id) return;
    await loadView(reportId, {
      questionId: view.page.question_id,
      segment,
      tab: next,
      showObjectives,
    });
  };

  const changeSegment = async (next: string) => {
    setSegment(next);
    if (!reportId || !view?.page?.question_id) return;
    await loadView(reportId, {
      questionId: view.page.question_id,
      segment: next,
      tab,
      showObjectives,
    });
  };

  const toggleObjectives = async () => {
    const next = !showObjectives;
    setShowObjectives(next);
    if (!reportId || !view?.page?.question_id) return;
    await loadView(reportId, {
      questionId: view.page.question_id,
      segment,
      tab,
      showObjectives: next,
    });
  };

  const copyQuestion = async () => {
    if (!reportId || !view?.page?.question_id) return;
    const page = await flowJson<{ text?: string }>(
      `/api/projects/${projectId}/interview-content-report/${reportId}/copy?question_id=${encodeURIComponent(view.page.question_id)}`
    );
    if (page.text && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(page.text);
    }
  };

  const exportExcel = async () => {
    if (!reportId) return;
    await downloadStartedJob(
      `/api/projects/${projectId}/interview-content-report/${reportId}/export.xlsx`,
      'content-analysis.xlsx',
      { method: 'POST', body: JSON.stringify({}) }
    );
  };

  if (list === null) {
    return (
      <section className="interview-content-report" data-testid="interview-content-report">
        <Loader centered size="sm" message="Loading report" />
      </section>
    );
  }

  if (!view) {
    return (
      <section className="interview-content-report" data-testid="interview-content-report">
        <div className="interview-content-report-empty">
          <p>
            No content report yet. Build one from the discussion guide — one page per guide
            question, with themes, participants and quotes.
          </p>
          {canEdit ? (
            <>
              <Textarea
                className="interview-content-report-guide"
                aria-label="Discussion guide"
                data-testid="interview-content-report-guide"
                value={guideDraft}
                onChange={event => setGuideDraft(event.target.value)}
                rows={8}
                placeholder={
                  '## 1 Warm-up\nHow do you start?\n\n## 2 Drivers\nWhat makes you pick?'
                }
              />
              <Button
                type="button"
                className="interview-content-report-chip"
                data-testid="interview-content-report-create"
                disabled={busy || !guideDraft.trim()}
                onClick={() => void createReport()}
              >
                Build content report
              </Button>
            </>
          ) : (
            <p className="interview-content-report-muted">
              Viewers can read a content report. Building one needs an editor.
            </p>
          )}
          {error ? <p className="interview-content-report-muted">{error}</p> : null}
        </div>
      </section>
    );
  }

  const page = view.page;
  const questions = view.questions || [];

  return (
    <section className="interview-content-report" data-testid="interview-content-report">
      <div className="interview-content-report-shell">
        <aside className="interview-content-report-nav" data-testid="interview-content-report-nav">
          <p className="interview-content-report-nav-title">Content report · by guide question</p>
          {questions.map(question => (
            <Button
              key={question.id}
              type="button"
              className="interview-content-report-nav-item"
              data-active={page?.question_id === question.id}
              data-testid={`interview-content-report-q-${question.number}`}
              onClick={() => void selectQuestion(question.id)}
            >
              <span>
                {question.number}. {question.title}
              </span>
              {(question.probe_count || 0) > 0 ? (
                <span className="interview-content-report-nav-meta">
                  {question.probe_count} {question.probe_count === 1 ? 'probe' : 'probes'} grouped
                </span>
              ) : null}
            </Button>
          ))}
        </aside>

        <div className="interview-content-report-main">
          <div className="interview-content-report-toolbar">
            <div className="interview-content-report-tabs" role="tablist" aria-label="Report tab">
              <Button
                type="button"
                className="interview-content-report-tab"
                data-active={tab === 'overview'}
                data-testid="interview-content-report-tab-overview"
                onClick={() => void changeTab('overview')}
              >
                Overview
              </Button>
              <Button
                type="button"
                className="interview-content-report-tab"
                data-active={tab === 'quotes'}
                data-testid="interview-content-report-tab-quotes"
                onClick={() => void changeTab('quotes')}
              >
                Quotes
              </Button>
            </div>
            <div className="interview-content-report-tools">
              <label
                className="interview-content-report-chip"
                data-testid="interview-content-report-segment"
              >
                Segment:{' '}
                <ChoiceSelect
                  aria-label="Segment filter"
                  className="interview-content-report-segment-select"
                  value={segment}
                  onValueChange={value => void changeSegment(value)}
                  options={segmentOptions.map(option => ({ value: option, label: option }))}
                  noun="segment"
                />
              </label>
              <Button
                type="button"
                className="interview-content-report-chip"
                data-active={showObjectives}
                data-testid="interview-content-report-objectives-toggle"
                onClick={() => void toggleObjectives()}
              >
                Objectives: {showObjectives ? 'shown' : 'hidden'}
              </Button>
              <Button
                type="button"
                className="interview-content-report-chip"
                data-testid="interview-content-report-copy"
                onClick={() => void copyQuestion()}
              >
                Copy
              </Button>
              <Button
                type="button"
                className="interview-content-report-chip"
                data-testid="interview-content-report-excel"
                onClick={() => void exportExcel()}
              >
                Excel
              </Button>
            </div>
          </div>

          <p className="interview-content-report-scope">{page?.scope_label}</p>
          <h1 className="interview-content-report-title">
            {page?.number}. {page?.title}
          </h1>
          <p className="interview-content-report-probes">
            {(page?.probes || []).join(' · ') || 'No probes under this question'}
          </p>

          {showObjectives && (page?.objectives || []).length ? (
            <div
              className="interview-content-report-objectives"
              data-testid="interview-content-report-objectives"
            >
              {(page?.objectives || []).map((obj, index) => (
                <span key={obj.id} className="interview-content-report-objective">
                  Objective {index + 1} · {obj.label}
                </span>
              ))}
            </div>
          ) : null}

          {tab === 'overview' ? (
            <>
              <div
                className="interview-content-report-table"
                data-testid="interview-content-report-table"
              >
                <div className="interview-content-report-row" data-kind="header">
                  <div className="interview-content-report-col-theme interview-content-report-muted">
                    Theme
                  </div>
                  <div className="interview-content-report-col-summary interview-content-report-muted">
                    Summary
                  </div>
                  <div className="interview-content-report-col-who interview-content-report-muted">
                    Who
                  </div>
                </div>
                {(page?.themes || []).map(theme => {
                  const who = visiblePeople(theme.people);
                  return (
                    <div
                      key={theme.label}
                      className="interview-content-report-row"
                      data-testid="interview-content-report-theme-row"
                    >
                      <div className="interview-content-report-col-theme">
                        <div className="interview-content-report-theme-label">
                          {theme.label} · {theme.people_count}
                        </div>
                        <div className="interview-content-report-muted">
                          {subThemeLine(theme.sub_themes)}
                        </div>
                      </div>
                      <div className="interview-content-report-col-summary">{theme.summary}</div>
                      <div className="interview-content-report-col-who">
                        {who.shown.map(person => (
                          <span
                            key={person.id}
                            className="interview-content-report-person"
                            style={{ backgroundColor: person.segment_color || '#E3EEF9' }}
                          >
                            {person.label}
                          </span>
                        ))}
                        {who.overflow > 0 ? (
                          <span className="interview-content-report-muted">+{who.overflow}</span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {!page?.themes?.length ? (
                  <div className="interview-content-report-row">
                    <div className="interview-content-report-muted">
                      No themes for this question yet.
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="interview-content-report-legend">
                {(page?.segment_legend || []).map(row => (
                  <div key={row.label} className="interview-content-report-legend-item">
                    <span
                      className="interview-content-report-swatch"
                      style={{ backgroundColor: row.color }}
                    />
                    {row.label}
                  </div>
                ))}
                <span className="interview-content-report-muted">
                  Click a theme for its evidence · counts are people, not mentions
                </span>
              </div>

              {(page?.quotes || []).length ? (
                <div className="interview-content-report-quotes">
                  <div className="interview-content-report-muted">
                    Strongest quotes for this question · checked word for word
                  </div>
                  <CheckedQuotes
                    projectId={projectId}
                    quotes={(page?.quotes || []).slice(0, 2)}
                    testId="interview-content-report-checked-quotes-preview"
                  />
                </div>
              ) : null}
            </>
          ) : (
            <div
              className="interview-content-report-quotes"
              data-testid="interview-content-report-quotes-tab"
            >
              <div className="interview-content-report-muted">
                Quotes for this question · checked word for word
              </div>
              <CheckedQuotes
                projectId={projectId}
                quotes={page?.quotes || []}
                emptyLabel="No quotes on this question yet."
                testId="interview-content-report-checked-quotes"
              />
            </div>
          )}
          {error ? <p className="interview-content-report-muted">{error}</p> : null}
        </div>
      </div>
    </section>
  );
}
