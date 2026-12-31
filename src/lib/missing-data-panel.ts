/** Responses → Missing data (Paper TEN-161 · MCAR + complete cases). */

export type MissingDataSummary = {
  dataset_id?: string;
  n_rows: number;
  n_complete: number;
  n_incomplete?: number;
  n_questions?: number;
  mcar_line: string;
  complete_line: string;
  mcar?: {
    df?: number;
    statistic?: number;
    p_value?: number;
    completely_at_random?: boolean;
  } | null;
  mcar_note?: string;
};

export function missingDataPath(datasetId: string): string {
  return `/datasets/${datasetId}/missing-data`;
}

export function completeCasesFilterPath(datasetId: string): string {
  return `/datasets/${datasetId}/complete-cases-filter`;
}

export function missingDataEyebrow(): string {
  return 'Responses → Missing data';
}

export function missingDataTitle(): string {
  return 'Missing data';
}

export function missingDataFooterNote(): string {
  return 'Complete-cases filter saves a new version. Undo in the toast restores the previous file.';
}

export function missingDataSaveLabel(): string {
  return 'Save complete-cases filter';
}

/** True when the summary has respondents who can be filtered out. */
export function missingDataCanSaveFilter(summary: MissingDataSummary | null | undefined): boolean {
  if (!summary) return false;
  const rows = Number(summary.n_rows);
  if (!Number.isFinite(rows) || rows <= 0) return false;
  const incomplete = Number(summary.n_incomplete);
  if (Number.isFinite(incomplete) && incomplete > 0) return true;
  const complete = Number(summary.n_complete);
  if (!Number.isFinite(complete)) return false;
  return complete < rows;
}
