import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TidyTablesDialog } from './tidy-tables-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function answer(total: number, nextOffset: number | null, extra: Record<string, unknown> = {}) {
  return {
    ok: true,
    n_tables: 1,
    n_tables_total: total,
    n_unchecked: nextOffset === null ? 0 : total - nextOffset,
    next_offset: nextOffset,
    n_pruned: 0,
    reason_counts: {},
    decisions: [],
    criteria: { mode: 'park' },
    ...extra,
  };
}

describe('TidyTablesDialog', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it.each([
    [3, [0, 1, 2]],
    [2, [0, 1]],
    [1, [0]],
  ])('checks %s tables in rounds and shows what it covered', async (total, rounds) => {
    rounds.forEach(round => {
      const last = round === total - 1;
      mockedFlowJson.mockResolvedValueOnce(
        answer(total, last ? null : round + 1, {
          n_pruned: 1,
          reason_counts: { not_significant: 1 },
          decisions: [{ id: `t${round}`, label: `Table ${round}`, action: 'park' }],
        }) as never
      );
    });
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);

    await waitFor(() =>
      expect(screen.getByText(`Checked every saved table on this project (${total}).`)).toBeTruthy()
    );
    expect(mockedFlowJson).toHaveBeenCalledTimes(total);
    const offsets = mockedFlowJson.mock.calls.map(
      ([, init]) => JSON.parse(String((init as RequestInit).body)).scan_offset ?? 0
    );
    expect(offsets).toEqual(rounds);
    expect(
      screen.getByRole('button', { name: `Park ${total} ${total === 1 ? 'table' : 'tables'}` })
    ).toBeTruthy();
  });

  it('shows the total and progress while it is still checking', async () => {
    let release: (value: never) => void = () => undefined;
    mockedFlowJson.mockResolvedValueOnce(answer(40, 12) as never).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          release = resolve as never;
        })
    );
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);

    await waitFor(() => expect(screen.getByText('Checking saved tables… 12 of 40')).toBeTruthy());
    expect(screen.getByText('40 tables')).toBeTruthy();
    release(answer(40, null) as never);
    await waitFor(() =>
      expect(screen.getByText('Checked every saved table on this project (40).')).toBeTruthy()
    );
  });

  it('keeps what it checked and says what it did not when a request fails', async () => {
    mockedFlowJson
      .mockResolvedValueOnce(answer(10, 4, { n_pruned: 1, reason_counts: { broken: 1 } }) as never)
      .mockRejectedValueOnce(new Error('Could not scan tables'));
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);

    await waitFor(() => expect(screen.getByText('Could not scan tables')).toBeTruthy());
    expect(
      screen.getByText('Checked 4 of 10 saved tables. 6 tables were not checked and left alone.')
    ).toBeTruthy();
  });

  it('applies to the tables it found, in the mode chosen, without scanning again', async () => {
    mockedFlowJson
      .mockResolvedValueOnce(
        answer(5, null, {
          n_pruned: 2,
          reason_counts: { small_base: 2 },
          decisions: [
            { id: 'a', label: 'A', action: 'park' },
            { id: 'b', label: 'B', action: 'park' },
          ],
        }) as never
      )
      .mockResolvedValueOnce(answer(2, null) as never);
    const onApplied = jest.fn();
    render(
      <TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} onApplied={onApplied} />
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Park 2 tables' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Hide from report' }));
    expect(mockedFlowJson).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide 2 tables' }));

    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    const body = JSON.parse(String((mockedFlowJson.mock.calls[1]![1] as RequestInit).body));
    expect(body.dry_run).toBe(false);
    expect(body.spec_ids).toEqual(['a', 'b']);
    expect(body.criteria.mode).toBe('hide');
  });
  it.each([
    [
      [
        {
          id: 'a',
          label: 'Spend by age',
          n_significant: 4,
          detail: '4 significant differences at 95%',
        },
      ],
    ],
    [
      [
        { id: 'a', label: 'Awareness by region', n_significant: 1 },
        { id: 'b', label: 'Usage by gender', n_significant: 7 },
      ],
    ],
  ])('lists the interesting tables by label with their count', async interesting => {
    mockedFlowJson.mockResolvedValueOnce(answer(5, null, { interesting }) as never);
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);

    const region = await screen.findByRole('region', { name: 'Interesting tables' });
    for (const item of interesting) {
      expect(region.textContent).toContain(item.label);
      expect(region.textContent).toContain(String(item.n_significant));
    }
    expect(screen.getByText('Worth a look: significant differences at 95%')).toBeTruthy();
  });

  it('shows the scan error and hides the zero counts when the first request fails', async () => {
    mockedFlowJson.mockRejectedValueOnce(new Error('Could not scan tables'));
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);
    await waitFor(() => expect(screen.getByText('Could not scan tables')).toBeTruthy());
    expect(screen.queryByText('0')).toBeNull();
  });

  it('shows no interesting tables section when none came back', async () => {
    mockedFlowJson.mockResolvedValueOnce(answer(3, null) as never);
    render(<TidyTablesDialog datasetId="ds" open onOpenChange={() => undefined} />);
    await waitFor(() =>
      expect(screen.getByText('Checked every saved table on this project (3).')).toBeTruthy()
    );
    expect(screen.queryByRole('region', { name: 'Interesting tables' })).toBeNull();
  });
});
