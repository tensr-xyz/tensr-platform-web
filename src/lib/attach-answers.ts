/** Answers files that pair with a structure-only Triple-S (.sss) upload. */

export const ANSWERS_FILE_EXTENSIONS = ['asc', 'dat', 'csv', 'tsv', 'txt'] as const;

export const ANSWERS_FILE_ACCEPT = ANSWERS_FILE_EXTENSIONS.map(ext => `.${ext}`).join(',');

export function isAnswersFileName(name: string): boolean {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return (ANSWERS_FILE_EXTENSIONS as readonly string[]).includes(ext);
}

/** Structure notes that can take an answers file in the Sources attach dialog. */
export function structureCanAttachAnswers(note: { kind: string; format?: string | null }): boolean {
  return note.kind === 'structure' && String(note.format || '').toLowerCase() === 'triple_s';
}

/** Structure-only imports describe questions, not respondents — skip the tidy card. */
export function shouldSkipUploadPrepForNote(note: { kind: string } | null | undefined): boolean {
  return Boolean(note && note.kind === 'structure');
}

/** A saved Triple-S .sss can take Attach the answers from the file ⋯ menu. */
export function structureFileCanAttachAnswers(filename: string | null | undefined): boolean {
  return String(filename || '')
    .trim()
    .toLowerCase()
    .endsWith('.sss');
}

export type AttachAnswersResult = {
  dataset_id: string;
  parent_dataset_id: string;
  n_rows: number;
  n_cols: number;
  import_note?: unknown;
  original_filename?: string;
};

export async function attachAnswersToDataset(
  datasetId: string,
  file: File,
  contentBase64: string,
  token: string
): Promise<AttachAnswersResult> {
  const response = await fetch(
    `/api/tensr/datasets/${encodeURIComponent(datasetId)}/attach-answers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filename: file.name,
        content_base64: contentBase64,
      }),
    }
  );
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const detail = body.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : 'Could not attach those answers. Try the .asc or .csv next to the .sss.';
    throw new Error(message);
  }
  return {
    dataset_id: String(body.dataset_id || ''),
    parent_dataset_id: String(body.parent_dataset_id || datasetId),
    n_rows: Number(body.n_rows || 0),
    n_cols: Number(body.n_cols || 0),
    import_note: body.import_note,
    original_filename:
      typeof body.original_filename === 'string' ? body.original_filename : undefined,
  };
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}
