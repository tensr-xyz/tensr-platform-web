import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FrameVersionsPanel } from './frame-versions-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('FrameVersionsPanel (I9 / TEN-303 C13)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('shows locked in-use version and the add-later hint', async () => {
    flowJson.mockResolvedValue({
      versions: [
        {
          id: 'shared-v1',
          frame_key: 'shared',
          title: 'Frame Q22',
          version: 1,
          status: 'locked',
          in_use: true,
          locked_at: '2026-12-08T10:00:00Z',
          codes: [{ id: 'price', label: 'Price' }],
        },
      ],
      locked: {
        id: 'shared-v1',
        frame_key: 'shared',
        title: 'Frame Q22',
        version: 1,
        status: 'locked',
        in_use: true,
      },
      hint: 'New interviews added to a locked frame are coded with it. Nothing already coded moves until you apply a new version.',
    });

    render(<FrameVersionsPanel projectId="proj-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Frame Q22 · shared by survey and interviews/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: /v1 · locked, in use/i })).toBeInTheDocument();
    expect(screen.getByText(/Existing codes/i)).toBeInTheDocument();
    expect(screen.getByText(/^unchanged$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/New interviews added to a locked frame are coded with it/i)
    ).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith('/api/projects/proj-1/frame-versions');
  });

  it('lists draft and locked rows with labels, not code ids', async () => {
    flowJson.mockResolvedValue({
      versions: [
        {
          id: 'shared-v2',
          version: 2,
          status: 'draft',
          in_use: false,
          created_at: new Date().toISOString(),
          codes: [{ id: 'x_2.0', label: 'Bill clarity' }],
        },
        {
          id: 'shared-v1',
          version: 1,
          status: 'locked',
          in_use: true,
          locked_at: '2026-12-01T00:00:00Z',
        },
      ],
      locked: {
        id: 'shared-v1',
        title: 'Shared frame',
        version: 1,
        status: 'locked',
        in_use: true,
      },
    });

    render(<FrameVersionsPanel projectId="proj-2" />);

    await waitFor(() => {
      expect(screen.getByText(/v2 · draft/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/v1 · locked, in use/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/x_2\.0/)).not.toBeInTheDocument();
  });

  it('lock button runs onLock and refreshes after a real click', async () => {
    flowJson
      .mockResolvedValueOnce({
        versions: [],
        locked: null,
        hint: 'Lock a frame first.',
      })
      .mockResolvedValueOnce({ frames: [] })
      .mockResolvedValueOnce({
        versions: [
          {
            id: 'shared-v1',
            title: 'Shared frame',
            version: 1,
            status: 'locked',
            in_use: true,
          },
        ],
        locked: {
          id: 'shared-v1',
          title: 'Shared frame',
          version: 1,
          status: 'locked',
          in_use: true,
        },
      });

    const onLock = jest.fn().mockResolvedValue(undefined);
    render(<FrameVersionsPanel projectId="proj-3" onLock={onLock} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Lock frame/i })).toBeInTheDocument();
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /Lock frame/i }));
    fireEvent.click(screen.getByRole('button', { name: /Lock frame/i }));

    await waitFor(() => {
      expect(onLock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /v1 · locked, in use/i })).toBeInTheDocument();
    });
  });

  it('does not call the frame locked before a version is locked', async () => {
    flowJson.mockImplementation((path: string) => {
      if (String(path).includes('open-end-frames')) return Promise.resolve({ frames: [] });
      return Promise.resolve({ versions: [], locked: null, hint: 'Lock a frame first.' });
    });

    render(<FrameVersionsPanel projectId="proj-unlocked" />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /No locked frame yet/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/With this locked frame/i)).toBeNull();
    expect(
      screen.getByText(/not coded until you use Code with project frame/i)
    ).toBeInTheDocument();
  });

  it('empty state offers import, draft, and reuse to lock a shared frame', async () => {
    let lockedNow = false;
    const lockedPayload = {
      locked: {
        id: 'shared-v1',
        title: 'Shared frame',
        version: 1,
        status: 'locked',
        in_use: true,
      },
      versions: [
        {
          id: 'shared-v1',
          title: 'Shared frame',
          version: 1,
          status: 'locked',
          in_use: true,
        },
      ],
    };
    flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (String(path).includes('open-end-frames')) {
        return Promise.resolve({
          frames: [
            {
              dataset_id: 'ds-1',
              code_column: 'sat_reason_themes',
              label: 'Sat reason themes',
              code_count: 2,
              code_labels: ['Atmosphere / seating', 'Speed / queue'],
            },
          ],
        });
      }
      if (String(path).includes('lock-from') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as { mode?: string };
        expect(['import', 'draft_sample', 'reuse_open_end']).toContain(body.mode);
        lockedNow = true;
        return Promise.resolve(lockedPayload);
      }
      if (lockedNow) return Promise.resolve({ ...lockedPayload, hint: 'Locked.' });
      return Promise.resolve({ versions: [], locked: null, hint: 'Lock a frame first.' });
    });

    const onLocked = jest.fn();
    render(<FrameVersionsPanel projectId="proj-empty" onLocked={onLocked} />);

    await waitFor(() => {
      expect(screen.getByTestId('frame-lock-setup')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Import codeframe/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Draft and lock/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Draft codes for the shared frame/i), {
      target: {
        value: 'Codes: Atmosphere / seating; Speed / queue; Taste / consistency',
      },
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /Draft and lock/i }));
    fireEvent.click(screen.getByRole('button', { name: /Draft and lock/i }));

    await waitFor(() => {
      expect(onLocked).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /v1 · locked, in use/i })).toBeInTheDocument();
    });
  });
});
