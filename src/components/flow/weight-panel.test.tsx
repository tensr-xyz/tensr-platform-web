import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { WeightPanel } from './weight-modal';

const mockFlowJson = jest.fn();
jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => mockFlowJson(...args),
}));

function respond(
  stored: Record<string, Record<string, number>>,
  rakeReply: unknown,
  codes: [string, string] = ['1', '2']
) {
  mockFlowJson.mockImplementation(async (path: string) => {
    if (path.endsWith('/metadata')) {
      return {
        columns: [{ name: 'sex', label: 'Gender', value_labels: { '1': 'Male', '2': 'Female' } }],
        weight_columns: [],
        weight_vector: { needs_refresh: true, diagnostics: { targets: stored } },
      };
    }
    if (path.endsWith('/explore/column_frequencies')) {
      return {
        total_count: 100,
        frequencies: [
          { value: codes[0], count: 40, percentage: 0.4 },
          { value: codes[1], count: 60, percentage: 0.6 },
        ],
      };
    }
    return rakeReply;
  });
}

describe('weighting screen target boxes', () => {
  beforeEach(() => mockFlowJson.mockReset());

  it.each([
    ['second box typed first', [['Target percent sex 2', '50']]],
    [
      'both boxes in turn',
      [
        ['Target percent sex 1', '30'],
        ['Target percent sex 2', '70'],
      ],
    ],
    ['a decimal', [['Target percent sex 2', '12.5']]],
  ] as const)('keeps what was typed: %s', async (_name, typed) => {
    respond({ sex: { '1': 50 } }, { ok: true, cells: [] });
    render(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
    for (const [label, value] of typed) {
      const input = (await screen.findByLabelText(label)) as HTMLInputElement;
      await act(async () => {
        fireEvent.change(input, { target: { value } });
      });
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe(value);
    }
  });

  it.each([
    [['1.0', '2.0'], { '1': 30, '2': 70 }, '2.0', '70'],
    [['1', '2'], { '1.0': 30, '2.0': 70 }, '1', '30'],
    [['East', 'West'], { East: 25, West: 75 }, 'West', '75'],
  ] as const)(
    'fills saved targets into the boxes for codes %j',
    async (codes, stored, code, shown) => {
      respond(
        { sex: stored as Record<string, number> },
        { ok: true, cells: [] },
        codes as [string, string]
      );
      render(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
      const input = (await screen.findByLabelText(
        `Target percent sex ${code}`
      )) as HTMLInputElement;
      expect(input.value).toBe(shown);
    }
  );

  it.each([
    [{ '2': 497 }, 0, '497 in Female'],
    [{ '1': 3, '2': 10 }, 0, '10 in Female, 3 in Male'],
    [{}, 6, '6 blank'],
  ] as const)('says which rows have no target: %j', async (untargeted, missing, expected) => {
    respond(
      { sex: { '1': 50 } },
      {
        ok: false,
        needs_choice: true,
        audit: {
          affected_rows: 497,
          per_variable: [{ column: 'sex', missing_rows: missing, untargeted }],
        },
      }
    );
    render(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
    expect(
      await screen.findByText(`Gender: ${expected}`, {}, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('()');
  });

  it('shows the starting-weight note apart from the efficiency figure', async () => {
    respond(
      { sex: { '1': 50, '2': 50 } },
      {
        ok: true,
        cells: [],
        efficiency: 0.941,
        weight_base_note: 'This rake starts from equal weights of 1.',
      }
    );
    render(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
    const note = await screen.findByText(
      'This rake starts from equal weights of 1.',
      {},
      { timeout: 3000 }
    );
    expect(note.closest('strong')).toBeNull();
    expect(screen.getByText('Efficiency').parentElement?.textContent).not.toContain(
      'equal weights'
    );
  });
});
