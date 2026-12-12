import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CellCommentDock } from './cell-comment-dock';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn((url: string, init?: { method?: string; body?: string }) => {
    if (String(url).includes('/members')) {
      return Promise.resolve({ members: [{ user_id: 'u2', role: 'editor' }] });
    }
    if (String(url).includes('/users/')) {
      return Promise.resolve({ display_name: 'Reme Nicole', email: 'reme@example.com' });
    }
    if (init?.method === 'POST') {
      return Promise.resolve({ comment: { id: 'c1' }, mentions: [{ user_id: 'u2' }] });
    }
    return Promise.resolve({});
  }),
}));

describe('CellCommentDock', () => {
  it('posts a cell comment with an @mention from the picker', async () => {
    const onPosted = jest.fn();
    const onClose = jest.fn();
    render(
      <CellCommentDock
        projectId="p1"
        datasetId="d1"
        runId="run-1"
        anchorLabel="68.0% · Top 2 box · Scot. & Wales"
        onClose={onClose}
        onPosted={onPosted}
      />
    );
    expect(screen.getByText(/On 68.0%/)).toBeInTheDocument();
    const area = screen.getByPlaceholderText(/Write a comment/i);
    fireEvent.change(area, { target: { value: '@Re' } });
    fireEvent.select(area);
    await waitFor(() => expect(screen.getByText('Reme Nicole')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Reme Nicole'));
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
  });

  it('cancels without posting', () => {
    const onClose = jest.fn();
    render(
      <CellCommentDock
        projectId="p1"
        datasetId="d1"
        runId="run-1"
        anchorLabel="cell"
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows Can ask for asker roles in the mention list', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation((url: string) => {
      if (String(url).includes('/members')) {
        return Promise.resolve({ members: [{ user_id: 'u3', role: 'asker' }] });
      }
      if (String(url).includes('/users/')) {
        return Promise.resolve({ display_name: 'Natalie C.', email: 'n@example.com' });
      }
      return Promise.resolve({});
    });
    render(
      <CellCommentDock
        projectId="p1"
        datasetId="d1"
        runId="run-1"
        anchorLabel="cell"
        onClose={jest.fn()}
      />
    );
    const area = screen.getByPlaceholderText(/Write a comment/i);
    fireEvent.change(area, { target: { value: '@Na' } });
    await waitFor(() => expect(screen.getByText('Natalie C.')).toBeInTheDocument());
    expect(screen.getByText('Can ask')).toBeInTheDocument();
  });
});
