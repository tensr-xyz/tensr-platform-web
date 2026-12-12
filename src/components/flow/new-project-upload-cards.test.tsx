/**
 * TEN-270: New project is the path QA uses for a first upload. Progress, resume
 * and the plan-limit card must show there — not only on Sources.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NewProjectDialog } from './flow-shell';
import { UploadTooLargeError } from '@/lib/upload-dataset';

const push = jest.fn();
const uploadDatasetFile = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('@/hooks/api/use-auth', () => ({
  useAuth: () => ({ handleLogout: jest.fn() }),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'tok',
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('@/lib/upload-dataset', () => {
  const actual = jest.requireActual('@/lib/upload-dataset') as Record<string, unknown>;
  return {
    ...actual,
    uploadDatasetFile: (...args: unknown[]) => uploadDatasetFile(...args),
    rememberedDatasetId: () => null,
  };
});

jest.mock('@/components/flow/move-dataset', () => ({
  moveDatasetToProject: jest.fn(async () => undefined),
}));

const MB = 1024 * 1024;

async function openAddDataStep() {
  render(
    <NewProjectDialog
      open
      onOpenChange={() => undefined}
      folders={[]}
      datasets={[]}
      defaultFolder={null}
      onCreated={async () => undefined}
    />
  );
  expect(await screen.findByRole('heading', { name: 'New project' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Project name'), {
    target: { value: 'Brand tracker' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('heading', { name: 'Add data' })).toBeInTheDocument();
}

describe('NewProjectDialog upload cards (TEN-270)', () => {
  beforeEach(() => {
    push.mockReset();
    uploadDatasetFile.mockReset();
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === '/api/projects/start-options') {
        return Promise.resolve({
          blank: {
            kind: 'blank',
            title: 'Blank project',
            blurb: 'Upload data and start from scratch',
          },
          projects: [],
          templates: [],
        });
      }
      if (path === '/api/projects' && init?.method === 'POST') {
        return Promise.resolve({ project: { id: 'proj-1', name: 'Brand tracker' } });
      }
      if (path === '/api/projects/proj-1' && init?.method === 'PATCH') {
        return Promise.resolve({});
      }
      return Promise.resolve({});
    });
  });

  it.each([
    {
      name: 'panel_wave.sav',
      size: 1200 * MB,
      pct: 5 + Math.round(0.34 * 85),
      expectNote: /Uploading 1\.2 GB in parts/,
      expectSize: /\d+(\.\d)? MB of 1\.2 GB/,
    },
    {
      name: 'tracker.csv',
      size: 6 * MB,
      pct: 5 + Math.round(0.5 * 85),
      expectNote: /Uploading 6 MB/,
      expectSize: /\d+(\.\d)? MB of 6 MB/,
    },
    {
      name: 'igi_stress.zsav',
      size: 43 * MB,
      pct: 5 + Math.round(0.15 * 85),
      expectNote: /Uploading 43 MB in parts/,
      expectSize: /\d+(\.\d)? MB of 43 MB/,
    },
    {
      name: 'interviews.zsav',
      size: 220 * MB,
      pct: 5 + Math.round(0.1 * 85),
      expectNote: /in parts/,
      expectSize: /\d+ MB of 220 MB/,
    },
  ])(
    'shows the progress card with size line while $name goes up',
    async ({ name, size, pct, expectNote, expectSize }) => {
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

      await openAddDataStep();
      const chosen = new File([new Uint8Array(8)], name);
      Object.defineProperty(chosen, 'size', { value: size });
      fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [chosen] } });

      fireEvent.click(screen.getByRole('button', { name: 'Create and open' }));

      await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
      await act(async () => {
        report?.(pct);
      });

      const card = await screen.findByLabelText(`Uploading ${name}`);
      expect(card).toHaveAttribute('data-phase', 'sending');
      expect(card.textContent).toMatch(expectNote);
      expect(card.textContent).toMatch(expectSize);
      // The footer button may still say Uploading… N%; the card is the size/resume surface.
      expect(card.querySelector('.upload-card-bar')).toBeTruthy();
    }
  );

  it('says it is carrying on when the same file is chosen again after a drop', async () => {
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

    await openAddDataStep();
    const chosen = new File([new Uint8Array(8)], 'wave_full.sav');
    Object.defineProperty(chosen, 'size', { value: 900 * MB });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [chosen] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and open' }));

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(5 + Math.round(0.58 * 85), { resumedFraction: 0.41 });
    });

    const card = await screen.findByLabelText('Uploading wave_full.sav');
    expect(card).toHaveAttribute('data-phase', 'resumed');
    expect(card.textContent).toMatch(/Carrying on from where it stopped/);
    expect(card.textContent).toMatch(/41% was already saved/);
  });

  it.each([
    ['igi_stress.zsav', 43 * MB],
    ['panel.csv', 12 * MB],
    ['tracker.sav', 90 * MB],
  ])('shows Connection lost + Retry for a stalled %s upload', async (name, size) => {
    let report:
      | ((
          n: number,
          info?: { resumedFraction?: number; stalled?: boolean; onRetry?: () => void }
        ) => void)
      | undefined;
    const onRetry = jest.fn();
    uploadDatasetFile.mockImplementation(
      async (
        _file: File,
        _token: string,
        _scope: string,
        onProgress?: (
          n: number,
          info?: { resumedFraction?: number; stalled?: boolean; onRetry?: () => void }
        ) => void
      ) => {
        report = onProgress;
        await new Promise(() => undefined);
      }
    );

    await openAddDataStep();
    const chosen = new File([new Uint8Array(8)], name);
    Object.defineProperty(chosen, 'size', { value: size });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [chosen] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and open' }));

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(5 + Math.round(0.15 * 85), { stalled: true, onRetry });
    });

    const card = await screen.findByLabelText(`Uploading ${name}`);
    expect(card).toHaveAttribute('data-phase', 'stalled');
    expect(card.textContent).toMatch(/Connection lost, retrying/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('switches to Preparing after the last byte for a large file', async () => {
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

    await openAddDataStep();
    const chosen = new File([new Uint8Array(8)], 'big_panel.zsav');
    Object.defineProperty(chosen, 'size', { value: 700 * MB });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [chosen] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and open' }));

    await waitFor(() => expect(uploadDatasetFile).toHaveBeenCalled());
    await act(async () => {
      report?.(94);
    });

    const card = await screen.findByLabelText('Uploading big_panel.zsav');
    expect(card).toHaveAttribute('data-phase', 'preparing');
    expect(card.textContent).toMatch(/Preparing…/);
    expect(card.textContent).toMatch(/few minutes/);
  });

  it.each([
    {
      name: 'oversized.sav',
      message:
        'This file is 300 MB. The free plan allows files up to 100 MB. Save SPSS data as .zsav, or zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)',
      title: /oversized\.sav is too big for the free plan/,
    },
    {
      name: 'trial_wave.csv',
      message:
        'This file is 250 MB. Your trial allows files up to 100 MB. Zip the file, and upload that. Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)',
      title: /trial_wave\.csv is too big for your trial/,
    },
    {
      name: 'huge_panel.zsav',
      message:
        'This file is 3 GB. Your plan allows files up to 2 GB. Split the file or remove unused questions.',
      title: /huge_panel\.zsav is too big for your plan/,
    },
  ])('shows the limit card when $name is refused for size', async ({ name, message, title }) => {
    uploadDatasetFile.mockRejectedValue(new UploadTooLargeError(message));

    await openAddDataStep();
    const chosen = new File([new Uint8Array(8)], name);
    Object.defineProperty(chosen, 'size', { value: 300 * MB });
    fireEvent.change(screen.getByLabelText('Upload file'), { target: { files: [chosen] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create and open' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toBeInTheDocument();
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    // Markdown upgrade link is stripped into a button; raw "[Upgrade](…)" must not show.
    expect(alert.textContent).not.toMatch(/\[Upgrade\]/);
    expect(screen.queryByText(/^Uploading…/)).not.toBeInTheDocument();
  });
});
