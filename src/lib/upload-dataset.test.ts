import {
  UploadTooLargeError,
  contentTypeForDatasetUpload,
  uploadDatasetFile,
  pendingUploadPrep,
  rememberedDatasetId,
  resolveUploadTarget,
  waitForFinishedUpload,
} from './upload-dataset';

describe('resolveUploadTarget', () => {
  it('uploads to the open team with its organisation id', () => {
    expect(resolveUploadTarget('workspace', 'prolific')).toEqual({
      scope: 'team',
      orgId: 'prolific',
    });
  });

  it('uploads to personal files from the personal workspace', () => {
    expect(resolveUploadTarget('workspace', 'PERSONAL_ACCOUNT')).toEqual({
      scope: 'personal',
      orgId: null,
    });
    expect(resolveUploadTarget('workspace', null)).toEqual({ scope: 'personal', orgId: null });
  });

  it('keeps an explicit personal upload personal while a team is open', () => {
    expect(resolveUploadTarget('personal', 'prolific')).toEqual({
      scope: 'personal',
      orgId: 'prolific',
    });
  });
});

describe('contentTypeForDatasetUpload', () => {
  it('uses the browser MIME type when present', () => {
    expect(contentTypeForDatasetUpload('text/csv')).toBe('text/csv');
  });

  it('falls back when CSV has an empty type so S3 presign and PUT match', () => {
    expect(contentTypeForDatasetUpload('')).toBe('application/octet-stream');
    expect(contentTypeForDatasetUpload(undefined)).toBe('application/octet-stream');
    expect(contentTypeForDatasetUpload('   ')).toBe('application/octet-stream');
  });
});

describe('waitForFinishedUpload', () => {
  const messages = [
    'This file has more rows than the plan allows.',
    'The sheet could not be read.',
    'That file is empty.',
    'The columns could not be named.',
    'Storage did not accept the file.',
    'The archive is incomplete.',
    'A required field is missing.',
    'The table has no rows.',
    'The encoding could not be read.',
    'The workbook has no sheets.',
    'The header row is blank.',
    'The file is still locked.',
  ];

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('polls the finish status and returns the file id when it is ready', async () => {
    const urls: string[] = [];
    jest.spyOn(global, 'fetch').mockImplementation(async input => {
      const url = String(input);
      urls.push(url);
      const status = urls.length < 3 ? 'running' : 'ready';
      return { ok: true, json: async () => ({ status }) } as Response;
    });
    const result = await waitForFinishedUpload('file-9', 'token', {}, undefined, 5, 0);
    expect(result).toEqual({ dataset_id: 'file-9' });
    expect(urls.every(url => url.includes('/datasets/file-9/upload-status'))).toBe(true);
  });

  it.each([
    [{ prep: { questions: 4 } }, { prep: { questions: 4 } }],
    [
      { import_note: { headline: 'Read 2 tables.' } },
      { import_note: { headline: 'Read 2 tables.' } },
    ],
    [
      { prep: { questions: 1 }, import_note: { headline: 'Read 9 responses.' } },
      { prep: { questions: 1 }, import_note: { headline: 'Read 9 responses.' } },
    ],
  ])('carries what the finish stored with the ready file (%#)', async (stored, expected) => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(
        async () => ({ ok: true, json: async () => ({ status: 'ready', ...stored }) }) as Response
      );
    await expect(waitForFinishedUpload('file-3', 'token', {}, undefined, 2, 0)).resolves.toEqual({
      dataset_id: 'file-3',
      ...expected,
    });
  });

  it.each(messages)('shows the job message when the finish failed: %s', async message => {
    const urls: string[] = [];
    jest.spyOn(global, 'fetch').mockImplementation(async input => {
      urls.push(String(input));
      return { ok: true, json: async () => ({ status: 'failed', message }) } as Response;
    });
    await expect(waitForFinishedUpload('file-9', 'token', {}, undefined, 3, 0)).rejects.toThrow(
      message
    );
    expect(urls.every(url => url.includes('/upload-status'))).toBe(true);
  });
});

describe('pendingUploadPrep', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps asking while finish is still writing the proposal', async () => {
    const urls: string[] = [];
    jest.spyOn(global, 'fetch').mockImplementation(async input => {
      urls.push(String(input));
      if (urls.length < 3) {
        return { ok: true, json: async () => ({ status: 'running' }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          status: 'ready',
          prep: { weight: 'w', weight_label: 'Weight', variable_sets: [{ label: 'Heard of' }] },
        }),
      } as Response;
    });
    const prep = await pendingUploadPrep('file-9', 'token', 5, 0);
    expect(prep).toEqual({
      weight: 'w',
      weight_label: 'Weight',
      variable_sets: [{ label: 'Heard of' }],
    });
    expect(urls).toHaveLength(3);
  });

  it('returns null when the file is ready with no pending proposal', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ready' }),
    } as Response);
    await expect(pendingUploadPrep('file-9', 'token', 2, 0)).resolves.toBeNull();
  });
});

describe('rememberedDatasetId', () => {
  const files = [
    { name: 'cars_EN.sav', size: 38112, lastModified: 11 },
    { name: 'cars_EN.sav', size: 38112, lastModified: 12 },
    { name: 'cars_EN.csv', size: 22040, lastModified: 13 },
    { name: 'cars_EN.csv', size: 22041, lastModified: 13 },
    { name: 'harbour_wave.csv', size: 8044, lastModified: 21 },
    { name: 'harbour_wave.csv', size: 8044, lastModified: 22 },
    { name: 'harbour_wave.sav', size: 19002, lastModified: 23 },
    { name: 'till_receipts.csv', size: 440, lastModified: 31 },
    { name: 'till_receipts.csv', size: 441, lastModified: 31 },
    { name: 'clinic_notes.sav', size: 9901, lastModified: 41 },
    { name: 'clinic_notes.csv', size: 9901, lastModified: 41 },
    { name: 'lane_counts.parquet', size: 1200, lastModified: 51 },
  ];

  it.each(files)('reuses the dataset for the same file %s', file => {
    expect(
      rememberedDatasetId({ ...file, datasetId: `kept-${file.name}-${file.size}` }, file)
    ).toBe(`kept-${file.name}-${file.size}`);
  });

  it('uploads again when the file bytes changed', () => {
    const [first, second] = files;
    expect(rememberedDatasetId({ ...first, datasetId: 'kept-first' }, second)).toBeNull();
  });
});

describe('uploadDatasetFile in parts', () => {
  const MB = 1024 * 1024;
  const realFetch = global.fetch;

  function bigFile(name: string, size: number) {
    const file = new File(['x'], name, { type: 'application/octet-stream', lastModified: 42 });
    Object.defineProperty(file, 'size', { value: size });
    return file;
  }

  function route(handlers: Record<string, (body: Record<string, unknown>) => Response>) {
    const calls: { path: string; body: Record<string, unknown> }[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
        .replace(/^.*\/datasets/, '/datasets')
        .split('?')[0];
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push({ path, body });
      const key = Object.keys(handlers).find(k => path.endsWith(k));
      if (!key) throw new Error(`unexpected ${path}`);
      return handlers[key](body);
    }) as unknown as typeof fetch;
    return calls;
  }

  const json = (body: unknown, status = 200) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => JSON.stringify(body),
    }) as unknown as Response;

  const PART = 8 * MB;
  const partPlan = (count: number, held: number[] = []) => ({
    mode: 's3_multipart',
    dataset_id: 'd9',
    s3_key: 'incoming/d9/wave.sav',
    upload_id: 'u9',
    part_size: PART,
    part_count: count,
    uploaded: held.map(n => ({ part_number: n, size: PART })),
    parts: Array.from({ length: count }, (_, i) => i + 1)
      .filter(n => !held.includes(n))
      .map(n => ({ part_number: n, url: `https://s3/p${n}` })),
  });

  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    global.fetch = realFetch;
  });

  it.each([
    ['stress.zsav', 43 * MB, 6],
    ['wave.sav', 130 * MB, 17],
    ['big wave.csv', 700 * MB, 88],
    ['x.zsav', 2048 * MB, 256],
  ])(
    'declares the size, sends %s in parts, and joins them on finish',
    async (name, size, count) => {
      const calls = route({
        '/upload-url': () => json(partPlan(count)),
        '/complete-upload': () => json({ dataset_id: 'd9', n_rows: 5 }),
      });
      const urls: string[] = [];
      const progress: number[] = [];
      const result = await uploadDatasetFile(
        bigFile(name, size),
        'tok',
        'personal',
        pct => progress.push(pct),
        undefined,
        async (url, body, onProgress) => {
          urls.push(url);
          onProgress(body.size);
        }
      );
      expect(result.dataset_id).toBe('d9');
      expect(calls[0].body).toMatchObject({ filename: name, size });
      expect(urls).toHaveLength(count);
      const finish = calls.find(c => c.path.endsWith('/complete-upload'));
      expect(finish?.body).toMatchObject({ upload_id: 'u9', part_count: count });
      expect(progress.at(-1)).toBe(100);
      expect(window.localStorage.length).toBe(0);
    }
  );

  it('picks an interrupted upload up from the parts storage holds', async () => {
    let attempt = 0;
    const calls = route({
      '/upload-url': () => json(partPlan(4)),
      '/multipart/resume': () => json(partPlan(4, attempt === 0 ? [] : [1, 2, 3])),
      '/complete-upload': () => json({ dataset_id: 'd9' }),
    });
    const file = bigFile('wave.sav', 4 * PART);
    const failing = async (url: string, body: Blob, onProgress: (n: number) => void) => {
      if (!url.endsWith('p4')) {
        onProgress(body.size);
        return;
      }
      throw new Error('connection dropped');
    };
    await expect(
      uploadDatasetFile(file, 'tok', 'personal', undefined, undefined, failing)
    ).rejects.toThrow(/continue where it stopped/);
    expect(window.localStorage.length).toBe(1);

    attempt = 1;
    const sent: string[] = [];
    const result = await uploadDatasetFile(
      file,
      'tok',
      'personal',
      undefined,
      undefined,
      async (url, body, onProgress) => {
        sent.push(url);
        onProgress(body.size);
      }
    );
    expect(result.dataset_id).toBe('d9');
    expect(sent).toEqual(['https://s3/p4']);
    expect(calls.filter(c => c.path.endsWith('/upload-url'))).toHaveLength(1);
    expect(window.localStorage.length).toBe(0);
  });

  it('starts again when the remembered upload has expired', async () => {
    const calls = route({
      '/multipart/resume': () => json({ detail: 'gone' }, 404),
      '/upload-url': () => json(partPlan(2)),
      '/complete-upload': () => json({ dataset_id: 'd9' }),
    });
    const file = bigFile('wave.sav', 100 * MB);
    window.localStorage.setItem(
      'tensr.multipart.v1:personal:wave.sav:' + 100 * MB + ':42',
      JSON.stringify({
        dataset_id: 'old',
        upload_id: 'stale',
        s3_key: 'incoming/old/wave.sav',
        scope: 'personal',
        saved_at: Date.now(),
      })
    );
    const sent: string[] = [];
    await uploadDatasetFile(
      file,
      'tok',
      'personal',
      undefined,
      undefined,
      async (url, body, onProgress) => {
        sent.push(url);
        onProgress(body.size);
      }
    );
    expect(calls.map(c => c.path.split('/').pop())).toEqual([
      'resume',
      'upload-url',
      'complete-upload',
    ]);
    expect(sent).toHaveLength(2);
  });

  it('shows the plan limit message from the server and sends nothing', async () => {
    route({
      '/upload-url': () =>
        json(
          {
            detail: {
              error: 'file_too_large',
              message:
                'This file is 300 MB. The free plan allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)',
            },
          },
          413
        ),
    });
    const put = jest.fn();
    await expect(
      uploadDatasetFile(bigFile('wave.sav', 300 * MB), 'tok', 'personal', undefined, undefined, put)
    ).rejects.toThrow(/free plan allows files up to 100 MB.*\.zsav.*zip/);
    expect(put).not.toHaveBeenCalled();
  });

  it('refuses a 150 MB file on the free plan before upload-url is called', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    await expect(
      uploadDatasetFile(
        bigFile('wave.sav', 150 * MB),
        'tok',
        'personal',
        undefined,
        undefined,
        undefined,
        { plan_code: 'trial', max_upload_bytes: 100 * MB }
      )
    ).rejects.toThrow(/150 MB.*100 MB/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['/upload-url', 'free plan'],
    ['/complete-upload', 'your plan'],
  ])('a size refusal from %s is raised as a limit error for the card', async (route413, plan) => {
    const refusal = () =>
      json(
        {
          detail: {
            error: 'file_too_large',
            message: `This file is 300 MB. The ${plan} allows files up to 100 MB.`,
          },
        },
        413
      );
    route({
      '/upload-url': route413 === '/upload-url' ? refusal : () => json(partPlan(2)),
      '/complete-upload': refusal,
    });
    const put = async (_url: string, body: Blob, onProgress: (n: number) => void) =>
      onProgress(body.size);
    const error = await uploadDatasetFile(
      bigFile('wave.sav', 128 * MB),
      'tok',
      'personal',
      undefined,
      undefined,
      put
    ).catch(e => e);
    expect(error).toBeInstanceOf(UploadTooLargeError);
    expect(error.message).toContain(`${plan} allows files up to 100 MB`);
  });

  it('does not call another 413 a limit error', async () => {
    route({ '/upload-url': () => json({ detail: 'Request too large' }, 413) });
    const error = await uploadDatasetFile(bigFile('wave.sav', 300 * MB), 'tok', 'personal').catch(
      e => e
    );
    expect(error).not.toBeInstanceOf(UploadTooLargeError);
  });

  it.each([
    [4, [1, 2], 0.5],
    [5, [1], 0.2],
    [3, [], undefined],
  ])(
    'reports the share already saved when %d parts have %j held',
    async (count, held, fraction) => {
      route({
        '/upload-url': () => json(partPlan(count, held)),
        '/complete-upload': () => json({ dataset_id: 'd9' }),
      });
      const infos: (number | undefined)[] = [];
      await uploadDatasetFile(
        bigFile('wave.sav', count * PART),
        'tok',
        'personal',
        (_pct, info) => infos.push(info?.resumedFraction),
        undefined,
        async (_url, body, onProgress) => onProgress(body.size)
      );
      const seen = infos.filter(value => value !== undefined)[0];
      if (fraction === undefined) expect(seen).toBeUndefined();
      else expect(seen).toBeCloseTo(fraction, 5);
    }
  );
});
