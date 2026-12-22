import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { groupingColumns, WeightPanel } from './weight-modal';

/** A fresh query cache per render, so one test's file columns never reach the next. */
function renderPanel(panel: React.ReactElement) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}>{panel}</QueryClientProvider>);
}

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
  beforeEach(() => {
    mockFlowJson.mockReset();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
  });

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
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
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
      renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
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
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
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
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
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

  it.each([
    [
      'the API note, once a preview ran',
      'Starts from equal weights; your existing weight stays as it is.',
    ],
    ['a note about a named start weight', 'This rake starts from the weight column you named.'],
    ['a design-weight note', 'Used the previous weight as the design weight.'],
  ] as const)('shows the starting-weight message once: %s', async (_name, note) => {
    respond({ sex: { '1': 50, '2': 50 } }, { ok: true, cells: [], weight_base_note: note });
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
    await screen.findByText(note, {}, { timeout: 3000 });
    expect(screen.getAllByText(note)).toHaveLength(1);
    expect(document.body.textContent).not.toContain('Saved as a new weight');
  });

  it('shows the unweighted share from the row counts, not the active weight', async () => {
    mockFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/metadata')) {
        return {
          columns: [
            {
              name: 'region',
              label: 'Region',
              type: 'categorical',
              n_unique: 5,
              value_labels: {
                '1': 'North',
                '2': 'Midlands',
                '3': 'South',
                '4': 'London',
                '5': 'Scotland',
              },
            },
          ],
          weight_columns: ['weight'],
          active_weight_column: 'weight',
        };
      }
      if (path.endsWith('/explore/column_frequencies')) {
        return {
          total_count: 800,
          weight_column: 'weight',
          frequencies: [
            { value: '1', count: 154, percentage: 0.2 },
            { value: '2', count: 131, percentage: 0.2 },
            { value: '3', count: 163, percentage: 0.2 },
            { value: '4', count: 249, percentage: 0.2 },
            { value: '5', count: 103, percentage: 0.2 },
          ],
        };
      }
      return { ok: true, cells: [] };
    });
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('combobox', { name: 'Add target column' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Region', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const north = await screen.findByText('North');
    const row = north.closest('.weight-row');
    expect(row?.textContent).toContain('19.3%');
    expect(row?.textContent).not.toContain('20.0%');
  });

  it('keeps Save off until a target is set', async () => {
    mockFlowJson.mockImplementation(async (path: string) =>
      path.endsWith('/metadata') ? { columns: [], weight_columns: [] } : { ok: true, cells: [] }
    );
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} />);
    const save = await screen.findByRole('button', { name: 'Save as new weight' });
    expect(save).toBeDisabled();
  });

  it('leaves Combine with no weight selected, including a weight from another file', async () => {
    mockFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/metadata')) {
        return {
          columns: [
            { name: 'design_weight', label: 'Design weight', column_kind: 'weight' },
            {
              name: 'weight_2',
              label: 'Weight from another file',
              column_kind: 'weight',
              producing_operation: 'linked_file_weight',
            },
          ],
          weight_columns: ['design_weight', 'weight_2'],
          active_weight_column: 'weight_2',
        };
      }
      return { ok: true, cells: [] };
    });
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} />);
    const combineTab = await screen.findByRole('tab', { name: 'Combine weights' });
    fireEvent.mouseDown(combineTab);
    fireEvent.click(combineTab);
    const other = await screen.findByRole('button', { name: 'Weight from another file' });
    expect(other).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Design weight' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: 'Save as new weight' })).toBeDisabled();
  });

  it('says the existing weight stays as it is before any preview', async () => {
    mockFlowJson.mockImplementation(async (path: string) =>
      path.endsWith('/metadata') ? { columns: [], weight_columns: [] } : { ok: true, cells: [] }
    );
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} />);
    expect(
      await screen.findByText('Starts from equal weights; your existing weight stays as it is.')
    ).toBeInTheDocument();
  });
});

describe('each group raked on its own', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  it.each([
    [
      'Wave',
      [
        { level: 'w1', label: 'Wave 1', n: 412, effective_base: 377.4, efficiency: 0.915 },
        { level: 'w2', label: 'Wave 2', n: 388, effective_base: 352.2, efficiency: 0.907 },
      ],
      ['Wave 1', '412', '377', '91.5%'],
    ],
    [
      'Wave',
      [{ level: 'a', label: 'North', n: 1500, effective_base: 1200, efficiency: 0.8 }],
      ['North', '1,500', '1,200', '80.0%'],
    ],
    [
      'Wave',
      [{ level: 'x', label: 'Tiny', n: 9, effective_base: null, efficiency: null }],
      ['Tiny', '9', '—', '—'],
    ],
  ] as const)('lists the groups with their own base: %#', async (_label, groups, cells) => {
    mockFlowJson.mockImplementation(async (path: string) => {
      if (path.endsWith('/metadata')) {
        return {
          columns: [
            { name: 'sex', label: 'Gender', value_labels: { '1': 'Male', '2': 'Female' } },
            { name: 'wave', label: 'Wave', type: 'string', n_unique: 3 },
          ],
          weight_columns: [],
          weight_vector: {
            needs_refresh: true,
            diagnostics: { targets: { sex: { '1': 50, '2': 50 } } },
          },
        };
      }
      if (path.endsWith('/explore/column_frequencies')) {
        return {
          total_count: 100,
          frequencies: [
            { value: '1', count: 40, percentage: 0.4 },
            { value: '2', count: 60, percentage: 0.6 },
          ],
        };
      }
      return { ok: true, cells: [], groups };
    });
    renderPanel(<WeightPanel datasetId="d1" datasets={[]} onClose={() => {}} rerake />);
    expect(screen.queryByText('Each Wave on its own')).toBeNull();
    fireEvent.click(await screen.findByRole('combobox', { name: 'Rake separately within' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Wave', hidden: true }));
    expect(
      await screen.findByText('Each Wave on its own', {}, { timeout: 3000 })
    ).toBeInTheDocument();
    for (const text of cells) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });
});

describe('columns offered for "Rake separately within"', () => {
  const names = (columns: ReturnType<typeof groupingColumns>) => columns.map(column => column.name);

  it.each([
    [
      'an id from the API record and an open end by type',
      [
        {
          name: 'ResponseId',
          label: 'Respondent ID',
          type: 'string',
          n_unique: 800,
          column_kind: 'id',
        },
        { name: 'q9', label: 'Why?', type: 'text', n_unique: 700 },
        { name: 'wave', label: 'Wave', type: 'string', n_unique: 3 },
      ],
      800,
      ['wave'],
    ],
    [
      'an id called by an odd name, caught by how many different answers it has',
      [
        { name: 'ref', label: 'Reference', type: 'string', n_unique: 480 },
        { name: 'region', label: 'Region', type: 'categorical', n_unique: 5 },
        { name: 'sex', label: 'Gender', type: 'numeric', n_unique: 2, label_count: 2 },
      ],
      500,
      ['region', 'sex'],
    ],
    [
      'free numbers, weights, one-answer columns and long lists',
      [
        { name: 'age', label: 'Age in years', type: 'numeric', measure: 'scale', n_unique: 60 },
        { name: 'spend', label: 'Spend', type: 'numeric', n_unique: 12 },
        {
          name: 'wt_final',
          label: 'Final',
          type: 'numeric',
          n_unique: 4,
          label_count: 4,
          column_kind: 'weight',
        },
        { name: 'country', label: 'Country', type: 'string', n_unique: 1 },
        { name: 'town', label: 'Town', type: 'string', n_unique: 45 },
        { name: 'cohort', label: 'Cohort', type: 'string', n_unique: 6 },
      ],
      1000,
      ['cohort'],
    ],
    [
      'small files keep a column with a few answers, and columns without a count stay if labelled',
      [
        { name: 'seg', label: 'Segment', type: 'string', label_count: 4 },
        { name: 'misc', label: 'Misc', type: 'numeric' },
        { name: 'flags', label: 'Flags', type: 'string', n_unique: 3, multi_response: true },
      ],
      12,
      ['seg'],
    ],
  ])('leaves out what is not a group: %s', (_name, columns, rows, expected) => {
    expect(names(groupingColumns(columns, [], rows))).toEqual(expected);
  });
});
