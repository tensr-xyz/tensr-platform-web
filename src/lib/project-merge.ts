/** TEN-196. Copy variables and saved tables from another project, matched on respondent. */

export type MergeIdOption = { key: string; source_key: string; label: string };

export type MergeVariable = { name: string; label: string; already_here: boolean };

export type MergeOptions = {
  source_name: string;
  id_options: MergeIdOption[];
  suggested_key: MergeIdOption | null;
  variables: MergeVariable[];
  tables_available: number;
};

export type MergeReport = {
  preview?: boolean;
  dataset_id?: string;
  n_rows: number;
  variables_copied: string[];
  variables_already_here: string[];
  respondents_matched: number;
  respondents_without_match: number;
  respondents_only_there: number;
  tables_copied: number;
  tables_skipped_questions: string[];
  summary: string;
};

export function mergeSourceChoices(
  projectNames: Record<string, string> | null | undefined,
  currentProjectId: string
): { value: string; label: string }[] {
  return Object.entries(projectNames || {})
    .filter(([id, name]) => id && id !== currentProjectId && String(name || '').trim())
    .map(([id, name]) => ({ value: id, label: String(name).trim() }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** The pick the dialog starts on: the one the server is sure is an ID, else the only choice, else none. */
export function defaultIdPick(options: MergeOptions | null | undefined): MergeIdOption | null {
  if (!options) return null;
  if (options.suggested_key) return options.suggested_key;
  return options.id_options.length === 1 ? options.id_options[0] : null;
}

/** Variables that can be copied: not the matching ID itself and not already in this project. */
export function copyableVariables(
  variables: MergeVariable[] | null | undefined,
  idPick: MergeIdOption | null
): MergeVariable[] {
  return (variables || []).filter(
    variable => !variable.already_here && (!idPick || variable.name !== idPick.source_key)
  );
}

/** Everything that can be copied is ticked to begin with. */
export function defaultMergeVariables(
  variables: MergeVariable[] | null | undefined,
  idPick: MergeIdOption | null
): string[] {
  return copyableVariables(variables, idPick).map(variable => variable.name);
}

export function toggleVariable(current: string[], name: string, on: boolean): string[] {
  const without = current.filter(item => item !== name);
  return on ? [...without, name] : without;
}

/** Picks that still exist after the ID changes. */
export function keepValidPicks(
  picked: string[],
  variables: MergeVariable[] | null | undefined,
  idPick: MergeIdOption | null
): string[] {
  const allowed = new Set(copyableVariables(variables, idPick).map(variable => variable.name));
  return picked.filter(name => allowed.has(name));
}

export function variablesHeading(selected: number, total: number): string {
  return `Variables to copy · ${selected} of ${total}`;
}

export function canPreviewMerge(args: {
  sourceId: string;
  idPick: MergeIdOption | null;
  selected: string[];
  busy: boolean;
}): boolean {
  return Boolean(args.sourceId && args.idPick && args.selected.length > 0 && !args.busy);
}

export function mergeRequestBody(args: {
  sourceId: string;
  idPick: MergeIdOption;
  selected: string[];
  allCount: number;
  copyTables: boolean;
  preview: boolean;
}) {
  return {
    source_project_id: args.sourceId,
    key: args.idPick.key,
    source_key: args.idPick.source_key,
    // Naming every variable is the same as naming none, so the server's own default applies.
    variables: args.selected.length >= args.allCount ? null : args.selected,
    copy_tables: args.copyTables,
    preview: args.preview,
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
}

/** What the person reads before copying, and after. Labels only. */
export function mergeReportLines(
  report: MergeReport | null | undefined,
  sourceName: string
): {
  headline: string;
  lines: string[];
} | null {
  if (!report) return null;
  const matched = report.respondents_matched;
  const headline = `${matched.toLocaleString('en-GB')} ${matched === 1 ? 'respondent matches' : 'respondents match'}`;
  const lines: string[] = [];
  const here = report.respondents_without_match;
  const there = report.respondents_only_there;
  if (here || there) {
    const parts: string[] = [];
    if (here) {
      parts.push(
        `${plural(here, 'respondent', 'respondents')} here ${here === 1 ? 'has' : 'have'} no match and ${here === 1 ? 'stays' : 'stay'} blank`
      );
    }
    if (there) {
      parts.push(
        `${plural(there, 'respondent', 'respondents')} only in ${sourceName} ${there === 1 ? 'is' : 'are'} left out`
      );
    }
    lines.push(`${parts.join('. ')}.`);
  }
  const copied = report.variables_copied.length;
  const verb = report.preview ? 'Will copy' : 'Copied';
  let copyLine = `${verb} ${plural(copied, 'variable', 'variables')}`;
  if (report.tables_copied) {
    copyLine += ` and ${plural(report.tables_copied, 'table', 'tables')}`;
  }
  lines.push(`${copyLine}.`);
  const skipped = report.tables_skipped_questions;
  if (skipped.length) {
    lines.push(
      `Tables that use ${joinLabels(skipped)} are left out because ${skipped.length === 1 ? 'that question is' : 'those questions are'} not in this project.`
    );
  }
  return { headline, lines };
}

function joinLabels(items: string[]): string {
  const quoted = items.map(item => `“${item}”`);
  if (quoted.length <= 1) return quoted.join('');
  if (quoted.length <= 3)
    return `${quoted.slice(0, -1).join(', ')} and ${quoted[quoted.length - 1]}`;
  return `${quoted.slice(0, 3).join(', ')} and ${quoted.length - 3} more`;
}
