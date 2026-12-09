import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TextAdvancedDialog } from './text-advanced-dialog';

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

describe('TextAdvancedDialog', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it.each([
    ['Word map', '/open-end/co-occurrence'],
    ['Predictive tree', '/open-end/word-tree'],
    ['Text PCA', '/open-end/text-pca'],
    ['Term–document matrix', '/open-end/term-document-matrix'],
    ['Tidied text', '/open-end/tidied-text'],
    ['Text setup', '/open-end/text-setup'],
  ])('runs %s from the Advanced text menu', async (label, pathNeedle) => {
    flowJson.mockResolvedValue({
      ok: true,
      edges: [{ label: 'price · staff', weight: 3 }],
      tree: { label: 'price', children: [{ label: 'high' }] },
      components: [{ label: 'Component 1', terms: [{ label: 'price' }] }],
      terms: [{ label: 'price', total: 4 }],
      label: 'Open (tidied text)',
      preview: ['price staff'],
      samples: [{ original: 'The price', tidied: 'price' }],
      derived_dataset_id:
        pathNeedle.includes('tidied') || pathNeedle.includes('term') ? 'd2' : undefined,
    });
    render(
      <TextAdvancedDialog
        datasetId="ds1"
        open
        onOpenChange={() => undefined}
        textColumns={[{ value: 'open', label: 'Open comment' }]}
        weightColumns={[{ value: 'wt', label: 'Weight' }]}
        initialColumn="open"
      />
    );
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(label, 'i') }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const [url] = flowJson.mock.calls[0];
    expect(String(url)).toContain(pathNeedle);
  });
});
