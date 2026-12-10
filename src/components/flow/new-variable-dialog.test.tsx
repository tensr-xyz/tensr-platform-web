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

  it('combines first mention with other mentions from Answers', async () => {
    mockedFlowJson.mockResolvedValue({
      dataset_id: 'ds-mentions',
      created: [
        { name: 'mentioned_alpha', label: 'Alpha' },
        { name: 'mentioned_beta', label: 'Beta' },
      ],
    });
    const { onApplied } = open();
    fireEvent.click(screen.getByRole('button', { name: 'First with others' }));
    expect(
      screen.getByText(
        'First mention plus other mentions into one set of yes/no columns, matched by answer labels.'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    expect(screen.getByText('Pick two or more questions.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Weekly visits'));
    expect(screen.getByText('Mentions from Monthly spend, Weekly visits')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 variable' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(JSON.parse(mockedFlowJson.mock.calls[0][1]?.body as string)).toEqual({
      operation: 'combine_mentions',
      columns: ['v1', 'v2'],
    });
  });

  it('asks for a second question before combining categories by pattern', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Combine by pattern' }));
    expect(
      screen.getByText(
        'Merge categories that look the same on a second question (CHAID by pattern).'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    expect(
      screen.getByText('Pick a second question to base the combining on.')
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Based on')).toBeInTheDocument();
    expect(screen.getByLabelText('Combine mode')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add 1 variable' })).toBeDisabled();
  });

  it('shows Adding… progress while create-variables is in flight', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockedFlowJson.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    );
    open();
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 variable' }));
    expect(await screen.findByRole('button', { name: 'Adding…' })).toBeDisabled();
    expect(screen.getByText(/Adding variables… this can take a few seconds/)).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    finish({
      dataset_id: 'ds-busy',
      created: [{ name: 'v1_log', label: 'Log of Monthly spend' }],
    });
    await waitFor(() => expect(mockedFlowJson).toHaveBeenCalled());
  });

  it('rebases a multi-response set to the NET from Answers', async () => {
    mockedFlowJson.mockResolvedValue({
      dataset_id: 'ds-4',
      created: [
        { name: 'v1_rebased', label: 'Monthly spend (rebased to NET)' },
        { name: 'v2_rebased', label: 'Weekly visits (rebased to NET)' },
      ],
    });
    const { onApplied } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Rebase to NET' }));
    expect(
      screen.getByText(
        'Copies where respondents who picked nothing become missing, so the NET is 100%.'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Monthly spend'));
    expect(screen.getByRole('button', { name: 'Add 1 variable' })).toBeDisabled();
    expect(screen.getByText('Pick two or more questions.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Weekly visits'));
    expect(screen.getByText('Monthly spend (rebased to NET)')).toBeInTheDocument();
    expect(screen.getByText('Weekly visits (rebased to NET)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 variables' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(JSON.parse(mockedFlowJson.mock.calls[0][1]?.body as string)).toEqual({
      operation: 'rebase_to_net',
      columns: ['v1', 'v2'],
    });
    expect(onApplied).toHaveBeenCalledWith('ds-4', 'Added 2 new variables.');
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
