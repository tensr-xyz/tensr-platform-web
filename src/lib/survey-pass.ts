/** "Analyse this survey": the one job behind the chat card and the Full survey analysis form. */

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
  report?: { report_pages?: number; finding_pages?: number; reused_pages?: number };
};

export type SurveyPassRun = {
  ok?: boolean;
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
  state: 'done' | 'failed' | 'next';
  detail: string;
};

/** One row per step, in run order: finished, failed with a reason, or still to start. */
export function surveyStepRows(run: SurveyPassRun): SurveyStepRow[] {
  const rows: SurveyStepRow[] = [];
  for (const [index, result] of (run.results || []).entries()) {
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
