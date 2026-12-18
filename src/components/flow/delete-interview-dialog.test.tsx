/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DeleteInterviewDialog } from './delete-interview-dialog';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const preview = {
  interview_id: 'iv-1',
  label: 'P05 · Tom',
  title: "Delete P05 · Tom's interview?",
  confirm_token: 'P05',
  remaining_count: 11,
  impact: [
    { label: 'Recording, transcript, translation', effect: 'deleted', tone: 'muted' },
    { label: '41 coded passages', effect: 'deleted', tone: 'muted' },
    { label: 'Quotes in 2 report pages', effect: 'removed', tone: 'warn' },
    { label: 'Counts and grid', effect: 'recounted on 11', tone: 'warn' },
    { label: 'Survey row R205871', effect: 'kept, unlinked', tone: 'muted' },
  ],
  warning:
    "This can't be undone. The audit log keeps a line saying it was deleted, with no content.",
};

describe('DeleteInterviewDialog (I13 / TEN-306 C22)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('loads impact rows and deletes only after the confirm token matches', async () => {
    flowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (String(init?.method || '').toUpperCase() === 'DELETE') {
        return { ok: true, deleted_id: 'iv-1', y: 11, interview_count: 11 };
      }
      return preview;
    });

    const onDeleted = jest.fn();
    const onOpenChange = jest.fn();
    render(
      <DeleteInterviewDialog
        open
        onOpenChange={onOpenChange}
        projectId="proj-1"
        interviewId="iv-1"
        onDeleted={onDeleted}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('delete-interview-impact')).toHaveTextContent('recounted on 11');
    });
    expect(screen.getByText(/Delete P05 · Tom/)).toBeInTheDocument();
    expect(screen.getByText(/kept, unlinked/)).toBeInTheDocument();

    const submit = screen.getByTestId('delete-interview-submit');
    expect(submit).not.toBeDisabled();

    fireEvent.click(submit);
    expect(await screen.findByText('Type P05 to confirm.')).toBeInTheDocument();
    expect(flowJson).not.toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/iv-1',
      expect.objectContaining({ method: 'DELETE' })
    );

    fireEvent.change(screen.getByTestId('delete-interview-confirm'), {
      target: { value: 'WRONG' },
    });
    fireEvent.click(submit);
    expect(screen.getByText('Type P05 to confirm.')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('delete-interview-confirm'), {
      target: { value: 'P05' },
    });

    fireEvent.click(submit);
    await waitFor(() => {
      expect(onDeleted).toHaveBeenCalledWith({
        ok: true,
        deleted_id: 'iv-1',
        y: 11,
        interview_count: 11,
      });
    });
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interviews/iv-1',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('opens above dialog layer and cancels without deleting', async () => {
    flowJson.mockResolvedValue(preview);
    const onDeleted = jest.fn();
    const onOpenChange = jest.fn();
    render(
      <DeleteInterviewDialog
        open
        onOpenChange={onOpenChange}
        projectId="proj-2"
        interviewId="iv-2"
        onDeleted={onDeleted}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('delete-interview-impact')).toHaveTextContent('recounted on 11');
    });
    const dialog = screen.getByTestId('delete-interview-dialog');
    // Dialog shell is z-50; delete content must sit above a z-200 overlay (CSS 220).
    expect(dialog.className).toContain('delete-interview-dialog');
    const css = require('fs').readFileSync(
      require('path').join(__dirname, 'delete-interview-dialog.css'),
      'utf8'
    ) as string;
    expect(css).toMatch(/z-index:\s*220/);

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).not.toBeDisabled();
    fireEvent.click(cancel);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('accepts a lowercase confirm token for a different interview label', async () => {
    flowJson.mockImplementation(async (_path: string, init?: { method?: string }) => {
      if (String(init?.method || '').toUpperCase() === 'DELETE') {
        return { ok: true, deleted_id: 'iv-9', y: 4, interview_count: 4 };
      }
      return {
        ...preview,
        interview_id: 'iv-9',
        label: 'Morgan',
        title: 'Delete Morgan interview?',
        confirm_token: 'MORGAN',
        remaining_count: 4,
        impact: [
          { label: 'Recording, transcript, translation', effect: 'deleted', tone: 'muted' },
          { label: 'Counts and grid', effect: 'recounted on 4', tone: 'warn' },
        ],
      };
    });
    const onDeleted = jest.fn();
    render(
      <DeleteInterviewDialog
        open
        onOpenChange={() => undefined}
        projectId="proj-3"
        interviewId="iv-9"
        onDeleted={onDeleted}
      />
    );
    await waitFor(() => {
      expect(screen.getByText(/recounted on 4/)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId('delete-interview-confirm'), {
      target: { value: 'morgan' },
    });
    fireEvent.click(screen.getByTestId('delete-interview-submit'));
    await waitFor(() => {
      expect(onDeleted).toHaveBeenCalledWith(expect.objectContaining({ deleted_id: 'iv-9', y: 4 }));
    });
  });
});
