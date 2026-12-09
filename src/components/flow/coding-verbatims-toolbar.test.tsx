import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodingVerbatimsToolbar } from './coding-verbatims-toolbar';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    'aria-label': ariaLabel,
    value,
    onValueChange,
    options,
  }: {
    'aria-label'?: string;
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={event => onValueChange(event.target.value)}
    >
      {options.map(option => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

describe('CodingVerbatimsToolbar', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('posts Region = North through the verbatims route', async () => {
    flowJson.mockResolvedValue({
      n_matched: 2,
      rows: [
        { row: 0, respondent_id: 'a', text: 'Coffee in the north' },
        { row: 1, respondent_id: 'b', text: 'Always good up north' },
      ],
      groups: [{ representative: 'Coffee in the north', n: 1 }],
    });
    const onRows = jest.fn();
    render(
      <CodingVerbatimsToolbar
        datasetId="ds-1"
        textColumn="reason"
        themeColumn="reason_codes"
        themeOptions={[
          { id: 'coffee_positive', label: 'Coffee: positive' },
          { id: 'coffee_negative', label: 'Coffee: negative' },
        ]}
        filterColumns={[{ name: 'region', label: 'Region' }]}
        onRows={onRows}
      />
    );

    fireEvent.change(screen.getByLabelText('Filter by question'), {
      target: { value: 'region' },
    });
    // ChoiceSelect may use a button; fall back to typing the value field.
    const value = screen.getByLabelText('Filter value');
    fireEvent.change(value, { target: { value: 'North' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const [, init] = flowJson.mock.calls[0];
    const body = JSON.parse(String(init.body));
    expect(body.text_column).toBe('reason');
    expect(body.row_filters).toEqual([{ column: 'region', op: '=', value: 'North' }]);
    expect(onRows).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ text: 'Coffee in the north' })]),
      expect.stringContaining('2')
    );
  });

  it('supports whole-word and regex search modes', async () => {
    flowJson.mockResolvedValue({ n_matched: 0, rows: [] });
    render(
      <CodingVerbatimsToolbar
        datasetId="ds-1"
        textColumn="reason"
        themeOptions={[]}
        filterColumns={[]}
        onRows={jest.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText('Search answers'), {
      target: { value: 'lukewarm' },
    });
    fireEvent.change(screen.getByLabelText('Search mode'), {
      target: { value: 'whole_word' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const body = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(body.search).toBe('lukewarm');
    expect(body.search_mode).toBe('whole_word');
  });

  it('clears the filter back to the full list', async () => {
    const onRows = jest.fn();
    render(
      <CodingVerbatimsToolbar
        datasetId="ds-1"
        textColumn="reason"
        themeOptions={[]}
        filterColumns={[]}
        onRows={onRows}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onRows).toHaveBeenCalledWith(null, '');
  });
});
