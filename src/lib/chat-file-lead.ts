import { datasetFileLabel } from '@/components/flow/survey-screens';

type ChatLeadFile = {
  original_filename?: string | null;
  source_filenames?: string[] | null;
  parent_dataset_id?: string | null;
  lineage_label?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  n_rows?: number | null;
  n_cols?: number | null;
};

/** New-chat header: the version in use, labelled like Sources (not a stale upload filename). */
export function chatLead(file?: ChatLeadFile | null): string {
  if (!file) return 'This project has no file yet. Add one on Sources, then ask about it.';
  const name = datasetFileLabel(file);
  const parts = [
    file.n_rows ? `${file.n_rows.toLocaleString('en-GB')} rows` : '',
    file.n_cols ? `${file.n_cols.toLocaleString('en-GB')} variables` : '',
  ].filter(Boolean);
  return parts.length ? `I've read ${name}: ${parts.join(', ')}.` : `I've read ${name}.`;
}
