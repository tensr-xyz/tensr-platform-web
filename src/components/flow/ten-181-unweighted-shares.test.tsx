/**
 * TEN-181: the weighting screen Unweighted column and Save, on Coffee counts.
 * Counts and labels are from coffee_tracker_demo.sav. Weighted shares are the
 * 17 Dec QA readings after the Region and Age band rake.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import coffee from '@/lib/__fixtures__/survey-web-cluster/coffee-weight-frequencies.json';
import { WeightPanel } from './weight-modal';

function renderPanel(panel: React.ReactElement) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}>{panel}</QueryClientProvider>);
}

const mockFlowJson = jest.fn();
jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => mockFlowJson(...args),
}));

type ColumnKey = 'region' | 'age_band';

function coffeeFrequencies(column: ColumnKey) {
  const recorded = coffee.columns[column];
  const weighted = coffee.qa_17_dec_weighted[column] as Record<string, number>;
  return {
    total_count: recorded.total_count,
    weight_column: 'weight',
    frequencies: recorded.frequencies.map(row => ({
      value: row.value,
      count: row.count,
      percentage: weighted[row.value],
    })),
  };
}

function mockCoffee(column: ColumnKey) {
  const recorded = coffee.columns[column];
  mockFlowJson.mockImplementation(async (path: string, init?: { body?: string }) => {
    if (path.endsWith('/metadata')) {
      return {
        columns: [
          {
            name: column,
            label: recorded.label,
            type: 'categorical',
            n_unique: recorded.frequencies.length,
            value_labels: Object.fromEntries(
              recorded.frequencies.map(row => [row.value, row.label])
            ),
          },
        ],
        weight_columns: ['weight'],
        active_weight_column: 'weight',
      };
    }
    if (path.endsWith('/explore/column_frequencies')) {
      const body = JSON.parse(String(init?.body || '{}')) as { column?: string };
      if (body.column === column) return coffeeFrequencies(column);
    }
    return { ok: true, cells: [] };
  });
}

async function addTarget(label: string) {
  fireEvent.click(await screen.findByRole('combobox', { name: 'Add target column' }));
  fireEvent.click(await screen.findByRole('option', { name: label, hidden: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
}

function unweightedCell(label: string) {
  const cell = screen.getByText(label).closest('.weight-row');
  const share = cell?.querySelector('.weight-muted');
  return share?.textContent || '';
}

describe('TEN-181 weighting screen on Coffee', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  it('shows Coffee Region unweighted shares, not the 20% rake targets', async () => {
    mockCoffee('region');
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    await addTarget('Region');
    expect(await screen.findByText('North')).toBeInTheDocument();
    expect(unweightedCell('North')).toBe('19.3%');
    expect(unweightedCell('Midlands')).toBe('16.4%');
    expect(unweightedCell('South')).toBe('20.4%');
    expect(unweightedCell('London')).toBe('31.1%');
    expect(unweightedCell('Scotland & Wales')).toBe('12.9%');
    expect(unweightedCell('North')).not.toBe('20.0%');
  });

  it('shows Coffee Age band unweighted shares, not the weighted readings', async () => {
    mockCoffee('age_band');
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    await addTarget('Age band');
    expect(await screen.findByText('18-34')).toBeInTheDocument();
    expect(unweightedCell('18-34')).toBe('45.0%');
    expect(unweightedCell('35-54')).toBe('33.1%');
    expect(unweightedCell('55+')).toBe('21.9%');
    expect(unweightedCell('18-34')).not.toBe('44.9%');
  });

  it('keeps Save off until a rake target is typed', async () => {
    mockFlowJson.mockImplementation(async (path: string) =>
      path.endsWith('/metadata') ? { columns: [], weight_columns: [] } : { ok: true, cells: [] }
    );
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    const save = await screen.findByRole('button', { name: 'Save as new weight' });
    expect(save).toBeDisabled();
  });

  it('keeps Save off after Region is added with empty targets', async () => {
    mockCoffee('region');
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    await addTarget('Region');
    expect(await screen.findByText('North')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as new weight' })).toBeDisabled();
  });

  it('turns Save on after a Region target is typed', async () => {
    mockCoffee('region');
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    await addTarget('Region');
    const input = (await screen.findByLabelText('Target percent region 1')) as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { value: '20' } });
    });
    expect(screen.getByRole('button', { name: 'Save as new weight' })).toBeEnabled();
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
    renderPanel(<WeightPanel datasetId="coffee" datasets={[]} onClose={() => {}} />);
    const combineTab = await screen.findByRole('tab', { name: 'Combine weights' });
    fireEvent.mouseDown(combineTab);
    fireEvent.click(combineTab);
    const other = await screen.findByRole('button', { name: 'Weight from another file' });
    expect(other).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Design weight' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });
});
