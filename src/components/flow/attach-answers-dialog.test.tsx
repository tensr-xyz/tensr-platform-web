import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AttachAnswersDialog } from './attach-answers-dialog';

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'token',
}));

jest.mock('@/lib/attach-answers', () => {
  const actual = jest.requireActual('@/lib/attach-answers');
  return {
    ...actual,
    attachAnswersToDataset: jest.fn(async () => ({
      dataset_id: 'child-1',
      parent_dataset_id: 'ds-1',
      n_rows: 3,
      n_cols: 2,
      import_note: {
        kind: 'data',
        headline: 'Read 3 responses and 2 questions from your file.',
        came_across: [],
        not_included: [],
      },
    })),
    fileToBase64: jest.fn(async () => 'YQ=='),
  };
});

describe('AttachAnswersDialog', () => {
  it('attaches a dropped answers file and reports the new version', async () => {
    const onAttached = jest.fn();
    const { attachAnswersToDataset } = jest.requireMock('@/lib/attach-answers') as {
      attachAnswersToDataset: jest.Mock;
    };
    render(
      <AttachAnswersDialog
        open
        datasetId="ds-1"
        structureFileName="brand_tracker_w3.sss"
        questionCount={18}
        onClose={jest.fn()}
        onAttached={onAttached}
      />
    );
    expect(screen.getByText(/Your Triple-S file needs the answers/i)).toBeInTheDocument();
    expect(screen.getByText(/18 questions/i)).toBeInTheDocument();

    const input = screen.getByLabelText('Answers file') as HTMLInputElement;
    const file = new File(['11\n52\n'], 'brand_tracker_w3.asc', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByText('Ready')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Attach answers' }));
    await waitFor(() => expect(onAttached).toHaveBeenCalled());
    expect(attachAnswersToDataset).toHaveBeenCalledWith(
      'ds-1',
      expect.objectContaining({ name: 'brand_tracker_w3.asc' }),
      'YQ==',
      'token'
    );
  });

  it('refuses a non-answers file and keeps Attach disabled', () => {
    render(
      <AttachAnswersDialog
        open
        datasetId="ds-1"
        structureFileName="wave.sss"
        onClose={jest.fn()}
        onAttached={jest.fn()}
      />
    );
    const input = screen.getByLabelText('Answers file') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'wave.sav', { type: 'application/octet-stream' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/asc/i);
    expect(screen.getByRole('button', { name: 'Attach answers' })).toBeDisabled();
  });
});
