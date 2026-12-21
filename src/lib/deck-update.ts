import { flowJson } from '@/lib/flow-api';
import { createOfficeDeck } from '@/lib/office-deck-job';
import { downloadJobFile, pollDatasetJob, type DatasetJob } from '@/lib/dataset-job';

/** What the API says it will do to each slide of a deck the person already has. */
export type DeckUpdateSlide = {
  slide_number?: number | null;
  title?: string;
  edited_roles?: string[];
  roles?: string[];
  reason?: string;
  action?: string;
};

export type DeckUpdateReview = {
  ok?: boolean;
  refuse?: string | null;
  changes?: DeckUpdateSlide[];
  kept_as_edited?: DeckUpdateSlide[];
  left_as_is?: DeckUpdateSlide[];
  deleted_titles?: string[];
  order_note?: string;
  counts?: {
    redrawn?: number;
    kept_as_edited?: number;
    left_as_is?: number;
    added?: number;
    deleted_kept?: number;
    slides_in_deck?: number;
    slides_in_report?: number;
  };
};

export type DeckUpdateRow = { id: string; number: number | null; title: string; note: string };

export type DeckUpdateGroup = {
  key: 'redrawn' | 'kept' | 'left' | 'added';
  label: string;
  rows: DeckUpdateRow[];
};

const ROLE_WORDS: Record<string, string> = {
  title: 'the title',
  lead: 'the lead sentence',
  footnote: 'the footnote',
  table: 'table cells',
};

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] || '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export function editedNote(roles: string[] | undefined): string {
  const words = (roles || []).map(role => ROLE_WORDS[role]).filter(Boolean);
  return words.length ? `You edited ${joinWords(words)}` : 'You edited this slide';
}

/** Why a slide stays as it is, in words that never mention shapes or keys. */
export function leftAsIsNote(item: DeckUpdateSlide): string {
  const roles = item.roles || [];
  if (roles.includes('slide')) return 'No longer in the report';
  if (roles.includes('picture')) return 'The chart is now a picture, so it cannot take new figures';
  return 'You removed part of this slide, so it cannot take new figures';
}

export function slideName(item: { slide_number?: number | null; title?: string }): string {
  const title = String(item.title || '').trim();
  if (title) return title;
  return item.slide_number ? `Slide ${item.slide_number}` : 'Untitled slide';
}

/** The review grouped the way the dialog shows it. Empty groups are dropped. */
export function deckUpdateGroups(review: DeckUpdateReview | null | undefined): DeckUpdateGroup[] {
  if (!review || review.ok === false) return [];
  const changes = review.changes || [];
  const row = (item: DeckUpdateSlide, index: number, note: string): DeckUpdateRow => ({
    id: `${item.action || 'x'}-${item.slide_number ?? 'n'}-${index}`,
    number: typeof item.slide_number === 'number' ? item.slide_number : null,
    title: slideName(item),
    note,
  });
  const byNumber = (a: DeckUpdateRow, b: DeckUpdateRow) =>
    (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER);
  const groups: DeckUpdateGroup[] = [
    {
      key: 'redrawn',
      label: 'Redrawn with current figures',
      rows: changes
        .filter(item => item.action === 'redraw')
        .map((item, index) => row(item, index, ''))
        .sort(byNumber),
    },
    {
      key: 'kept',
      label: 'Your text kept, figures refreshed',
      rows: (review.kept_as_edited || [])
        .map((item, index) => row(item, index, editedNote(item.edited_roles)))
        .sort(byNumber),
    },
    {
      key: 'left',
      label: 'Left as it is',
      rows: (review.left_as_is || [])
        .map((item, index) => row(item, index, leftAsIsNote(item)))
        .sort(byNumber),
    },
    {
      key: 'added',
      label: 'Added at the end',
      rows: changes
        .filter(item => item.action === 'add')
        .map((item, index) => row({ ...item, slide_number: null }, index, '')),
    },
  ];
  return groups.filter(group => group.rows.length > 0);
}

export function slideCountLabel(count: number): string {
  return `${count} slide${count === 1 ? '' : 's'}`;
}

/** "12 slides in your deck · 13 in the report". */
export function deckUpdateHeadline(review: DeckUpdateReview | null | undefined): string {
  const counts = review?.counts;
  if (!counts || counts.slides_in_deck == null) return '';
  return `${slideCountLabel(counts.slides_in_deck)} in your deck · ${counts.slides_in_report ?? 0} in the report`;
}

/** "Brand W3.pptx" -> "Brand W3 (before update).pptx". */
export function backupDeckName(original: string): string {
  const name = String(original || '').trim() || 'deck.pptx';
  return /\.pptx$/i.test(name)
    ? `${name.slice(0, -5)} (before update).pptx`
    : `${name} (before update).pptx`;
}

export function isPptxFile(file: { name?: string } | null | undefined): boolean {
  return /\.pptx$/i.test(String(file?.name || ''));
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function fileToBase64Payload(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(bytesToBase64(new Uint8Array(reader.result as ArrayBuffer)));
    reader.onerror = () => reject(new Error('Could not read that file. Choose it again.'));
    reader.readAsArrayBuffer(file);
  });
}

/** The current report as a fresh deck, read back as base64 so it can be compared with the old one. */
export async function buildFreshDeckBase64(
  datasetId: string,
  stem: string,
  body: Record<string, unknown>,
  onProgress?: (message: string) => void
): Promise<{ base64: string; deckSpecId: string }> {
  const created = await createOfficeDeck(datasetId, stem, body, { onProgress });
  const downloadUrl = String(
    (created.result as { download_url?: string }).download_url || ''
  ).trim();
  if (!downloadUrl) throw new Error('Could not read the rebuilt PowerPoint. Try again.');
  const response = await fetch(downloadUrl);
  if (!response.ok) throw new Error('Could not read the rebuilt PowerPoint. Try again.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error('The rebuilt PowerPoint came back empty. Try again.');
  return {
    base64: bytesToBase64(bytes),
    deckSpecId: String((created.result as { deck_spec_id?: string }).deck_spec_id || ''),
  };
}

type UpdateArgs = {
  datasetId: string;
  file: File;
  freshBase64: string;
  deckSpecId?: string;
};

function updateBody(args: UpdateArgs, existingBase64: string, dryRun: boolean) {
  return JSON.stringify({
    pptx_base64: existingBase64,
    fresh_pptx_base64: args.freshBase64,
    filename: args.file.name,
    dry_run: dryRun,
    ...(args.deckSpecId ? { deck_spec_id: args.deckSpecId } : {}),
  });
}

/** Ask what an update would change, without writing anything. */
export async function reviewDeckUpdate(args: UpdateArgs): Promise<DeckUpdateReview> {
  const existing = await fileToBase64Payload(args.file);
  const body = await flowJson<{ review?: DeckUpdateReview }>(
    `/datasets/${args.datasetId}/export/deck/update`,
    { method: 'POST', body: updateBody(args, existing, true) }
  );
  return body.review || {};
}

/** Update the deck, download it under its own name, and optionally the original as a backup. */
export async function applyDeckUpdate(
  args: UpdateArgs & { saveBackup: boolean }
): Promise<{ filename: string; backupFilename: string | null }> {
  const existing = await fileToBase64Payload(args.file);
  const created = await flowJson<DatasetJob & { filename?: string }>(
    `/datasets/${args.datasetId}/export/deck/update`,
    { method: 'POST', body: updateBody(args, existing, false) }
  );
  const job = await pollDatasetJob(args.datasetId, created);
  const filename = String(job.filename || created.filename || args.file.name);
  let backup: string | null = null;
  if (args.saveBackup) {
    backup = backupDeckName(args.file.name);
    saveFile(args.file, backup);
  }
  await downloadJobFile(job, filename);
  return { filename, backupFilename: backup };
}

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
