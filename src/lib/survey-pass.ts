/** "Analyse this survey": the one job behind the chat card and the Full survey analysis form. */

import { flowJson } from '@/lib/flow-api';
import { jobPollPath, pollDatasetJob } from '@/lib/dataset-job';
import { acceptsSurveyQuestion } from '@/lib/column-kind';
import {
  isInternalColumn,
  questionnaireOutline,
  type FlowColumn,
  type OutlineSetWithStructure,
} from '@/lib/flow-columns';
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
  if (!created.job_id) throw new Error(created.message || 'The analysis did not start. Try again.');
  const intervalMs = opts?.intervalMs ?? POLL_MS;
  const attempts = opts?.attempts ?? Math.max(1, Math.ceil(POLL_MAX_MS / Math.max(1, intervalMs)));
  const finished = await pollDatasetJob(datasetId, created, {
    intervalMs,
    attempts,
    onProgress: job => opts?.onProgress?.(job as SurveyPassJob),
  });
  if (finished.result) return finished.result as SurveyPassRun;
  const withResult = await flowJson<SurveyPassJob>(
    `${jobPollPath(datasetId, created)}${jobPollPath(datasetId, created).includes('?') ? '&' : '?'}include=result`
  );
  if (withResult.result) return withResult.result as SurveyPassRun;
  throw new Error('The analysis finished without a result. Try again.');
}

type MetadataForCounts = {
  columns?: {
    name?: string;
    label?: string;
    measure?: string;
    role?: string;
    column_kind?: string;
    linked_set?: string;
    producing_operation?: string;
    source_text_column?: string;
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
    const record = {
      name,
      label: String(column.label || name),
      measure: String(column.measure || ''),
      role: String(column.role || ''),
      column_kind: String(column.column_kind || ''),
      linked_set: String(column.linked_set || ''),
      producing_operation: String(column.producing_operation || ''),
      source_text_column: String(column.source_text_column || ''),
    };
    if (!acceptsSurveyQuestion(record)) continue;
    columns.push(record);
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
