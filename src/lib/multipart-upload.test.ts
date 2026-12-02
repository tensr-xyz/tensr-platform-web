import {
  MultipartInterrupted,
  forgetMultipart,
  partRange,
  partsStillToSend,
  recallMultipart,
  rememberMultipart,
  uploadParts,
  type MultipartPlan,
  type PutPart,
} from './multipart-upload';

const noSleep = async () => {};

function fakeFile(size: number) {
  return {
    size,
    slice: (start: number, end: number) => ({ size: end - start, start, end }) as unknown as Blob,
  };
}

function planFor(size: number, partSize: number, held: number[] = []): MultipartPlan {
  const count = Math.max(1, Math.ceil(size / partSize));
  return {
    dataset_id: 'd1',
    s3_key: 'incoming/d1/a.sav',
    upload_id: 'u1',
    part_size: partSize,
    part_count: count,
    uploaded: held.map(n => {
      const { start, end } = partRange(n, partSize, size);
      return { part_number: n, size: end - start };
    }),
    parts: partsStillToSend(count, held).map(n => ({ part_number: n, url: `https://s3/${n}` })),
  };
}

/** Sends every byte of a part at once, and records what went where. */
function recordingPut(sent: Map<string, number>, failFirst: Record<string, number> = {}): PutPart {
  const failures = { ...failFirst };
  return async (url, body, onProgress) => {
    if (failures[url] && failures[url] > 0) {
      failures[url] -= 1;
      throw new Error('network');
    }
    onProgress(Math.floor(body.size / 2));
    onProgress(body.size);
    sent.set(url, (sent.get(url) || 0) + body.size);
  };
}

describe('partRange', () => {
  it.each([
    [1, 10, 25, 0, 10],
    [3, 10, 25, 20, 25],
    [2, 64, 64, 64, 64],
  ])('part %i of %i-byte parts in a %i-byte file', (n, partSize, size, start, end) => {
    expect(partRange(n, partSize, size)).toEqual({ start, end });
  });
});

describe('uploadParts', () => {
  it.each([
    [25, 10],
    [1, 10],
    [100, 10],
    [64 * 5 + 3, 64],
  ])('sends every byte of a %i-byte file in %i-byte parts, once', async (size, partSize) => {
    const sent = new Map<string, number>();
    const progress: number[] = [];
    await uploadParts({
      file: fakeFile(size),
      plan: planFor(size, partSize),
      put: recordingPut(sent),
      refresh: async () => {
        throw new Error('no refresh needed');
      },
      onProgress: f => progress.push(f),
      sleep: noSleep,
    });
    expect([...sent.values()].reduce((a, b) => a + b, 0)).toBe(size);
    expect(sent.size).toBe(Math.ceil(size / partSize));
    expect(progress.at(-1)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
  });

  it('sends only the parts storage does not hold when an upload resumes', async () => {
    const sent = new Map<string, number>();
    const progress: number[] = [];
    await uploadParts({
      file: fakeFile(50),
      plan: planFor(50, 10, [1, 2, 4]),
      put: recordingPut(sent),
      refresh: async () => planFor(50, 10, [1, 2, 4]),
      onProgress: f => progress.push(f),
      sleep: noSleep,
    });
    expect([...sent.keys()].sort()).toEqual(['https://s3/3', 'https://s3/5']);
    expect(progress[0]).toBeCloseTo(0.6);
    expect(progress.at(-1)).toBe(1);
  });

  it('sends a part again when it fails, without restarting the file', async () => {
    const sent = new Map<string, number>();
    await uploadParts({
      file: fakeFile(40),
      plan: planFor(40, 10),
      put: recordingPut(sent, { 'https://s3/2': 2 }),
      refresh: async () => {
        throw new Error('not needed');
      },
      attempts: 3,
      sleep: noSleep,
    });
    expect(sent.get('https://s3/2')).toBe(10);
    expect(sent.get('https://s3/1')).toBe(10);
    expect([...sent.values()].reduce((a, b) => a + b, 0)).toBe(40);
  });

  it('asks for fresh addresses when the old ones stop working', async () => {
    const sent = new Map<string, number>();
    let refreshed = 0;
    const put: PutPart = async (url, body, onProgress) => {
      if (url.includes('old')) throw new Error('expired');
      onProgress(body.size);
      sent.set(url, body.size);
    };
    const stale: MultipartPlan = {
      ...planFor(30, 10),
      parts: [1, 2, 3].map(n => ({ part_number: n, url: `https://s3/old/${n}` })),
    };
    await uploadParts({
      file: fakeFile(30),
      plan: stale,
      put,
      refresh: async () => {
        refreshed += 1;
        return {
          ...planFor(30, 10),
          parts: [1, 2, 3].map(n => ({ part_number: n, url: `https://s3/new/${n}` })),
        };
      },
      attempts: 1,
      sleep: noSleep,
    });
    expect(refreshed).toBe(1);
    expect([...sent.keys()].sort()).toEqual([
      'https://s3/new/1',
      'https://s3/new/2',
      'https://s3/new/3',
    ]);
  });

  it('says the upload was interrupted, and what to do, when parts keep failing', async () => {
    const put: PutPart = async () => {
      throw new Error('offline');
    };
    await expect(
      uploadParts({
        file: fakeFile(20),
        plan: planFor(20, 10),
        put,
        refresh: async () => planFor(20, 10),
        attempts: 2,
        rounds: 2,
        sleep: noSleep,
      })
    ).rejects.toThrow(MultipartInterrupted);
    await expect(
      uploadParts({
        file: fakeFile(20),
        plan: planFor(20, 10),
        put,
        refresh: async () => {
          throw new Error('gone');
        },
        attempts: 1,
        sleep: noSleep,
      })
    ).rejects.toThrow(/Choose the same file again/);
  });

  it('keeps no more parts in flight than the limit', async () => {
    let live = 0;
    let peak = 0;
    const put: PutPart = async (_url, body, onProgress) => {
      live += 1;
      peak = Math.max(peak, live);
      await new Promise(resolve => setTimeout(resolve, 2));
      onProgress(body.size);
      live -= 1;
    };
    await uploadParts({
      file: fakeFile(100),
      plan: planFor(100, 10),
      put,
      refresh: async () => planFor(100, 10),
      concurrency: 4,
      sleep: noSleep,
    });
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
  });
});

describe('resume memory', () => {
  const file = { name: 'wave.sav', size: 5_000, lastModified: 111 };
  const plan = { dataset_id: 'd1', upload_id: 'u1', s3_key: 'incoming/d1/wave.sav' };

  beforeEach(() => window.localStorage.clear());

  it('recalls the same file in the same scope and no other', () => {
    rememberMultipart(file, 'personal', plan);
    expect(recallMultipart(file, 'personal')?.upload_id).toBe('u1');
    expect(recallMultipart(file, 'team')).toBeNull();
    expect(recallMultipart({ ...file, size: 5_001 }, 'personal')).toBeNull();
    expect(recallMultipart({ ...file, lastModified: 112 }, 'personal')).toBeNull();
    expect(recallMultipart({ ...file, name: 'other.sav' }, 'personal')).toBeNull();
  });

  it('forgets on request and drops an entry that is too old', () => {
    rememberMultipart(file, 'team', plan, 1_000);
    expect(recallMultipart(file, 'team', 1_000 + 60_000)).not.toBeNull();
    expect(recallMultipart(file, 'team', 1_000 + 6 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(recallMultipart(file, 'team')).toBeNull();
    rememberMultipart(file, 'team', plan);
    forgetMultipart(file, 'team');
    expect(recallMultipart(file, 'team')).toBeNull();
  });

  it('ignores a damaged entry', () => {
    window.localStorage.setItem(
      `tensr.multipart.v1:personal:${file.name}:${file.size}:${file.lastModified}`,
      '{not json'
    );
    expect(recallMultipart(file, 'personal')).toBeNull();
  });
});
