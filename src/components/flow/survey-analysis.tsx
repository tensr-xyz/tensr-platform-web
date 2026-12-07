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
  liveStepRows,
  plannedSteps,
  runSurveyPass,
  selectedLabels,
  surveyFollowUps,
  surveyInclude,
  surveyPassBody,
  surveyQuestionCount,
  surveyReadLine,
  surveyReportLanding,
  surveyStepRows,
  toggleLabel,
  type SurveyPassInclude,
  type SurveyPassJob,
  type SurveyPassProposal,
  type SurveyPassRun,
  type SurveyStepRow,
} from '@/lib/survey-pass';
import { setSurveyPassLive } from '@/lib/survey-pass-live';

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
  const [progress, setProgress] = useState<SurveyPassJob | null>(null);
  const [nQuestions, setNQuestions] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!running) return;
    // Report overview refetches while this is set, so Banner book count rises mid-run.
    setSurveyPassLive(true);
    return () => setSurveyPassLive(false);
  }, [running]);

  useEffect(() => {
    if (!active || !datasetId) return;
    let live = true;
    setLoading(true);
    setError('');
    setRun(null);
    setProgress(null);
    setNQuestions(null);
    // The same question count Details shows. Left out when the columns cannot be read.
    void flowJson<Parameters<typeof surveyQuestionCount>[0]>(
      `/datasets/${encodeURIComponent(datasetId)}/metadata`
    )
      .then(meta => {
        if (live) setNQuestions(surveyQuestionCount(meta));
      })
      .catch(() => undefined);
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
    setProgress({ status: 'pending', partial: [] });
    setError('');
    try {
      const out = await runSurveyPass(datasetId, surveyPassBody(form), {
        // A job that failed may carry no steps. Keep the last ones seen so the list can show
        // where the run got to.
        onProgress: job =>
          setProgress(previous =>
            job.status === 'failed' &&
            !job.current &&
            !job.partial?.length &&
            (previous?.current || previous?.partial?.length)
              ? previous
              : job
          ),
      });
      setRun(out);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The analysis did not finish.');
      return false;
    } finally {
      setRunning(false);
    }
  }, [datasetId, form, running]);

  // A run that ended without finishing keeps the steps on screen, with the one that was working
  // marked as not finished, so the user sees how far it got instead of a list that vanishes.
  const stopped =
    !running && Boolean(error) && Boolean(progress?.current || progress?.partial?.length);
  return {
    proposal,
    form,
    setForm,
    loading,
    running,
    run,
    progress,
    nQuestions,
    error,
    start,
    stopped,
  };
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

function StepRows({ rows, waiting }: { rows: SurveyStepRow[]; waiting: string }) {
  return (
    <ul aria-label="Steps">
      {rows.map(row => (
        <li key={row.key} data-state={row.state}>
          <span className="survey-step-mark" aria-hidden="true">
            {row.state === 'done'
              ? '✓'
              : row.state === 'failed'
                ? '!'
                : row.state === 'running'
                  ? '…'
                  : '·'}
          </span>
          <span className="survey-step-label">{row.label}</span>
          <span className="survey-step-detail">{row.state === 'next' ? waiting : row.detail}</span>
        </li>
      ))}
    </ul>
  );
}

/** The steps of a run in progress: finished, working now, waiting. */
function RunningSteps({
  include,
  job,
  stopped = false,
}: {
  include: SurveyPassInclude;
  job: SurveyPassJob | null;
  stopped?: boolean;
}) {
  return (
    <div className="survey-steps" aria-busy={!stopped}>
      <StepRows rows={liveStepRows(plannedSteps(include), job, stopped)} waiting="Waiting" />
    </div>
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
      <StepRows rows={rows} waiting="Ready to start" />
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
  projectHref,
  ask,
  onAsk,
}: {
  datasetId?: string;
  fileName?: string;
  projectHref?: string;
  /** The chat line that opened this card (any overall-survey wording). */
  ask?: string;
  onAsk: (prompt: string) => void;
}) {
  const state = useSurveyAnalysis(datasetId, true);
  const { proposal, form, setForm, loading, running, run, progress, nQuestions, error, stopped } =
    state;
  const questionChips = chipLabels(proposal, 'questions', form.questions);
  const groupChips = chipLabels(proposal, 'groups', form.groups);
  const lead = surveyReadLine({
    fileName,
    nRows: proposal?.n_rows,
    nQuestions,
    nOpenEnded: proposal?.n_open_ended,
  });
  const followUps = run ? surveyFollowUps(run, { groups: form.groups }) : [];
  const userLine = (ask || '').trim() || 'Analyse this survey';

  return (
    <section className="flow-thread chat-stage survey-chat" aria-label="Analyse this survey">
      <div className="survey-user">{userLine}</div>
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
              <>
                {running || stopped ? (
                  <RunningSteps include={form.include} job={progress} stopped={stopped} />
                ) : null}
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
                      ? 'This can take a few minutes on a large file. You can stay on this page.'
                      : 'Builds the data check, tables, key findings and Report pages now, then hands the open ends to chat'}
                  </span>
                </div>
              </>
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
  const { proposal, form, setForm, loading, running, run, progress, error, stopped } = state;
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
            in Report, editable and traceable to its table. A Report that already has pages keeps
            them; the key findings are added after them.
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
          ) : running ? (
            <RunningSteps include={form.include} job={progress} />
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
          {stopped && !running && !run ? (
            <RunningSteps include={form.include} job={progress} stopped />
          ) : null}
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
