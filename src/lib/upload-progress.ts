/**
 * What the upload card says while a file goes up. Pure, so the same words apply
 * to a 3 MB file and a 2 GB one, and to a first attempt and a resumed one.
 * `pct` is the 0-100 figure uploadDatasetFile reports: 5-90 while bytes are
 * sent, 92 once they are all in, then 92-99 while the file is read, 100 done.
 */

export type UploadPhase = 'sending' | 'resumed' | 'stalled' | 'preparing';

export type UploadProgressView = {
  phase: UploadPhase;
  /** Whole percent shown at the right of the card, or null while preparing. */
  percent: number | null;
  /** Width of the bar, 0-100. */
  bar: number;
  /** Second line under the file name. */
  note: string;
  /** "408 MB of 1.2 GB", empty when there is nothing to add. */
  sizeLine: string;
};

const SEND_START = 5;
const SEND_SPAN = 85;
const ALL_SENT = 92;

/** Plain size for people: 100 MB, 1.4 GB. Same rounding as the server's error text. */
export function formatBytes(bytes: number): string {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= 1024 ** 3) {
    const gigabytes = value / 1024 ** 3;
    return `${gigabytes.toFixed(1).replace(/\.0$/, '')} GB`;
  }
  const megabytes = value / 1024 ** 2;
  if (megabytes >= 10 || megabytes === Math.floor(megabytes)) return `${Math.round(megabytes)} MB`;
  return `${megabytes.toFixed(1)} MB`;
}

/** Share of the file in storage, 0-1, from the reported figure. */
export function sentFraction(pct: number): number {
  return Math.min(1, Math.max(0, (pct - SEND_START) / SEND_SPAN));
}

/** Files at or above the multipart floor go up in parts (matches server MULTIPART_MIN_BYTES). */
export const MULTIPART_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Big files go up in parts; below this the bar alone is enough. */
export function isLargeUpload(size: number): boolean {
  return size >= MULTIPART_UPLOAD_BYTES;
}

export function describeUploadProgress(input: {
  size: number;
  pct: number;
  /** Share of the file storage already held when this upload started, 0-1. */
  resumedFraction?: number;
  /** No bytes moved; waiting for online or Retry. */
  stalled?: boolean;
}): UploadProgressView {
  const { size, pct } = input;
  const resumed = Math.min(1, Math.max(0, input.resumedFraction ?? 0));

  if (pct >= ALL_SENT) {
    return {
      phase: 'preparing',
      percent: null,
      bar: Math.min(99, Math.max(ALL_SENT, pct)),
      note: isLargeUpload(size)
        ? 'Uploaded. Tensr is reading the questions, labels and answers. A file this size takes a few minutes.'
        : 'Uploaded. Tensr is reading the questions, labels and answers.',
      sizeLine: '',
    };
  }

  const fraction = sentFraction(pct);
  const percent = Math.round(fraction * 100);
  const sizeLine = size > 0 ? `${formatBytes(fraction * size)} of ${formatBytes(size)}` : '';
  if (input.stalled) {
    return {
      phase: 'stalled',
      percent,
      bar: percent,
      note: 'Connection lost, retrying…',
      sizeLine,
    };
  }
  if (resumed > 0) {
    return {
      phase: 'resumed',
      percent,
      bar: percent,
      note: `Carrying on from where it stopped. ${Math.round(resumed * 100)}% was already saved, so only the rest is sent.`,
      sizeLine,
    };
  }
  return {
    phase: 'sending',
    percent,
    bar: percent,
    note: isLargeUpload(size)
      ? `Uploading ${formatBytes(size)} in parts. If your connection drops, choose the same file again and it carries on.`
      : `Uploading ${formatBytes(size)}.`,
    sizeLine,
  };
}

/** The server's limit message, split into the plain sentence and the upgrade link. */
export function splitLimitMessage(message: string): { text: string; upgradeHref: string | null } {
  const match = message.match(/\s*\[Upgrade\]\(([^)]+)\)\s*$/);
  if (!match) return { text: message.trim(), upgradeHref: null };
  return { text: message.slice(0, match.index).trim(), upgradeHref: match[1] };
}

/** "wave.sav is too big for the free plan", from the plan word the message uses. */
export function limitTitle(fileName: string, message: string): string {
  const lead = message
    .match(/\.\s*(Your trial|Your plan|The free plan) allows/i)?.[1]
    ?.toLowerCase();
  return `${fileName} is too big for ${lead || 'your plan'}`;
}
