'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger, Skeleton } from '@/components/ui/rest';
import { flowJson } from '@/lib/flow-api';
import { chartFilterPayload } from '@/components/flow/filters-panel-logic';
import { normalizePickerOptions } from '@/lib/share-viewer-picker';
import {
  MAX_REPORT_FILTER_QUESTIONS,
  activeQuestions,
  canAddQuestion,
  isReportFilterActive,
  plainQuestionLabel,
  REPORT_FILTER_PERIODS,
  removeQuestion,
  reportFilterAsFlowFilters,
  reportFilterParam,
  reportFilterBanner,
  reportFilterChoices,
  reportFilterOfTotal,
  samePeriod,
  toggleAnswer,
  togglePeriod,
  type ReportFilter,
  type ReportFilterChoice,
} from '@/lib/report-filter';
import { useReportFilter, useReportFilterStore } from '@/stores/report-filter-store';
import './report-filter.css';

/** Respondents who meet the filter, out of everyone on the file. */
async function fetchFilterBase(
  datasetId: string,
  filter: ReportFilter
): Promise<{ n: number; total: number }> {
  const picks = reportFilterAsFlowFilters(filter);
  const probe = picks[0]?.column;
  if (!probe) return { n: 0, total: 0 };
  const { filters } = chartFilterPayload(picks, {});
  const body = await flowJson<{ n_rows?: number; n_rows_filtered?: number }>(
    `/datasets/${datasetId}/chart-data`,
    {
      method: 'POST',
      body: JSON.stringify({ kind: 'pie', x: probe, y: probe, filters, weight_column: null }),
    }
  );
  const total = Number(body.n_rows || 0);
  return { n: Number(body.n_rows_filtered ?? total), total };
}

/** Who the filter keeps, counted once per change. Null while counting or when it fails. */
export function useReportFilterBase(datasetId: string | null | undefined, filter: ReportFilter) {
  const key = JSON.stringify(reportFilterAsFlowFilters(filter));
  const hasPeriod = filter.some(question => question.period);
  const [base, setBase] = useState<{ key: string; n: number; total: number } | null>(null);
  useEffect(() => {
    // A rolling period is worked out on the server from the newest date, so the people it
    // keeps cannot be counted from the answers alone: leave the count off rather than guess.
    if (!datasetId || !isReportFilterActive(filter) || hasPeriod) return;
    let live = true;
    void fetchFilterBase(datasetId, filter)
      .then(result => {
        if (live) setBase({ key, ...result });
      })
      .catch(() => {
        if (live) setBase(null);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the picks
  }, [datasetId, key, hasPeriod]);
  return !hasPeriod && base && base.key === key ? base : null;
}

/** Paper "TEN-152 · Report filter": pick questions and answers; every table re-runs. */
export function ReportFilterControl({
  datasetId,
  projectId,
}: {
  datasetId: string;
  projectId: string;
}) {
  const filter = useReportFilter(datasetId);
  const setFilter = useReportFilterStore(state => state.set);
  const clearFilter = useReportFilterStore(state => state.clear);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ReportFilter>(filter);
  const [extra, setExtra] = useState<string[]>([]);
  const [choices, setChoices] = useState<ReportFilterChoice[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || choices || error) return;
    let live = true;
    void flowJson<unknown>(
      `/api/projects/${projectId}/shares/viewer-control-options?dataset_id=${encodeURIComponent(datasetId)}`
    )
      .then(body => {
        if (live) setChoices(reportFilterChoices(normalizePickerOptions(body)));
      })
      .catch(err => {
        if (live) setError(err instanceof Error ? err.message : 'Could not load the questions');
      });
    return () => {
      live = false;
    };
  }, [open, choices, error, projectId, datasetId]);

  const shownColumns = useMemo(() => {
    const columns = draft.map(question => question.column);
    return [...columns, ...extra.filter(column => !columns.includes(column))];
  }, [draft, extra]);
  const unused = (choices || []).filter(choice => !shownColumns.includes(choice.column));
  const active = activeQuestions(filter);
  const label =
    active.length === 0
      ? 'Filter'
      : active.length === 1
        ? `Filter · ${plainQuestionLabel(active[0].label)}`
        : `Filter · ${active.length} questions`;
  const dirty = reportFilterParam(draft) !== reportFilterParam(filter);

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) {
          setDraft(filter);
          setExtra([]);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button className="flow-btn" type="button" data-active={active.length > 0}>
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="report-filter" align="end">
        <div className="report-filter-head">
          <strong>Filter respondents</strong>
          <p>
            Pick up to {MAX_REPORT_FILTER_QUESTIONS} questions and the answers or dates to keep.
            Every table and chart in this report re-runs on those people.
          </p>
        </div>
        {!choices && !error ? (
          <div className="report-filter-body" aria-busy="true">
            <p className="report-filter-status" role="status">
              Loading the questions in your file…
            </p>
            <Skeleton className="report-filter-skel" />
            <Skeleton className="report-filter-skel" />
          </div>
        ) : error ? (
          <p className="report-filter-error" role="alert">
            {error}
          </p>
        ) : (
          <div className="report-filter-body">
            {!choices?.length ? (
              <p className="report-filter-status">
                No question in this file has a short list of answers to filter by.
              </p>
            ) : null}
            {shownColumns.map(column => {
              const choice = choices?.find(item => item.column === column);
              if (!choice) return null;
              const kept = draft.find(question => question.column === column);
              return (
                <div className="report-filter-question" key={column}>
                  <div className="report-filter-question-head">
                    <span>{choice.label}</span>
                    <Button
                      type="button"
                      className="report-filter-link"
                      onClick={() => {
                        setDraft(current => removeQuestion(current, column));
                        setExtra(current => current.filter(item => item !== column));
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                  <div className="report-filter-answers" role="group" aria-label={choice.label}>
                    {choice.kind === 'date'
                      ? REPORT_FILTER_PERIODS.map(({ period, label }) => {
                          const on = samePeriod(kept?.period, period);
                          return (
                            <Button
                              key={label}
                              type="button"
                              className="report-filter-answer"
                              aria-pressed={on}
                              data-on={on}
                              onClick={() =>
                                setDraft(current => togglePeriod(current, choice, period))
                              }
                            >
                              {label}
                            </Button>
                          );
                        })
                      : null}
                    {choice.answers.map(answer => {
                      const on = Boolean(kept?.answers.some(item => item.value === answer.value));
                      return (
                        <Button
                          key={answer.value}
                          type="button"
                          className="report-filter-answer"
                          aria-pressed={on}
                          data-on={on}
                          onClick={() =>
                            setDraft(current =>
                              toggleAnswer(current, choice, answer, {
                                order: choice.answers.map(item => item.value),
                              })
                            )
                          }
                        >
                          {answer.label}
                        </Button>
                      );
                    })}
                  </div>
                  {choice.kind === 'date' ? (
                    <p className="report-filter-hint">
                      Rolls forward: when a new file replaces this one, the same filter moves to its
                      latest months.
                    </p>
                  ) : null}
                </div>
              );
            })}
            {choices?.length &&
            canAddQuestion(draft) &&
            shownColumns.length < MAX_REPORT_FILTER_QUESTIONS ? (
              <ChoiceSelect
                className="report-filter-add"
                aria-label="Add a question"
                value=""
                placeholder="+ Add a question"
                onValueChange={column => {
                  if (column) setExtra(current => [...current, column]);
                }}
                options={unused.map(choice => ({ value: choice.column, label: choice.label }))}
              />
            ) : null}
          </div>
        )}
        <div className="report-filter-actions">
          <Button
            className="flow-btn"
            type="button"
            disabled={!isReportFilterActive(filter) && !isReportFilterActive(draft)}
            onClick={() => {
              clearFilter(datasetId);
              setDraft([]);
              setExtra([]);
              setOpen(false);
            }}
          >
            Clear
          </Button>
          <Button
            className="flow-btn primary"
            type="button"
            disabled={!dirty}
            onClick={() => {
              setFilter(datasetId, draft);
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** "Filtered: London · n = 249" with a way back to everyone. Nothing when no filter is on. */
export function ReportFilterBanner({ datasetId }: { datasetId: string | null | undefined }) {
  const filter = useReportFilter(datasetId);
  const clearFilter = useReportFilterStore(state => state.clear);
  const base = useReportFilterBase(datasetId, filter);
  if (!datasetId || !isReportFilterActive(filter)) return null;
  const ofTotal = reportFilterOfTotal(base?.total);
  return (
    <div className="report-filter-banner" role="status">
      <span className="report-filter-banner-text">
        <strong>Filtered:</strong> {reportFilterBanner(filter, base?.n).replace(/^Filtered: /, '')}
        {ofTotal ? <span className="report-filter-banner-sub"> {ofTotal}</span> : null}
      </span>
      <Button type="button" className="report-filter-link" onClick={() => clearFilter(datasetId)}>
        Clear filter
      </Button>
    </div>
  );
}
