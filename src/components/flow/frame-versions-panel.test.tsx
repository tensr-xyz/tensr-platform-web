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
});
