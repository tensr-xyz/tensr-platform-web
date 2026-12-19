/** "Analyse this survey": the one job behind the chat card and the Full survey analysis form. */

import { flowJson } from '@/lib/flow-api';
import {
  isInternalColumn,
  questionnaireOutline,
  type FlowColumn,
  type OutlineSetWithStructure,
} from '@/lib/flow-columns';

/**
 * Chat asks for an overall read / story / summary of the whole survey.
 * Those open the survey-pass setup card (Paper 11b), not headline_findings.
 * Not tied to the exact words "analyse this survey".
 *
 * General rule: an overall-read cue (story / big picture / summarise / overview /
 * high-level take / themes walkthrough) plus a whole-file scope cue (survey /
 * study / "here" / "everything we asked"). Gap lists and column/file summaries stay out.
 */
export function asksOverallSurveyRead(message: string): boolean {
  const folded = String(message || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!folded) return false;

  // Gap-list and audience-scan asks keep their own procedures.
  if (
    /\bheadline findings?\b/.test(folded) ||
    /\bkey findings?\b/.test(folded) ||
    /\btake to (?:a |the )?client\b/.test(folded) ||
    /\bstandout\b/.test(folded) ||
    /\bkiller stats?\b/.test(folded) ||
    /\bwhat stands out about\b/.test(folded)
  ) {
    return false;
  }

  // A named column / file summary is not a whole-survey read.
  if (
    /\bsummar(?:y|ise|ize)\b.{0,48}\b(?:column|variable|field|numeric)\b/.test(folded) ||
    /\bsummar(?:y|ise|ize)\b.{0,48}\b\S+\.(?:csv|sav|xlsx?|tsv)\b/.test(folded) ||
    /\bsummar(?:y|ise|ize)\b.{0,48}\b(?:this |the )?(?:dataset|data file|file)\b/.test(folded)
  ) {
    return false;
  }

  // Counts and single-metric asks about the file are not a survey pass.
  if (
    /\bhow many\b/.test(folded) ||
    /\bcompleted the survey\b/.test(folded) ||
    /\bresponse rate\b/.test(folded)
  ) {
    return false;
  }

  if (
    /\banaly[sz]e this survey\b/.test(folded) ||
    /\bfull survey analysis\b/.test(folded) ||
    /\banaly[sz]e (?:the |this )?(?:whole |entire )?survey\b/.test(folded)
  ) {
    return true;
  }

  // "What's the story here?" — no need to name the survey.
  if (/\bwhat(?:'s| is) the story here\b/.test(folded)) return true;

  const wholeScope =
    /\b(?:this |the |our |whole |entire |full )?(?:survey|study)\b/.test(folded) ||
    /\beverything we asked\b/.test(folded) ||
    /\ball (?:of )?(?:the )?questions\b/.test(folded);

  const overallRead =
    /\b(?:overall|main|big) story\b/.test(folded) ||
    /\bthe story (?:here|of|in|from|for)\b/.test(folded) ||
    /\bwhat(?:'s| is) the story\b/.test(folded) ||
    /\bbig picture\b/.test(folded) ||
    /\b(?:full|overall|complete|high[- ]level) read\b/.test(folded) ||
    /\boverview\b/.test(folded) ||
    /\bsummar(?:y|ise|ize)\b/.test(folded) ||
    /\bhigh[- ]level take\b/.test(folded) ||
    /\bbig themes\b/.test(folded) ||
    /\bwhat does (?:this |the |our )?(?:survey|study) say\b/.test(folded) ||
    /\bwalk me through\b/.test(folded);

  return Boolean(overallRead && wholeScope);
}

/** When chat should open Paper 11b instead of sending to the agent. */
export function surveyPassAskFromChat(message: string, datasetId?: string | null): string | null {
  const trimmed = String(message || '').trim();
  if (!datasetId || !trimmed || !asksOverallSurveyRead(trimmed)) return null;
  return trimmed;
}

export type SurveyPassOption = { column: string; label: string };

export type SurveyPassInclude = {
  data_quality: boolean;
  open_end_coding: boolean;
  key_findings: boolean;
  deck: boolean;
};

export type SurveyPassStep = { procedure: string; params?: Record<string, unknown> };

export type SurveyPassProposal = {
  answers?: { about?: string; questions?: string; groups?: string };
  selected?: { questions?: string[]; groups?: string[] };
  options?: {
    questions?: SurveyPassOption[];
    groups?: SurveyPassOption[];
    open_ends?: SurveyPassOption[];
  };
  include?: Partial<SurveyPassInclude>;
  n_rows?: number;
  n_open_ended?: number;
  steps?: SurveyPassStep[];
};

export type SurveyPassResult = {
  ok?: boolean;
  procedure?: string;
  run_id?: string;
  message?: string;
  summary?: { line?: string };
  n_findings?: number;
  /** Where the findings landed on Report. */
  report?: {
    report_pages?: number;
    finding_pages?: number;
    reused_pages?: number;
    /** Pages the Report already had; the run adds after them and never replaces them. */
    kept_pages?: number;
  };
};

export type SurveyPassRun = {
  ok?: boolean;
  status?: string;
  job_id?: string;
  results?: SurveyPassResult[];
  pending?: SurveyPassStep[];
  steps?: SurveyPassStep[];
};

export const DEFAULT_SURVEY_INCLUDE: SurveyPassInclude = {
  data_quality: true,
  open_end_coding: true,
  key_findings: true,
  deck: false,
};

export const SURVEY_INCLUDE_ROWS: {
  key: keyof SurveyPassInclude;
  label: string;
  detail: string;
}[] = [
  {
    key: 'data_quality',
    label: 'Data quality check',
    detail: 'speeders, straight-liners, empty categories',
  },
  { key: 'open_end_coding', label: 'Open-end coding', detail: 'draft codeframe you can review' },
  {
    key: 'key_findings',
    label: 'Key findings page and a lead for each chart',
    detail: '',
  },
  { key: 'deck', label: 'PowerPoint deck', detail: 'exec summary, insights, appendix' },
];

/** Switches from the server proposal over the defaults. */
export function surveyInclude(proposal?: SurveyPassProposal | null): SurveyPassInclude {
  return { ...DEFAULT_SURVEY_INCLUDE, ...(proposal?.include || {}) };
}

/** Labels the form starts with: what the server chose, in file order. */
export function selectedLabels(
  proposal: SurveyPassProposal | null | undefined,
  key: 'questions' | 'groups'
) {
  return [...(proposal?.selected?.[key] || [])];
}

/** Chip labels: the chosen ones first, then the other candidates. */
export function chipLabels(
  proposal: SurveyPassProposal | null | undefined,
  key: 'questions' | 'groups',
  chosen: string[]
): string[] {
  const out: string[] = [];
  for (const label of [...chosen, ...(proposal?.options?.[key] || []).map(item => item.label)]) {
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

export function toggleLabel(list: string[], label: string): string[] {
  return list.includes(label) ? list.filter(item => item !== label) : [...list, label];
}

/** The body for POST /datasets/{id}/survey-pass/run. Labels go as lists so a comma in a label survives. */
export function surveyPassBody(input: {
  about: string;
  questions: string[];
  groups: string[];
  include: SurveyPassInclude;
}) {
  const answers: Record<string, string | string[]> = {};
  if (input.about.trim()) answers.about = input.about.trim();
  if (input.questions.length) answers.questions = input.questions;
  if (input.groups.length) answers.groups = input.groups;
  return { answers, include: input.include };
}

const STEP_LABELS: Record<string, string> = {
  run_data_quality_scan: 'Data check',
  banner_table: 'Tables of the key questions by your groups',
  code_open_text: 'Open-end coding',
  key_findings: 'Key findings page and a lead for each chart',
  export_deck: 'PowerPoint deck',
};

export function surveyStepLabel(procedure: string): string {
  return STEP_LABELS[procedure] || 'Another step';
}

export type SurveyStepRow = {
  key: string;
  label: string;
  state: 'done' | 'failed' | 'running' | 'next';
  detail: string;
};

/** One row per step, in run order: finished, failed with a reason, or still to start. */
export function surveyStepRows(run: SurveyPassRun): SurveyStepRow[] {
  const rows: SurveyStepRow[] = [];
  const results = run.results || [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    // Older runs coded each open end as its own result. Show one Open-end coding row.
    if (result.procedure === 'code_open_text') {
      let end = index;
      while (end + 1 < results.length && results[end + 1]?.procedure === 'code_open_text') end += 1;
      const group = results.slice(index, end + 1);
      const failed = group.find(item => item.ok === false);
      const lines = group
        .map(
          item =>
            (item.ok === false ? item.message : item.summary?.line)?.split('\n')[0]?.trim() || ''
        )
        .filter(Boolean);
      const detail =
        group.length > 1
          ? `${failed ? 'Failed' : 'Coded'} ${group.length} open ends${lines[0] ? `. ${lines[0]}` : ''}`
          : lines[0] || '';
      rows.push({
        key: `code_open_text-${index}`,
        label: surveyStepLabel('code_open_text'),
        state: failed ? 'failed' : 'done',
        detail,
      });
      index = end;
      continue;
    }
    const failed = result.ok === false;
    rows.push({
      key: `${result.procedure || 'step'}-${index}`,
      label: surveyStepLabel(result.procedure || ''),
      state: failed ? 'failed' : 'done',
      detail: (failed ? result.message : result.summary?.line)?.split('\n')[0]?.trim() || '',
    });
  }
  for (const [index, step] of (run.pending || []).entries()) {
    rows.push({
      key: `${step.procedure}-pending-${index}`,
      label: surveyStepLabel(step.procedure),
      state: 'next',
      detail: '',
    });
  }
  return rows;
}

/** Whether the run put pages on Report: the finding pages added and the ones already there. */
export function surveyReportLanding(
  run: SurveyPassRun
): { added: number; reused: number; findings: number } | null {
  const step = (run.results || []).find(item => item.procedure === 'key_findings');
  const added = step?.report?.finding_pages ?? 0;
  const reused = step?.report?.reused_pages ?? 0;
  if (!step || step.ok === false || added + reused <= 0) return null;
  return { added, reused, findings: step.n_findings ?? added + reused };
}

/** Steps still to start, one per kind, with the chat request that continues each. */
export function surveyFollowUps(
  run: SurveyPassRun,
  labels: { groups: string[]; openEnds?: string[] }
): { key: string; label: string; prompt: string }[] {
  const kinds = new Set((run.pending || []).map(step => step.procedure));
  const out: { key: string; label: string; prompt: string }[] = [];
  if (kinds.has('code_open_text')) {
    out.push({
      key: 'code_open_text',
      label: 'Code the open ends',
      prompt: 'Code the open-ended answers and show me the draft codeframe.',
    });
  }
  if (kinds.has('key_findings')) {
    const groups = labels.groups.length ? ` by ${labels.groups.join(', ')}` : '';
    out.push({
      key: 'key_findings',
      label: 'Write the key findings',
      prompt: `Write a key findings page from the tables${groups}, with a short lead for each chart.`,
    });
  }
  if (kinds.has('export_deck')) {
    out.push({
      key: 'export_deck',
      label: 'Build the PowerPoint',
      prompt: 'Build a PowerPoint with an exec summary, insight pages and an appendix.',
    });
  }
  return out;
}

/** The step list shown while the job runs, from the plan the server proposed. */
export function plannedStepRows(proposal: SurveyPassProposal | null | undefined): string[] {
  return (proposal?.steps || []).map(step => surveyStepLabel(step.procedure));
}

/** A background run as the poll endpoint reports it. */
export type SurveyPassJob = {
  status?: string;
  job_id?: string;
  message?: string;
  /** The step working right now. */
  current?: string;
  steps_done?: number;
  steps_total?: number;
  /** Results of the steps finished so far. */
  partial?: SurveyPassResult[];
  result?: SurveyPassRun;
  /** A progress poll says a finished result is waiting; ask for it once with `include=result`. */
  has_result?: boolean;
  error?: string;
};

const POLL_MS = 1500;
/**
 * How long to follow a job: 20 minutes. The server fails a job nobody has written to for 240
 * seconds, and a running job writes as each step and table finishes, so a live job is followed
 * to its end and a dead one is reported by the server. This is only the ceiling.
 */
const POLL_MAX_MS = 20 * 60 * 1000;
/** Poll requests that may fail in a row (a dropped connection) before the run is given up. */
const POLL_ERRORS = 5;

/** Steps the job can finish and report in ``partial`` (order matches the plan). */
const RUNNABLE = new Set([
  'run_data_quality_scan',
  'banner_table',
  'code_open_text',
  'key_findings',
  'export_deck',
]);

/** The steps the server will plan for these switches, in run order. */
export function plannedSteps(include: SurveyPassInclude): SurveyPassStep[] {
  const steps: SurveyPassStep[] = [];
  if (include.data_quality) steps.push({ procedure: 'run_data_quality_scan' });
  steps.push({ procedure: 'banner_table' });
  if (include.open_end_coding) steps.push({ procedure: 'code_open_text' });
  if (include.key_findings) steps.push({ procedure: 'key_findings' });
  if (include.deck) steps.push({ procedure: 'export_deck' });
  return steps;
}

const GENERIC_MESSAGES = new Set(['', 'Starting the analysis', 'Running the analysis']);

/** What the working step is doing now, in the job's words; "Working on it" until it says more. */
function runningDetail(message: string | undefined): string {
  const text = (message || '').trim();
  return GENERIC_MESSAGES.has(text) ? 'Working on it' : text;
}

/** One row per planned step while the job runs: finished, working now, or waiting. */
export function liveStepRows(
  planned: SurveyPassStep[],
  job: Pick<SurveyPassJob, 'partial' | 'current' | 'message' | 'error'> | null,
  /** The run ended without finishing: the step that was working did not complete. */
  stopped = false
): SurveyStepRow[] {
  const partial = job?.partial || [];
  let used = 0;
  return planned.map((step, index) => {
    const label = surveyStepLabel(step.procedure);
    const key = `${step.procedure}-live-${index}`;
    // The step that is working now shows the live message — even when an earlier
    // coding/result of the same procedure is already in ``partial`` (TEN-130 C2).
    if (step.procedure === job?.current) {
      if (stopped) {
        const reason = String(job?.error || '').trim();
        return {
          key,
          label,
          state: 'failed',
          detail: reason || 'Did not finish',
        } as SurveyStepRow;
      }
      return {
        key,
        label,
        state: 'running',
        detail: runningDetail(job?.message),
      } as SurveyStepRow;
    }
    // Skip orphan partials that belong to no remaining planned step (extra coding waves).
    while (used < partial.length) {
      const candidate = partial[used];
      const procedure = String(candidate?.procedure || '');
      const later = planned.slice(index).some(item => item.procedure === procedure);
      if (procedure && !later) {
        used += 1;
        continue;
      }
      break;
    }
    if (
      RUNNABLE.has(step.procedure) &&
      used < partial.length &&
      (!partial[used]?.procedure || partial[used].procedure === step.procedure)
    ) {
      const result = partial[used];
      used += 1;
      const failed = result.ok === false;
      return {
        key,
        label,
        state: failed ? 'failed' : 'done',
        detail: (failed ? result.message : result.summary?.line)?.split('\n')[0]?.trim() || '',
      } as SurveyStepRow;
    }
    return { key, label, state: 'next', detail: '' } as SurveyStepRow;
  });
}

async function readJob(
  datasetId: string,
  jobId: string,
  withResult = false
): Promise<SurveyPassJob | null> {
  try {
    return await flowJson<SurveyPassJob>(
      `/datasets/${encodeURIComponent(datasetId)}/survey-pass/jobs/${encodeURIComponent(jobId)}${
        withResult ? '?include=result' : ''
      }`
    );
  } catch {
    return null;
  }
}

/**
 * POST the run. The gateway answers at once with a job id because the pass outlasts its 29
 * second limit; poll that job until it is complete. An inline answer (local builds) is
 * returned as it is. A failed job throws its plain reason.
 */
export async function runSurveyPass(
  datasetId: string,
  body: ReturnType<typeof surveyPassBody>,
  opts?: {
    onProgress?: (job: SurveyPassJob) => void;
    intervalMs?: number;
    attempts?: number;
  }
): Promise<SurveyPassRun> {
  const created = await flowJson<SurveyPassRun & SurveyPassJob>(
    `/datasets/${encodeURIComponent(datasetId)}/survey-pass/run`,
    { method: 'POST', body: JSON.stringify(body) }
  );
  if (created.results) return created;
  if (!created.job_id) throw new Error(created.message || 'The analysis did not start. Try again.');
  const intervalMs = opts?.intervalMs ?? POLL_MS;
  const attempts = opts?.attempts ?? Math.max(1, Math.ceil(POLL_MAX_MS / Math.max(1, intervalMs)));
  let failures = 0;
  for (let i = 0; i < attempts; i += 1) {
    const job = await readJob(datasetId, created.job_id);
    if (!job) {
      failures += 1;
      if (failures >= POLL_ERRORS) throw new Error('Lost touch with the analysis. Try again.');
    } else {
      failures = 0;
      opts?.onProgress?.(job);
      if (job.status === 'failed') {
        throw new Error(job.error || job.message || 'The analysis did not finish. Try again.');
      }
      if (job.status === 'complete') {
        // A poll carries progress only. The finished result is read once, here.
        const finished = job.result ? job : await readJob(datasetId, created.job_id, true);
        if (finished?.result) return finished.result;
        throw new Error('The analysis finished without a result. Try again.');
      }
    }
    if (i + 1 < attempts) await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  throw new Error(
    'The analysis is still running after a long wait. Tables it has built are saved on Report. Run it again to finish the rest.'
  );
}

type MetadataForCounts = {
  columns?: {
    name?: string;
    label?: string;
    measure?: string;
    role?: string;
    linked_set?: string;
    producing_operation?: string;
  }[];
  variable_sets?: unknown[];
  multiple_response_sets?: unknown[];
  weight_variable?: string;
};

/**
 * The number of questions on the same basis as the Details outline: a multi-select or grid is one
 * question, ids and weights are not questions. Never the raw column count. Null when the file's
 * columns are not known.
 */
export function surveyQuestionCount(meta: MetadataForCounts | null | undefined): number | null {
  if (!meta || !Array.isArray(meta.columns) || !meta.columns.length) return null;
  const columns: FlowColumn[] = [];
  for (const column of meta.columns) {
    const name = String(column.name || '').trim();
    if (!name || isInternalColumn(name, column)) continue;
    columns.push({
      name,
      label: String(column.label || name),
      measure: String(column.measure || ''),
      role: String(column.role || ''),
      linked_set: String(column.linked_set || ''),
    });
  }
  const sets = (
    Array.isArray(meta.variable_sets)
      ? meta.variable_sets
      : Array.isArray(meta.multiple_response_sets)
        ? meta.multiple_response_sets
        : []
  ) as OutlineSetWithStructure[];
  const outline = questionnaireOutline(columns, sets, {
    weightName: String(meta.weight_variable || ''),
  });
  return outline.length;
}

/** The setup line: what was read, counted the way Details counts. A count that is not known is left out. */
export function surveyReadLine(input: {
  fileName?: string;
  nRows?: number;
  nQuestions?: number | null;
  nOpenEnded?: number;
}): string {
  const questions = input.nQuestions ?? 0;
  const open = questions ? Math.min(input.nOpenEnded ?? 0, questions) : (input.nOpenEnded ?? 0);
  return [
    `I've read ${input.fileName || 'the file'}`,
    input.nRows ? `${input.nRows.toLocaleString('en-GB')} respondents` : '',
    questions ? `${questions.toLocaleString('en-GB')} questions` : '',
    open ? `${open.toLocaleString('en-GB')} open-ended` : '',
  ]
    .filter(Boolean)
    .join(', ');
}
