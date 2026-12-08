/**
 * TEN-270: Datasets → Upload file must show the same progress / resume / limit
 * cards as Sources and New project — any upload entry, not one screen only.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DatasetsScreen } from './datasets-screen';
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

jest.mock('@/lib/upload-dataset', () => {
  const actual = jest.requireActual('@/lib/upload-dataset') as Record<string, unknown>;
  return {
    ...actual,
    uploadDatasetFile: (...args: unknown[]) => uploadDatasetFile(...args),
  };
});

const MB = 1024 * 1024;

function renderReady() {
  return render(
    <DatasetsScreen phase="ready" datasets={[]} projects={[]} onChanged={async () => undefined} />
  );
}

function choose(file: File) {
  fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [file] } });
}

describe('DatasetsScreen upload cards (TEN-270)', () => {
  beforeEach(() => {
    uploadDatasetFile.mockReset();
    push.mockReset();
  });

  it.each([
    {
      name: 'brand_wave.sav',
      size: 400 * MB,
      pct: 5 + Math.round(0.25 * 85),
      note: /in parts/,
      phase: 'sending',
    },
    {
      name: 'open_ends.csv',
      size: 4 * MB,
      pct: 5 + Math.round(0.8 * 85),
      note: /Uploading 4 MB/,
      phase: 'sending',
    },
    {
      name: 'panel.zsav',
      size: 150 * MB,
      pct: 94,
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

    renderReady();
    const file = new File([new Uint8Array(8)], name);
    Object.defineProperty(file, 'size', { value: size });
    choose(file);

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(pct);
    });

    const card = await screen.findByLabelText(`Uploading ${name}`);
    expect(card).toHaveAttribute('data-phase', phase);
    expect(card.textContent).toMatch(note);
  });

  it('shows the resume note when parts were already held', async () => {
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

    renderReady();
    const file = new File([new Uint8Array(8)], 'resume_me.sav');
    Object.defineProperty(file, 'size', { value: 800 * MB });
    choose(file);

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(5 + Math.round(0.6 * 85), { resumedFraction: 0.33 });
    });

    const card = await screen.findByLabelText('Uploading resume_me.sav');
    expect(card).toHaveAttribute('data-phase', 'resumed');
    expect(card.textContent).toMatch(/33% was already saved/);
  });

  it.each([
    {
      name: 'too_big.sav',
      message:
        'This file is 400 MB. The free plan allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)',
      title: /too_big\.sav is too big for the free plan/,
    },
    {
      name: 'trial.csv',
      message:
        'This file is 180 MB. Your trial allows files up to 100 MB. Zip the file, and upload that. [Upgrade](/settings/billing)',
      title: /trial\.csv is too big for your trial/,
    },
    {
      name: 'paid_cap.zsav',
      message: 'This file is 3 GB. Your plan allows files up to 2 GB.',
      title: /paid_cap\.zsav is too big for your plan/,
    },
  ])('shows the limit card for $name', async ({ name, message, title }) => {
    uploadDatasetFile.mockRejectedValue(new UploadTooLargeError(message));
    renderReady();
    const file = new File([new Uint8Array(8)], name);
    Object.defineProperty(file, 'size', { value: 400 * MB });
    choose(file);

    const alert = await screen.findByRole('alert');
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    expect(alert.textContent).not.toMatch(/\[Upgrade\]/);
  });
});
