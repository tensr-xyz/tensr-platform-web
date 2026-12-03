'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/atoms/skeleton';
import { analysisReportHref, clientDeckReportHref } from '@/components/flow/chat-output';
import { flowJson } from '@/lib/flow-api';
import { getDatasetIdFromTab } from '@/lib/workspace-dataset';
import { useTabsStore } from '@/stores/tabs-store';
import {
  DEFAULT_SURVEY_INCLUDE,
  SURVEY_INCLUDE_ROWS,
  chipLabels,
  plannedStepRows,
  selectedLabels,
  surveyFollowUps,
  surveyInclude,
  surveyPassBody,
  surveyReportLanding,
  surveyStepRows,
  toggleLabel,
  type SurveyPassInclude,
  type SurveyPassProposal,
  type SurveyPassRun,
} from '@/lib/survey-pass';

const CHIP_LIMIT = 5;

type SurveyForm = {
  about: string;
  questions: string[];
  groups: string[];
  include: SurveyPassInclude;
};

/** Loads the three questions once per open and runs the job. Chat and the form share this. */
function useSurveyAnalysis(datasetId: string | undefined, active: boolean) {
  const [proposal, setProposal] = useState<SurveyPassProposal | null>(null);
  const [form, setForm] = useState<SurveyForm>({
    about: '',
    questions: [],
    groups: [],
    include: DEFAULT_SURVEY_INCLUDE,
  });
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<SurveyPassRun | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active || !datasetId) return;
    let live = true;
    setLoading(true);
    setError('');
    setRun(null);
    void flowJson<SurveyPassProposal>(`/datasets/${encodeURIComponent(datasetId)}/survey-pass`)
      .then(next => {
        if (!live) return;
        setProposal(next);
        setForm({
          about: next.answers?.about || '',
          questions: selectedLabels(next, 'questions'),
          groups: selectedLabels(next, 'groups'),
          include: surveyInclude(next),
        });
      })
      .catch(err => {
        if (live) setError(err instanceof Error ? err.message : 'Could not read this file.');
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [active, datasetId]);

  const start = useCallback(async () => {
    if (!datasetId || running) return false;
    setRunning(true);
    setError('');
    try {
      const out = await flowJson<SurveyPassRun>(
        `/datasets/${encodeURIComponent(datasetId)}/survey-pass/run`,
        { method: 'POST', body: JSON.stringify(surveyPassBody(form)) }
      );
      setRun(out);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The analysis did not finish.');
      return false;
    } finally {
      setRunning(false);
    }
  }, [datasetId, form, running]);

  return { proposal, form, setForm, loading, running, run, error, start };
}

function ChipPicker({
  labels,
  chosen,
  onToggle,
  moreNoun,
}: {
  labels: string[];
  chosen: string[];
  onToggle: (label: string) => void;
  moreNoun: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? labels : labels.slice(0, Math.max(CHIP_LIMIT, chosen.length));
  const hidden = labels.length - shown.length;
  return (
    <div className="survey-chips">
      {shown.map(label => (
        <Button
          key={label}
          type="button"
          className="survey-chip"
          data-on={chosen.includes(label)}
          aria-pressed={chosen.includes(label)}
          onClick={() => onToggle(label)}
        >
          {label}
        </Button>
      ))}
      {hidden > 0 ? (
        <Button type="button" className="survey-chip survey-chip-more" onClick={() => setAll(true)}>
          + {hidden} more {moreNoun}
        </Button>
      ) : null}
    </div>
  );
}

function AboutField({
  value,
  onChange,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
}) {
  return (
    <Textarea
      id={id}
      className="survey-about"
      rows={2}
      value={value}
      placeholder="A sentence on what the study is about. Skip it and I'll infer it from the labels."
      onChange={event => onChange(event.target.value)}
    />
  );
}

function StepList({ run, projectHref }: { run: SurveyPassRun; projectHref?: string }) {
  const rows = surveyStepRows(run);
  const bannerRun = (run.results || []).find(
    item => item.procedure === 'banner_table' && item.run_id
  );
  const landing = surveyReportLanding(run);
  return (
    <div className="survey-steps">
      <ul aria-label="Steps">
        {rows.map(row => (
          <li key={row.key} data-state={row.state}>
            <span className="survey-step-mark" aria-hidden="true">
              {row.state === 'done' ? '✓' : row.state === 'failed' ? '!' : '·'}
            </span>
            <span className="survey-step-label">{row.label}</span>
            <span className="survey-step-detail">
              {row.state === 'next' ? 'Ready to start' : row.detail}
            </span>
          </li>
        ))}
      </ul>
      {projectHref && landing ? (
        <Link className="flow-btn primary" href={clientDeckReportHref(projectHref)}>
          Open the Report
        </Link>
      ) : null}
      {projectHref && bannerRun?.run_id ? (
        <Link className="flow-btn" href={analysisReportHref(projectHref, bannerRun.run_id)}>
          Open in Report
        </Link>
      ) : null}
    </div>
  );
}

/** Paper 11b: the agent asks the three setup questions in chat, then runs. */
export function SurveyAnalysisChat({
  datasetId,
  fileName,
  nQuestions,
  projectHref,
  onAsk,
}: {
  datasetId?: string;
  fileName?: string;
  nQuestions?: number;
  projectHref?: string;
  onAsk: (prompt: string) => void;
}) {
  const state = useSurveyAnalysis(datasetId, true);
  const { proposal, form, setForm, loading, running, run, error } = state;
  const questionChips = chipLabels(proposal, 'questions', form.questions);
  const groupChips = chipLabels(proposal, 'groups', form.groups);
  const openEnds = proposal?.options?.open_ends?.length || 0;
  const lead = [
    `I've read ${fileName || 'the file'}`,
    proposal?.n_rows ? `${proposal.n_rows.toLocaleString('en-GB')} respondents` : '',
    nQuestions ? `${nQuestions.toLocaleString('en-GB')} questions` : '',
    openEnds ? `${openEnds} open-ended` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const followUps = run ? surveyFollowUps(run, { groups: form.groups }) : [];

  return (
    <section className="flow-thread chat-stage survey-chat" aria-label="Analyse this survey">
      <div className="survey-user">Analyse this survey</div>
      <div className="survey-agent">
        <div className="survey-agent-name">
          <i /> Tensr agent
        </div>
        {loading ? (
          <div className="survey-loading" aria-busy="true">
            <Skeleton className="h-5 w-full max-w-lg" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : !proposal ? (
          <p className="survey-error">{error || 'Add a file on Sources, then analyse it.'}</p>
        ) : (
          <>
            <p className="survey-lead">
              {lead}. Three quick questions so the analysis fits the study. Skip any and I&apos;ll
              infer it from the labels.
            </p>
            <div className="survey-q">
              <label htmlFor="survey-chat-about">1 · What is the study about?</label>
              <AboutField
                id="survey-chat-about"
                value={form.about}
                onChange={about => setForm(current => ({ ...current, about }))}
              />
            </div>
            <div className="survey-q">
              <p>2 · Which questions matter most?</p>
              <ChipPicker
                labels={questionChips}
                chosen={form.questions}
                moreNoun="questions"
                onToggle={label =>
                  setForm(current => ({
                    ...current,
                    questions: toggleLabel(current.questions, label),
                  }))
                }
              />
            </div>
            <div className="survey-q">
              <p>3 · Which groups should I compare?</p>
              <ChipPicker
                labels={groupChips}
                chosen={form.groups}
                moreNoun="groups"
                onToggle={label =>
                  setForm(current => ({ ...current, groups: toggleLabel(current.groups, label) }))
                }
              />
            </div>
            {run ? (
              <>
                <StepList run={run} projectHref={projectHref} />
                {followUps.length ? (
                  <div className="survey-follow">
                    {followUps.map(item => (
                      <Button
                        key={item.key}
                        type="button"
                        className="flow-btn"
                        onClick={() => onAsk(item.prompt)}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="survey-run-row">
                <Button
                  type="button"
                  className="flow-btn primary"
                  disabled={running}
                  onClick={() => void state.start()}
                >
                  {running ? 'Running…' : 'Run analysis'}
                </Button>
                <span>
                  {running
                    ? plannedStepRows(proposal).join(' · ')
                    : 'Builds the data check, tables, key findings and Report pages now, then hands the open ends to chat'}
                </span>
              </div>
            )}
            {error ? <p className="survey-error">{error}</p> : null}
          </>
        )}
      </div>
    </section>
  );
}

/** Paper 11c: the Full survey analysis form in the analyses palette. Same job, same inputs. */
export function SurveyAnalysisDialog({
  datasetId,
  fileName,
  nRows,
  projectHref,
  open,
  onOpenChange,
  onAsk,
}: {
  datasetId?: string;
  fileName?: string;
  nRows?: number;
  projectHref?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAsk?: (prompt: string) => void;
}) {
  const state = useSurveyAnalysis(datasetId, open);
  const { proposal, form, setForm, loading, running, run, error } = state;
  const questionChips = chipLabels(proposal, 'questions', form.questions);
  const groupChips = chipLabels(proposal, 'groups', form.groups);
  const followUps = run ? surveyFollowUps(run, { groups: form.groups }) : [];
  const rows = proposal?.n_rows ?? nRows;
  const chosenNote = proposal?.selected?.questions?.length
    ? `Tensr chose ${proposal.selected.questions.length} from the labels`
    : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="survey-dialog flow-modal" aria-describedby="survey-dialog-copy">
        <div className="flow-modal-head survey-dialog-head">
          <DialogTitle className="survey-dialog-title">Full survey analysis</DialogTitle>
          <span className="palette-esc">esc</span>
        </div>
        <div className="flow-modal-body survey-dialog-body">
          <DialogDescription id="survey-dialog-copy" className="survey-dialog-copy">
            One run: data check, tables, charts, open-end codes and a draft Report. Everything lands
            in Report, editable and traceable to its table.
          </DialogDescription>
          {loading ? (
            <div className="survey-loading" aria-busy="true">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : !proposal ? (
            <p className="survey-error">{error || 'Open a file first, then run the analysis.'}</p>
          ) : run ? (
            <>
              <StepList run={run} projectHref={projectHref} />
              {followUps.length && onAsk ? (
                <div className="survey-follow">
                  {followUps.map(item => (
                    <Button
                      key={item.key}
                      type="button"
                      className="flow-btn"
                      onClick={() => {
                        onOpenChange(false);
                        onAsk(item.prompt);
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="survey-q">
                <label htmlFor="survey-dialog-about">What is the study about?</label>
                <AboutField
                  id="survey-dialog-about"
                  value={form.about}
                  onChange={about => setForm(current => ({ ...current, about }))}
                />
              </div>
              <div className="survey-q">
                <p>
                  Questions that matter most
                  {chosenNote ? <span className="survey-hint">{chosenNote}</span> : null}
                </p>
                <ChipPicker
                  labels={questionChips}
                  chosen={form.questions}
                  moreNoun="questions"
                  onToggle={label =>
                    setForm(current => ({
                      ...current,
                      questions: toggleLabel(current.questions, label),
                    }))
                  }
                />
              </div>
              <div className="survey-q">
                <p>Groups to compare</p>
                <ChipPicker
                  labels={groupChips}
                  chosen={form.groups}
                  moreNoun="groups"
                  onToggle={label =>
                    setForm(current => ({
                      ...current,
                      groups: toggleLabel(current.groups, label),
                    }))
                  }
                />
              </div>
              <div className="survey-q">
                <p>Include</p>
                <ul className="survey-include">
                  {SURVEY_INCLUDE_ROWS.map(row => (
                    <li key={row.key}>
                      <label>
                        <Checkbox
                          checked={form.include[row.key]}
                          onCheckedChange={checked =>
                            setForm(current => ({
                              ...current,
                              include: { ...current.include, [row.key]: checked === true },
                            }))
                          }
                        />
                        <span>
                          {row.label}
                          {row.detail ? <em> {row.detail}</em> : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
          {error && proposal ? <p className="survey-error">{error}</p> : null}
        </div>
        <div className="flow-modal-foot survey-dialog-foot">
          <span className="survey-dialog-where">
            {fileName
              ? `Runs on ${fileName}${rows ? ` · ${rows.toLocaleString('en-GB')} rows` : ''}`
              : 'No dataset open'}
          </span>
          <Button type="button" className="flow-btn" onClick={() => onOpenChange(false)}>
            {run ? 'Close' : 'Cancel'}
          </Button>
          {run ? null : (
            <Button
              type="button"
              className="flow-btn primary"
              disabled={loading || running || !proposal}
              onClick={() => void state.start()}
            >
              {running ? 'Running…' : 'Run analysis'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The ⌘K catalog entry for builds without the Flow shell: same dialog, opened by its trigger. */
export function FullSurveyAnalysisMenuDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { tabs, activeTabId } = useTabsStore();
  const datasetId = useMemo(
    () => getDatasetIdFromTab(tabs.find(tab => tab.id === activeTabId)),
    [tabs, activeTabId]
  );
  return (
    <>
      <span onClick={() => setOpen(true)}>{children}</span>
      <SurveyAnalysisDialog datasetId={datasetId ?? undefined} open={open} onOpenChange={setOpen} />
    </>
  );
}
