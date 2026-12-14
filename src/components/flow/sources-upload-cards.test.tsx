/**
 * TEN-270: Sources → Upload file is the Paper artboard path. Drive the real
 * screen through uploadDatasetFile so progress, resume and the limit card show.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SourcesScreen } from './sources-screen';
import { UploadTooLargeError } from '@/lib/upload-dataset';

const uploadDatasetFile = jest.fn();
const push = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'tok',
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
}));

jest.mock('@/hooks/api/use-project-data', () => ({
  useProjectContextDocs: () => ({ isPending: false, data: [] }),
}));

jest.mock('@/lib/upload-dataset', () => {
  const actual = jest.requireActual('@/lib/upload-dataset') as Record<string, unknown>;
  return {
    ...actual,
    uploadDatasetFile: (...args: unknown[]) => uploadDatasetFile(...args),
    pendingUploadPrep: jest.fn(async () => null),
  };
});

// TEN-160 encoding sniff runs before the upload cards. Keep this suite on the
// progress / resume / limit path (jsdom File heads are unreliable when size is stubbed).
jest.mock('@/lib/text-encoding', () => ({
  readFileHead: jest.fn(async () => new Uint8Array([0x61, 0x2c, 0x62, 0x0a])),
  needsEncodingPicker: jest.fn(() => false),
  detectTextEncoding: jest.fn(() => 'utf-8'),
}));

const MB = 1024 * 1024;

function renderSources() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SourcesScreen
        project={{ id: 'proj-1', name: 'Brand tracker' } as never}
        datasets={[]}
        onChanged={() => undefined}
      />
    </QueryClientProvider>
  );
}

describe('SourcesScreen upload cards (TEN-270)', () => {
  beforeEach(() => {
    uploadDatasetFile.mockReset();
    push.mockReset();
  });

  it.each([
    {
      name: 'wave3_full.sav',
      size: 1200 * MB,
      pct: 5 + Math.round(0.34 * 85),
      note: /Uploading 1\.2 GB in parts/,
      phase: 'sending',
    },
    {
      name: 'mini.csv',
      size: 3 * MB,
      pct: 5 + Math.round(0.5 * 85),
      note: /Uploading 3 MB/,
      phase: 'sending',
    },
    {
      name: 'wide.zsav',
      size: 500 * MB,
      pct: 93,
      note: /few minutes/,
      phase: 'preparing',
    },
  ])('shows the progress card for $name', async ({ name, size, pct, note, phase }) => {
    let report: ((n: number, info?: { resumedFraction?: number }) => void) | undefined;
    uploadDatasetFile.mockImplementation(
      async (
        _file: File,
        _token: string,
        _scope: string,
        onProgress?: (n: number, info?: { resumedFraction?: number }) => void
      ) => {
        report = onProgress;
        await new Promise(() => undefined);
      }
    );

    renderSources();
    const file = new File([new Uint8Array(8)], name);
    Object.defineProperty(file, 'size', { value: size });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [file] } });

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(pct);
    });

    const card = await screen.findByLabelText(`Uploading ${name}`);
    expect(card).toHaveAttribute('data-phase', phase);
    expect(card.textContent).toMatch(note);
  });

  it('shows the resume card when the same file is chosen after a drop', async () => {
    let report: ((n: number, info?: { resumedFraction?: number }) => void) | undefined;
    uploadDatasetFile.mockImplementation(
      async (
        _file: File,
        _token: string,
        _scope: string,
        onProgress?: (n: number, info?: { resumedFraction?: number }) => void
      ) => {
        report = onProgress;
        await new Promise(() => undefined);
      }
    );

    renderSources();
    const file = new File([new Uint8Array(8)], 'wave3_full.sav');
    Object.defineProperty(file, 'size', { value: 1200 * MB });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [file] } });

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(5 + Math.round(0.58 * 85), { resumedFraction: 0.41 });
    });

    const card = await screen.findByLabelText('Uploading wave3_full.sav');
    expect(card).toHaveAttribute('data-phase', 'resumed');
    expect(card.textContent).toMatch(/Carrying on from where it stopped/);
    expect(card.textContent).toMatch(/41% was already saved/);
  });

  it.each([
    {
      name: 'wave3_full.sav',
      message:
        'This file is 1.4 GB. The free plan allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)',
      title: /wave3_full\.sav is too big for the free plan/,
    },
    {
      name: 'trial_panel.csv',
      message:
        'This file is 250 MB. Your trial allows files up to 100 MB. Zip the file, and upload that. [Upgrade](/settings/billing)',
      title: /trial_panel\.csv is too big for your trial/,
    },
    {
      name: 'paid_too_big.zsav',
      message: 'This file is 3 GB. Your plan allows files up to 2 GB.',
      title: /paid_too_big\.zsav is too big for your plan/,
    },
  ])('shows the limit card for $name', async ({ name, message, title }) => {
    uploadDatasetFile.mockRejectedValue(new UploadTooLargeError(message));
    renderSources();
    const file = new File([new Uint8Array(8)], name);
    Object.defineProperty(file, 'size', { value: 1400 * MB });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [file] } });

    const alert = await screen.findByRole('alert');
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    expect(alert.textContent).not.toMatch(/\[Upgrade\]/);
  });

  it.each([
    ['wave.sss', 'wave.asc'],
    ['spend.mdd', 'spend.ddf'],
    ['notes.SSS', 'notes.dat'],
  ])(
    'pairs a multi-file %s+%s pick into one zip before upload (TEN-158 C1)',
    async (structureName, answersName) => {
      uploadDatasetFile.mockResolvedValue({
        dataset_id: 'ds-paired',
        name: 'paired.zip',
        n_rows: 10,
        n_cols: 2,
      });
      renderSources();
      const structure = new File(['<sss/>'], structureName, { type: 'application/octet-stream' });
      const answers = new File(['11\n'], answersName, { type: 'application/octet-stream' });
      fireEvent.change(screen.getByLabelText('Upload file'), {
        target: { files: [structure, answers] },
      });

      await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
      const uploaded = uploadDatasetFile.mock.calls[0][0] as File;
      expect(uploaded.name).toMatch(/\.zip$/i);
      expect(uploaded.type).toBe('application/zip');
    }
  );

  function mountLiveFileList(input: HTMLInputElement, files: File[]) {
    let live = [...files];
    const list = {
      get length() {
        return live.length;
      },
      item(index: number) {
        return live[index] ?? null;
      },
      *[Symbol.iterator]() {
        yield* live;
      },
    } as FileList;
    Object.defineProperty(input, 'files', {
      configurable: true,
      get: () => list,
    });
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => (live.length ? 'C:\\fakepath\\chosen' : ''),
      set(next: string) {
        if (next === '') live = [];
      },
    });
  }

  it.each([
    ['brands.sss', 'brands.asc'],
    ['panel.mdd', 'panel.ddf'],
    ['wave.SSS', 'wave.dat'],
  ])(
    'copies a live FileList before clearing so %s+%s still uploads (TEN-158 C1)',
    async (structureName, answersName) => {
      uploadDatasetFile.mockResolvedValue({
        dataset_id: 'ds-live',
        name: 'paired.zip',
        n_rows: 12,
        n_cols: 4,
      });
      renderSources();
      const input = screen.getByLabelText('Upload file') as HTMLInputElement;
      mountLiveFileList(input, [
        new File(['<sss/>'], structureName, { type: 'application/octet-stream' }),
        new File(['11\n'], answersName, { type: 'application/octet-stream' }),
      ]);
      fireEvent.change(input);

      await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
      const uploaded = uploadDatasetFile.mock.calls[0][0] as File;
      expect(uploaded.name).toMatch(/\.zip$/i);
      expect(input.value).toBe('');
    }
  );
});
