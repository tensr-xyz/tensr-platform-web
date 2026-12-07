import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VersionHistoryDialog } from './version-history-dialog';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

const flowJson = jest.requireMock('@/lib/flow-api').flowJson as jest.Mock;

function mockHistory(revisions: Record<string, unknown>[], pages = 3) {
  flowJson.mockImplementation((path: string, init?: { method?: string }) => {
    if (path.endsWith('/report/revisions')) return Promise.resolve({ revisions });
    if (path.endsWith('/report/document')) {
      return Promise.resolve({ document: { pages: new Array(pages).fill({}) } });
    }
    if (path.endsWith('/restore') && init?.method === 'POST') return Promise.resolve({ ok: true });
    return Promise.resolve({});
  });
}

describe('VersionHistoryDialog', () => {
  beforeEach(() => flowJson.mockReset());

  it.each([
    [[{ id: 'r-1', summary: 'Edited report', n_pages: 4, created_at: '2026-11-01T10:00:00Z' }]],
    [
      [
        { id: 'r-9', summary: 'Pinned an output to the report', n_pages: 7 },
        { id: 'r-8', summary: 'Reshaped report', n_pages: 6 },
        { id: 'r-7', summary: 'Edited report', n_pages: 1 },
      ],
    ],
  ])('restores a chosen version after a confirm (%#)', async revisions => {
    mockHistory(revisions);
    const onRestored = jest.fn();
    render(
      <VersionHistoryDialog datasetId="ds1" open onOpenChange={jest.fn()} onRestored={onRestored} />
    );
    const last = revisions[revisions.length - 1];
    const restoreButtons = await screen.findAllByRole('button', { name: /^Restore / });
    fireEvent.click(restoreButtons[restoreButtons.length - 1]);
    expect(screen.getByText(/saved as a version first/i)).toBeInTheDocument();
    // Nothing is restored until the confirm.
    expect(flowJson.mock.calls.some(call => call[1]?.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Restore this version' }));
    await waitFor(() => expect(onRestored).toHaveBeenCalled());
    const post = flowJson.mock.calls.find(call => call[1]?.method === 'POST');
    expect(post[0]).toBe(`/datasets/ds1/report/revisions/${last.id}/restore`);
  });

  it('cancel backs out without restoring', async () => {
    mockHistory([{ id: 'r-1', summary: 'Edited report', n_pages: 2 }]);
    render(<VersionHistoryDialog datasetId="ds1" open onOpenChange={jest.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Restore / }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/saved as a version first/i)).not.toBeInTheDocument();
    expect(flowJson.mock.calls.some(call => call[1]?.method === 'POST')).toBe(false);
  });

  it('shows the live version and an empty note when nothing is archived', async () => {
    mockHistory([], 5);
    render(<VersionHistoryDialog datasetId="ds1" open onOpenChange={jest.fn()} />);
    expect(await screen.findByText(/No earlier versions yet/)).toBeInTheDocument();
    expect(screen.getByText('Current version')).toBeInTheDocument();
    expect(await screen.findByText('5 pages')).toBeInTheDocument();
  });

  it('collapses same-minute twin rows so Version history does not list them twice', async () => {
    mockHistory(
      [
        {
          id: 'r-new',
          summary: 'Edited report',
          n_pages: 19,
          created_at: '2026-12-04T15:21:40Z',
          created_by_name: 'oliverdarby99',
        },
        {
          id: 'r-twin',
          summary: 'Edited report',
          n_pages: 19,
          created_at: '2026-12-04T15:21:05Z',
          created_by_name: 'oliverdarby99',
        },
        {
          id: 'r-pin',
          summary: 'Pinned an output to the report',
          n_pages: 4,
          created_at: '2026-12-04T15:21:50Z',
        },
        {
          id: 'r-old',
          summary: 'Edited report',
          n_pages: 19,
          created_at: '2026-12-03T15:21:00Z',
        },
      ],
      9
    );
    render(<VersionHistoryDialog datasetId="ds1" open onOpenChange={jest.fn()} />);
    expect(await screen.findByText('Pinned an output to the report')).toBeInTheDocument();
    // Twin "Edited report · 19 pages · 15:21" rows collapse to one; the prior day stays.
    expect(screen.getAllByText('Edited report')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^Restore / })).toHaveLength(3);
  });
});
