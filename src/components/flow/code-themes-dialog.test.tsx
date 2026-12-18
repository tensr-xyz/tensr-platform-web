import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeThemesDialog } from './code-themes-dialog';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('CodeThemesDialog', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('sends split_sentiment true by default and can turn merge polarity on', async () => {
    flowJson
      .mockResolvedValueOnce({
        codes: [{ id: 'coffee_positive', label: 'Coffee: positive', keywords: ['good'] }],
      })
      .mockResolvedValueOnce({
        done: true,
        derived_dataset_id: 'child-1',
        code_column: 'why_themes',
      });

    const onApplied = jest.fn();
    render(
      <CodeThemesDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        textColumns={[{ name: 'why', label: 'Why score' }]}
        initialColumn="why"
        onApplied={onApplied}
      />
    );

    expect(screen.getByRole('checkbox', { name: 'Split positive and negative' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Code themes' }));

    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const proposeBody = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(proposeBody.split_sentiment).toBe(true);
    expect(proposeBody.text_column).toBe('why');

    await waitFor(() => expect(onApplied).toHaveBeenCalledWith('child-1', 'why_themes'));
  });

  it.each([
    { label: 'satisfaction reason', column: 'sat_reason' },
    { label: 'brand likes', column: 'brand_oe' },
    { label: 'nps comment', column: 'nps_why' },
  ])('codes $label when Split is left on', async ({ column }) => {
    flowJson
      .mockResolvedValueOnce({
        codes: [
          { id: 'a_pos', label: 'A: positive', keywords: ['good'] },
          { id: 'a_neg', label: 'A: negative', keywords: ['bad'] },
        ],
      })
      .mockResolvedValueOnce({
        done: true,
        derived_dataset_id: `coded-${column}`,
        code_column: `${column}_themes`,
      });

    render(
      <CodeThemesDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds"
        textColumns={[{ name: column, label: column }]}
        initialColumn={column}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Code themes' }));
    await waitFor(() => expect(flowJson.mock.calls.length).toBeGreaterThanOrEqual(2));
    const propose = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(propose.split_sentiment).toBe(true);
    expect(propose.text_column).toBe(column);
  });

  it('turns split off so polarity merges in the propose body', async () => {
    flowJson.mockResolvedValueOnce({ codes: [] });
    render(
      <CodeThemesDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds"
        textColumns={[{ name: 'oe', label: 'Open end' }]}
        initialColumn="oe"
      />
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Split positive and negative' }));
    fireEvent.click(screen.getByRole('button', { name: 'Code themes' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const propose = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(propose.split_sentiment).toBe(false);
  });

  it('ignores a closed stub name and pre-selects the first open end (TEN-148)', async () => {
    flowJson.mockResolvedValueOnce({ codes: [] });
    render(
      <CodeThemesDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds"
        textColumns={[{ name: 'sat_reason', label: 'Why that score?' }]}
        initialColumn="brand_used"
      />
    );
    const select = screen.getByRole('combobox', { name: 'Open-end column' });
    expect(select).toHaveTextContent('Why that score?');
    fireEvent.click(screen.getByRole('button', { name: 'Code themes' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const propose = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(propose.text_column).toBe('sat_reason');
  });
});
