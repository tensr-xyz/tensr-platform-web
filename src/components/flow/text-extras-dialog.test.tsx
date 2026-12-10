import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TextExtrasDialog } from './text-extras-dialog';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const textColumns = [{ value: 'sat_reason', label: 'Why that score?' }];
const themeColumns = [{ value: 'themes', label: 'Themes' }];
const waveColumns = [{ value: 'wave', label: 'Wave' }];
const weightColumns = [{ value: 'wt', label: 'Design weight' }];

function renderDialog(extra?: Partial<React.ComponentProps<typeof TextExtrasDialog>>) {
  return render(
    <TextExtrasDialog
      datasetId="ds1"
      textColumns={textColumns}
      themeColumns={themeColumns}
      waveColumns={waveColumns}
      weightColumns={weightColumns}
      open
      onOpenChange={() => undefined}
      {...extra}
    />
  );
}

describe('TextExtrasDialog', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('shows keyword counts and phrases, and saves variables', async () => {
    flowJson.mockResolvedValue({
      keywords: [{ term: 'staff', n: 9 }],
      phrases: [
        { term: 'oat milk', n: 11 },
        { term: 'loyalty app', n: 7 },
      ],
      set_label: 'Items in Why that score?',
      derived_dataset_id: 'child',
      member_columns: ['a', 'b'],
    });
    renderDialog();
    fireEvent.click(screen.getByRole('radio', { name: /Keywords/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    expect(flowJson.mock.calls[0]?.[0]).toContain('/open-end/keywords');
    expect(JSON.parse(String(flowJson.mock.calls[0]?.[1]?.body)).save_as_variables).toBe(true);
    expect(await screen.findByText('oat milk (11)')).toBeInTheDocument();
    expect(screen.getByText('loyalty app (7)')).toBeInTheDocument();
    expect(screen.getByText(/Saved as Items in Why that score/)).toBeInTheDocument();
  });

  it('renders a wave table with labels, sig arrows and a line chart', async () => {
    flowJson.mockResolvedValue({
      waves: ['Wave 1', 'Wave 2'],
      rows: [
        {
          label: 'Loyalty app',
          cells: [
            { wave: 'Wave 1', percent: 20, sig: '' },
            { wave: 'Wave 2', percent: 35, sig: '↑' },
          ],
        },
      ],
      chart: {
        kind: 'line',
        series: [
          {
            label: 'Loyalty app',
            points: [
              { wave: 'Wave 1', percent: 20 },
              { wave: 'Wave 2', percent: 35 },
            ],
          },
        ],
      },
      stack_hint: 'Stack files first',
    });
    renderDialog();
    fireEvent.click(screen.getByRole('radio', { name: /Across waves/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(await screen.findByText('Loyalty app')).toBeInTheDocument();
    expect(screen.getByText('Wave 1')).toBeInTheDocument();
    expect(screen.getByText('35%')).toBeInTheDocument();
    expect(screen.getByLabelText('Significant change')).toHaveTextContent('↑');
    expect(screen.getByLabelText('Theme shares across waves')).toBeInTheDocument();
    expect(screen.getByText(/Stack files/)).toBeInTheDocument();
  });

  it('points to Stack files when no wave column exists', () => {
    renderDialog({ waveColumns: [] });
    fireEvent.click(screen.getByRole('radio', { name: /Across waves/i }));
    expect(screen.getByText(/Stack separate wave files/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });
});
