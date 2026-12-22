import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FindReplaceDialog } from './find-replace-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('FindReplaceDialog', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    mockedFlowJson.mockResolvedValue({
      ok: true,
      dry_run: true,
      n_matches: 1,
      matches: [
        {
          scope: 'variable_labels',
          path: 'column.label',
          before: 'Why did you give that satisfaction score?',
          column: 'sat_reason',
        },
      ],
    });
  });

  it('searches question labels for satisfaction when the dialog opens', async () => {
    render(<FindReplaceDialog datasetId="coffee" open onOpenChange={() => undefined} />);

    expect(screen.getByRole('button', { name: 'Question & answer labels' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'satisfaction' } });

    await waitFor(() => {
      expect(mockedFlowJson).toHaveBeenCalled();
    });

    const lastCall = mockedFlowJson.mock.calls.at(-1);
    const body = JSON.parse(String((lastCall?.[1] as { body?: string } | undefined)?.body || '{}'));
    expect(body.find).toBe('satisfaction');
    expect(body.scopes).toEqual(['report_text', 'table_labels', 'variable_labels']);
    expect(await screen.findByText(/Question label/)).toBeInTheDocument();
    expect(screen.getByText('1 match')).toBeInTheDocument();
  });
});
