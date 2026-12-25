import { fireEvent, render, screen } from '@testing-library/react';
import { SourceStrip } from './source-strip';
import type { FlowFilter } from './filters-panel-logic';

const fetchColumnValues = jest.fn();

jest.mock('@/hooks/api/use-project-data', () => ({
  fetchColumnValues: (...args: unknown[]) => fetchColumnValues(...args),
  useOptionalQueryClient: () => null,
}));

describe('Responses source strip', () => {
  beforeEach(() => {
    fetchColumnValues.mockResolvedValue({
      column: 'source_wave',
      values: ['wave 1', 'wave 2'],
      counts: { 'wave 1': 800, 'wave 2': 820 },
      missing: 0,
      n: 1620,
      value_labels: {},
    });
  });

  it('offers Side by side and clears a wave filter', async () => {
    const onChange = jest.fn();
    const filters: FlowFilter[] = [
      { column: 'source_wave', op: 'eq', value: 'wave 1' },
    ];
    render(
      <SourceStrip
        datasetId="stacked"
        column="source_wave"
        label="Source file"
        filters={filters}
        onChange={onChange}
      />
    );
    const side = await screen.findByRole('button', { name: /Side by side/i });
    fireEvent.click(side);
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
