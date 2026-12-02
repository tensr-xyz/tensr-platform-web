/**
 * Big files go to storage in parts, each to its own signed address. A part that
 * fails is sent again, and an upload that drops can be picked up from the
 * parts storage already holds, so a flaky connection does not restart a big file.
 */

export type PartUrl = { part_number: number; url: string };

export type MultipartPlan = {
  dataset_id: string;
  s3_key: string;
  upload_id: string;
  part_size: number;
  part_count: number;
  /** Addresses for the parts still to send. */
  parts: PartUrl[];
  /** Parts storage already holds, from a resumed upload. */
  uploaded?: { part_number: number; size: number }[];
};

export type PutPart = (
  url: string,
  body: Blob,
  onProgress: (loadedBytes: number) => void
) => Promise<void>;

export class MultipartInterrupted extends Error {
  constructor() {
    super(
      'The upload was interrupted. Choose the same file again and it will continue where it stopped.'
    );
    this.name = 'MultipartInterrupted';
  }
}

/** Byte range of one part, 1-based. The last part holds whatever is left. */
export function partRange(
  partNumber: number,
  partSize: number,
  fileSize: number
): { start: number; end: number } {
  const start = (partNumber - 1) * partSize;
  return { start, end: Math.min(fileSize, start + partSize) };
}

export function partsStillToSend(partCount: number, uploaded: Iterable<number>): number[] {
  const held = new Set(uploaded);
  const out: number[] = [];
  for (let n = 1; n <= partCount; n += 1) if (!held.has(n)) out.push(n);
  return out;
}

export type UploadPartsOptions = {
  file: { size: number; slice: (start: number, end: number) => Blob };
  plan: MultipartPlan;
  put: PutPart;
  /** Ask which parts storage holds and get fresh addresses for the rest. */
  refresh: () => Promise<MultipartPlan>;
  /** Fraction of the file in storage, 0 to 1. Never goes backwards. */
  onProgress?: (fraction: number) => void;
  concurrency?: number;
  /** Sends of one part before the round gives up on it. */
  attempts?: number;
  /** Rounds of fresh addresses before the upload is called interrupted. */
  rounds?: number;
  sleep?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export async function uploadParts(options: UploadPartsOptions): Promise<void> {
  const { file, put, refresh } = options;
  const concurrency = Math.max(1, options.concurrency ?? 3);
  const attempts = Math.max(1, options.attempts ?? 3);
  const rounds = Math.max(1, options.rounds ?? 4);
  const sleep = options.sleep ?? wait;
  let plan = options.plan;

  const held = new Map<number, number>();
  const inFlight = new Map<number, number>();
  let reported = 0;
  const report = () => {
    if (!options.onProgress || file.size <= 0) return;
    let loaded = 0;
    held.forEach(size => (loaded += size));
    inFlight.forEach(size => (loaded += size));
    const fraction = Math.min(1, loaded / file.size);
    if (fraction > reported) {
      reported = fraction;
      options.onProgress(fraction);
    }
  };
  const absorb = (next: MultipartPlan) => {
    plan = next;
    (next.uploaded || []).forEach(part => held.set(part.part_number, part.size));
    report();
  };
  absorb(plan);

  for (let round = 0; round < rounds; round += 1) {
    const urls = new Map(plan.parts.map(part => [part.part_number, part.url]));
    const todo = partsStillToSend(plan.part_count, held.keys()).filter(n => urls.has(n));
    if (todo.length === 0 && partsStillToSend(plan.part_count, held.keys()).length === 0) return;

    let cursor = 0;
    const worker = async () => {
      while (cursor < todo.length) {
        const number = todo[cursor];
        cursor += 1;
        const { start, end } = partRange(number, plan.part_size, file.size);
        const body = file.slice(start, end);
        let sent = false;
        for (let attempt = 0; attempt < attempts && !sent; attempt += 1) {
          inFlight.set(number, 0);
          try {
            await put(urls.get(number) as string, body, loaded => {
              inFlight.set(number, Math.min(loaded, end - start));
              report();
            });
            sent = true;
          } catch {
            inFlight.delete(number);
            if (attempt + 1 < attempts) await sleep(500 * 2 ** attempt);
          }
        }
        inFlight.delete(number);
        // A part that did not go is left for the next round, with fresh addresses.
        if (sent) {
          held.set(number, end - start);
          report();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));

    if (partsStillToSend(plan.part_count, held.keys()).length === 0) return;
    // Addresses can expire mid-upload; ask what storage holds and carry on with new ones.
    try {
      absorb(await refresh());
    } catch {
      break;
    }
  }
  throw new MultipartInterrupted();
}

/** XHR so the browser reports bytes sent per part. */
export const putPartWithXhr: PutPart = (url, body, onProgress) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable) onProgress(event.loaded);
    });
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Part upload failed (${xhr.status})`));
    });
    xhr.addEventListener('error', () => reject(new Error('Part upload failed')));
    xhr.addEventListener('abort', () => reject(new Error('Part upload aborted')));
    xhr.open('PUT', url);
    xhr.send(body);
  });

// ---- resume memory ----------------------------------------------------------

const MEMORY_PREFIX = 'tensr.multipart.v1:';
const MEMORY_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

export type RememberedMultipart = {
  dataset_id: string;
  upload_id: string;
  s3_key: string;
  scope: string;
  saved_at: number;
};

type FileIdentity = { name: string; size: number; lastModified: number };

function memoryKey(file: FileIdentity, scope: string): string {
  return `${MEMORY_PREFIX}${scope}:${file.name}:${file.size}:${file.lastModified}`;
}

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function rememberMultipart(
  file: FileIdentity,
  scope: string,
  plan: Pick<MultipartPlan, 'dataset_id' | 'upload_id' | 's3_key'>,
  now = Date.now()
): void {
  const entry: RememberedMultipart = {
    dataset_id: plan.dataset_id,
    upload_id: plan.upload_id,
    s3_key: plan.s3_key,
    scope,
    saved_at: now,
  };
  try {
    store()?.setItem(memoryKey(file, scope), JSON.stringify(entry));
  } catch {
    // Storage full or blocked: the upload still works, it just cannot resume.
  }
}

export function recallMultipart(
  file: FileIdentity,
  scope: string,
  now = Date.now()
): RememberedMultipart | null {
  const storage = store();
  if (!storage) return null;
  const key = memoryKey(file, scope);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as Partial<RememberedMultipart>;
    if (
      !entry.dataset_id ||
      !entry.upload_id ||
      !entry.s3_key ||
      typeof entry.saved_at !== 'number' ||
      now - entry.saved_at > MEMORY_MAX_AGE_MS
    ) {
      storage.removeItem(key);
      return null;
    }
    return entry as RememberedMultipart;
  } catch {
    return null;
  }
}

export function forgetMultipart(file: FileIdentity, scope: string): void {
  try {
    store()?.removeItem(memoryKey(file, scope));
  } catch {
    // Nothing to forget.
  }
}
