import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableToolsDialog } from './table-tools-dialog';
import { CalcGridDialog } from './calc-grid-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const TABLES = [
  { id: 's1', label: 'Satisfaction' },
  { id: 's2', label: 'Recommend' },
  { id: 's3', label: 'Awareness' },
];

describe('TableToolsDialog', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it('combines tables in the order picked and shows labels only', async () => {
    mockedFlowJson.mockResolvedValue({
      ok: true,
      title: 'Combined table',
      columns: ['Total', 'North'],
      rows: [
        { label: 'Recommend', kind: 'header', values: ['', ''] },
        { label: 'Promoters', kind: 'category', values: ['38%', '41%'] },
      ],
      notes: ['Left out “Awareness”: it could not be read. Rebuild it first.'],
    });
    render(<TableToolsDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);

    const build = screen.getByRole('button', { name: 'Save as new table' });
    expect(build).toBeDisabled();
    expect(screen.getByText('Pick at least 2 tables.')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Recommend'));
    fireEvent.click(screen.getByLabelText('Satisfaction'));
    expect(build).not.toBeDisabled();
    fireEvent.click(build);

    await waitFor(() => expect(screen.getByText('Promoters')).toBeTruthy());
    const [path, init] = mockedFlowJson.mock.calls[0]!;
    expect(path).toBe('/datasets/ds/tables/tools');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      operation: 'combine',
      spec_ids: ['s2', 's1'],
      save: true,
    });
    expect(screen.getByText(/Left out “Awareness”/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy as text' })).not.toBeDisabled();
  });

  it('selects rows and columns and re-asks with only what is ticked', async () => {
    const full = {
      ok: true,
      title: 'Satisfaction',
      columns: ['Total', 'North', 'South'],
      rows: [
        { label: 'Yes', kind: 'category', values: ['50%', '55%', '45%'] },
        { label: 'No', kind: 'category', values: ['50%', '45%', '55%'] },
      ],
    };
    mockedFlowJson.mockResolvedValueOnce(full).mockResolvedValueOnce({
      ...full,
      columns: ['Total', 'South'],
      rows: [{ ...full.rows[0]!, values: ['50%', '45%'] }],
    });
    render(<TableToolsDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select rows and columns' }));
    fireEvent.click(screen.getByLabelText('Satisfaction'));
    await waitFor(() => expect(screen.getByLabelText('North')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('North'));
    await waitFor(() => expect(mockedFlowJson).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String((mockedFlowJson.mock.calls[1]![1] as RequestInit).body))).toEqual({
      operation: 'select',
      spec_ids: ['s1'],
      column_labels: ['Total', 'South'],
    });
  });

  it('shows the server message when a tool cannot run', async () => {
    mockedFlowJson.mockResolvedValue({
      ok: false,
      error: 'No rows are labelled with a date or period.',
    });
    render(<TableToolsDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stack by year' }));
    fireEvent.click(screen.getByLabelText('Awareness'));
    await waitFor(() =>
      expect(screen.getByText('No rows are labelled with a date or period.')).toBeTruthy()
    );
  });

  it.each([
    ['the first row', 'Satisfaction'],
    ['the second row', 'Recommend'],
    ['the last row', 'Awareness'],
  ])('ticks %s when its words are clicked', (_name, label) => {
    render(<TableToolsDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);
    const box = screen.getByRole('checkbox', { name: label });
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(screen.getByText(label));
    expect(box.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByText(label));
    expect(box.getAttribute('aria-checked')).toBe('false');
  });

  it('lists a table once even if it is handed over twice', () => {
    const doubled = [...TABLES.slice(0, 2), TABLES[0]!, { id: '', label: 'No id' }, TABLES[2]!];
    render(
      <TableToolsDialog datasetId="ds" tables={doubled} open onOpenChange={() => undefined} />
    );
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByText('3 tables')).toBeTruthy();
  });

  it.each([
    [
      'Pick at least 2 tables that can be read.',
      ['Left out “Age group”: the file changed since it was saved. Rebuild it first.'],
    ],
    ['Pick at least 2 tables that can be read.', ['Left out “A”: x.', 'Left out “B”: y.']],
    ['Nothing to show.', ['Left out “Only”: it could not be read.']],
  ])('says why tables were left out when nothing can be built: %s', async (error, notes) => {
    mockedFlowJson.mockResolvedValue({ ok: false, error, notes });
    render(<TableToolsDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);
    fireEvent.click(screen.getByText('Satisfaction'));
    fireEvent.click(screen.getByText('Recommend'));
    fireEvent.click(screen.getByRole('button', { name: 'Save as new table' }));
    await waitFor(() => expect(screen.getByText(error)).toBeTruthy());
    for (const note of notes) expect(screen.getByText(note)).toBeTruthy();
  });
});

describe('CalcGridDialog', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it('sends typed cells to be worked out and shows the answer', async () => {
    mockedFlowJson.mockResolvedValue({
      ok: true,
      inputs: { A1: '4', A2: '=A1*2' },
      results: { A1: { value: 4 }, A2: { value: 12.5 } },
      functions: ['Sum', 'Average'],
    });
    render(<CalcGridDialog datasetId="ds" tables={TABLES} open onOpenChange={() => undefined} />);

    const bar = screen.getByLabelText('Formula or value');
    fireEvent.change(bar, { target: { value: '4' } });
    fireEvent.blur(bar);

    await waitFor(() => expect(mockedFlowJson).toHaveBeenCalled());
    expect(JSON.parse(String((mockedFlowJson.mock.calls[0]![1] as RequestInit).body))).toEqual({
      inputs: { A1: '4' },
    });
    await waitFor(() => expect(screen.getByText('12.5')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Fill down' })).toBeDisabled();
  });

  it('plain words for a broken formula', async () => {
    mockedFlowJson.mockResolvedValue({
      ok: true,
      inputs: { A1: '=1/0' },
      results: { A1: { value: null, error: 'Cannot divide by zero.' } },
      functions: [],
    });
    render(<CalcGridDialog datasetId="ds" tables={[]} open onOpenChange={() => undefined} />);
    const bar = screen.getByLabelText('Formula or value');
    fireEvent.change(bar, { target: { value: '=1/0' } });
    fireEvent.blur(bar);
    await waitFor(() => expect(screen.getByText('A1: Cannot divide by zero.')).toBeTruthy());
    expect(screen.getByText('Not a number')).toBeTruthy();
  });
});
