import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NewVariableDialog } from './new-variable-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const questions = [
  { name: 'v1', label: 'Monthly spend', type: 'numeric' },
  { name: 'v2', label: 'Weekly visits', type: 'numeric' },
  { name: 'v3', label: 'Interview date', type: 'date' },
];

function open(onApplied = jest.fn(), onOpenChange = jest.fn()) {
  render(
    <NewVariableDialog
      datasetId="ds-1"
      questions={questions}
      open
      onOpenChange={onOpenChange}
      onApplied={onApplied}
    />
  );
  return { onApplied, onOpenChange };
}

describe('NewVariableDialog', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it('adds one variable for each picked question and names them by label', async () => {
    mockedFlowJson.mockResolvedValue({
      dataset_id: 'ds-2',
      created: [
        { name: 'v1_log', label: 'Log of Monthly spend' },
        { name: 'v2_log', label: 'Log of Weekly visits' },
      ],
    });
    const { onApplied, onOpenChange } = open();
    const add = screen.getByRole('button', { name: 'Add 0 variables' });
    expect(add).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    fireEvent.click(screen.getByLabelText('Weekly visits'));
    expect(screen.getByText('Log of Monthly spend')).toBeInTheDocument();
    expect(screen.queryByText(/v1/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 variables' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(JSON.parse(mockedFlowJson.mock.calls[0][1]?.body as string)).toEqual({
      operation: 'log',
      columns: ['v1', 'v2'],
    });
    expect(mockedFlowJson.mock.calls[0][0]).toBe('/datasets/ds-1/create-variables');
    expect(onApplied).toHaveBeenCalledWith('ds-2', 'Added 2 new variables.');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('asks for the numbers a tool needs before it can add', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Set to missing' }));
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    expect(screen.getByRole('button', { name: 'Add 1 variable' })).toBeDisabled();
    expect(screen.getByText('Enter a number to set above or below.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Above'), { target: { value: '500' } });
    expect(screen.getByRole('button', { name: 'Add 1 variable' })).toBeEnabled();
  });

  it('sends the top box size and a typed name', async () => {
    mockedFlowJson.mockResolvedValue({
      dataset_id: 'ds-3',
      created: [{ name: 'v1_top3', label: 'Satisfied' }],
    });
    const { onApplied } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Top box' }));
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    fireEvent.change(screen.getByLabelText('How many answers'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('New variable name'), {
      target: { value: 'Satisfied' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 variable' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(JSON.parse(mockedFlowJson.mock.calls[0][1]?.body as string)).toEqual({
      operation: 'top_k',
      columns: ['v1'],
      k: 3,
      label: 'Satisfied',
    });
    expect(onApplied).toHaveBeenCalledWith(
      'ds-3',
      'Added \u2018Satisfied\u2019 as a new variable.'
    );
  });

  it('lists only date questions for date tools and shows an error from the server', async () => {
    mockedFlowJson.mockRejectedValue(new Error('Time zone not recognised.'));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Add time' }));
    expect(screen.queryByLabelText('Monthly spend')).toBeNull();
    fireEvent.click(screen.getByLabelText('Interview date'));
    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Mars/Base' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 variable' }));
    expect(await screen.findByText('Time zone not recognised.')).toBeInTheDocument();
  });
});

describe('weights in the From list', () => {
  it('does not list weight columns or repeated columns', () => {
    render(
      <NewVariableDialog
        datasetId="ds-1"
        questions={[
          ...questions,
          { name: 'dw', label: 'Design weight', type: 'numeric', role: 'weight' } as never,
          { name: 'rw', label: 'Raked weight', type: 'numeric' },
          { name: 'rw', label: 'Raked weight', type: 'numeric' },
          { name: 'v1', label: 'Monthly spend', type: 'numeric' },
        ]}
        weightNames={['rw']}
        open
        onOpenChange={jest.fn()}
      />
    );
    expect(screen.queryByText('Design weight')).toBeNull();
    expect(screen.queryByText('Raked weight')).toBeNull();
    expect(screen.getAllByText('Monthly spend')).toHaveLength(1);
  });
});
