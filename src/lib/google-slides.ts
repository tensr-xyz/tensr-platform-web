import { flowJson } from '@/lib/flow-api';
import { deckUpdateGroups, deckUpdateHeadline, type DeckUpdateReview } from '@/lib/deck-update';

export type GoogleSlidesRecord = {
  version?: number;
  dataset_id?: string;
  report_id?: string;
  slides?: Array<{
    slide_key?: string;
    object_id?: string;
    title?: string;
    text_fingerprint?: string;
    figure_fingerprint?: string;
  }>;
};

export type GoogleSlidesCreateResult = {
  ok?: boolean;
  presentation_id?: string;
  url?: string;
  record?: GoogleSlidesRecord;
  message?: string;
};

export type GoogleSlidesUpdateResult = {
  ok?: boolean;
  dry_run?: boolean;
  presentation_id?: string;
  url?: string;
  review?: DeckUpdateReview;
  record?: GoogleSlidesRecord;
  backup_file_id?: string;
  backup_title?: string;
  message?: string;
};

const RECORD_STORAGE_PREFIX = 'tensr.googleSlides.record.';

export function storeGoogleSlidesRecord(presentationId: string, record: GoogleSlidesRecord) {
  if (typeof window === 'undefined') return;
  const id = String(presentationId || '').trim();
  if (!id) return;
  try {
    window.sessionStorage.setItem(`${RECORD_STORAGE_PREFIX}${id}`, JSON.stringify(record));
  } catch {
    // Ignore quota / private mode.
  }
}

export function loadGoogleSlidesRecord(presentationId: string): GoogleSlidesRecord | null {
  if (typeof window === 'undefined') return null;
  const id = String(presentationId || '').trim();
  if (!id) return null;
  try {
    const raw = window.sessionStorage.getItem(`${RECORD_STORAGE_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleSlidesRecord;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** Accept a full Slides URL or a bare presentation id. */
export function presentationIdFromInput(value: string): string {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^[a-zA-Z0-9_-]{10,}$/.test(text)) return text;
  const match = text.match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  return match?.[1] || '';
}

export async function createGoogleSlides(args: {
  datasetId: string;
  title?: string;
  reportId?: string;
}): Promise<GoogleSlidesCreateResult> {
  const body = await flowJson<GoogleSlidesCreateResult>(
    `/datasets/${args.datasetId}/export/google-slides`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: args.title || 'Tensr report',
        ...(args.reportId ? { report_id: args.reportId } : {}),
      }),
    }
  );
  if (body.presentation_id && body.record) {
    storeGoogleSlidesRecord(body.presentation_id, body.record);
  }
  return body;
}

export async function reviewGoogleSlidesUpdate(args: {
  datasetId: string;
  presentationIdOrUrl: string;
  existingRecord?: GoogleSlidesRecord | null;
  title?: string;
  reportId?: string;
}): Promise<GoogleSlidesUpdateResult> {
  const presentationId = presentationIdFromInput(args.presentationIdOrUrl);
  if (!presentationId) {
    throw new Error('Paste a Google Slides link exported from this report.');
  }
  const existing = args.existingRecord || loadGoogleSlidesRecord(presentationId) || undefined;
  return flowJson<GoogleSlidesUpdateResult>(
    `/datasets/${args.datasetId}/export/google-slides/update`,
    {
      method: 'POST',
      body: JSON.stringify({
        presentation_id: presentationId,
        existing_record: existing,
        dry_run: true,
        title: args.title || 'Tensr report',
        ...(args.reportId ? { report_id: args.reportId } : {}),
      }),
    }
  );
}

export async function applyGoogleSlidesUpdate(args: {
  datasetId: string;
  presentationIdOrUrl: string;
  existingRecord?: GoogleSlidesRecord | null;
  title?: string;
  reportId?: string;
  makeBackup?: boolean;
}): Promise<GoogleSlidesUpdateResult> {
  const presentationId = presentationIdFromInput(args.presentationIdOrUrl);
  if (!presentationId) {
    throw new Error('Paste a Google Slides link exported from this report.');
  }
  const existing = args.existingRecord || loadGoogleSlidesRecord(presentationId) || undefined;
  const body = await flowJson<GoogleSlidesUpdateResult>(
    `/datasets/${args.datasetId}/export/google-slides/update`,
    {
      method: 'POST',
      body: JSON.stringify({
        presentation_id: presentationId,
        existing_record: existing,
        dry_run: false,
        make_backup: args.makeBackup !== false,
        title: args.title || 'Tensr report',
        ...(args.reportId ? { report_id: args.reportId } : {}),
      }),
    }
  );
  if (body.presentation_id && body.record) {
    storeGoogleSlidesRecord(body.presentation_id, body.record);
  }
  return body;
}

export {
  deckUpdateGroups as googleSlidesUpdateGroups,
  deckUpdateHeadline as googleSlidesUpdateHeadline,
};
export type { DeckUpdateReview as GoogleSlidesReview };
