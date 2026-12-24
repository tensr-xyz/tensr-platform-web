import { readFileSync } from 'fs';
import { join } from 'path';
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

  it('draws Advanced text field labels in ink, not faded grey', () => {
    const css = readFileSync(join(__dirname, 'text-extras-dialog.css'), 'utf8');
    const field = css.match(/\.text-extras-field\s*\{[^}]+\}/);
    const copy = css.match(
      /\.text-extras-copy,\s*\n\.text-extras-note,\s*\n\.text-extras-result\s*\{[^}]+\}/
    );
    expect(field?.[0]).toMatch(/color:\s*var\(--ink/);
    expect(field?.[0]).not.toMatch(/#6a6b66/);
    expect(copy?.[0]).toMatch(/color:\s*var\(--ink/);
    render(
      <TextAdvancedDialog
        datasetId="ds1"
        open
        onOpenChange={() => undefined}
        textColumns={[{ value: 'open', label: 'Open comment' }]}
        weightColumns={[]}
        outcomeColumns={[{ value: 'sat', label: 'Satisfaction' }]}
        initialColumn="open"
      />
    );
    expect(screen.getByText('What to run')).toBeInTheDocument();
    expect(screen.getByText('Answers')).toBeInTheDocument();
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
      nodes: [{ id: 'price', label: 'price', weight: 3 }],
      edges: [{ label: 'price · staff', weight: 3 }],
      tree: { label: 'price', n: 5, children: [{ label: 'high', n: 2 }] },
      components: [{ label: 'Component 1', terms: [{ label: 'price' }] }],
      terms: [{ label: 'price', total: 4 }],
      label: 'Open (tidied text)',
      preview: ['price staff'],
      samples: [{ original: 'The price', tidied: 'price' }],
      derived_dataset_id:
        pathNeedle.includes('tidied') || pathNeedle.includes('term') || pathNeedle.includes('pca')
          ? 'd2'
          : undefined,
    });
    render(
      <TextAdvancedDialog
        datasetId="ds1"
        open
        onOpenChange={() => undefined}
        textColumns={[{ value: 'open', label: 'Open comment' }]}
        weightColumns={[{ value: 'wt', label: 'Weight' }]}
        outcomeColumns={[{ value: 'sat', label: 'Satisfaction' }]}
        initialColumn="open"
      />
    );
    expect(screen.getByText(/Text analysis · Advanced/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(label, 'i') }));
    if (label === 'Predictive tree') {
      fireEvent.change(screen.getByLabelText('Predict outcome'), { target: { value: 'sat' } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const [url] = flowJson.mock.calls[0];
    expect(String(url)).toContain(pathNeedle);
  });

  it('does not run the predictive tree until an outcome is chosen', async () => {
    flowJson.mockResolvedValue({
      ok: true,
      seed: 'staff',
      tree: { label: 'staff', weight: 10, children: [{ label: 'seem', weight: 4 }] },
    });
    render(
      <TextAdvancedDialog
        datasetId="ds1"
        open
        onOpenChange={() => undefined}
        textColumns={[{ value: 'sat_reason', label: 'Why did you give that satisfaction score?' }]}
        weightColumns={[{ value: 'design_weight', label: 'Design weight' }]}
        outcomeColumns={[
          { value: 'sat_brewco', label: 'How satisfied are you with Brew & Co overall?' },
        ]}
        initialColumn="sat_reason"
        initialKind="word_tree"
      />
    );
    expect(screen.getByLabelText('Predict outcome')).toHaveValue('');
    expect(screen.getByText('Choose the outcome')).toBeInTheDocument();
    expect(screen.queryByText('Next words only (no outcome)')).not.toBeInTheDocument();
    const run = screen.getByRole('button', { name: 'Run' });
    expect(run).toBeDisabled();
    expect(run).toHaveAttribute('title', 'Choose the outcome to predict.');
    fireEvent.click(run);
    expect(flowJson).not.toHaveBeenCalled();
  });

  it('sends the outcome column for a predictive tree', async () => {
    flowJson.mockResolvedValue({
      ok: true,
      positive_label: 'Satisfied',
      negative_label: 'Not satisfied',
      tree: { label: 'staff', n: 10, children: [{ label: 'Mentions staff', n: 4 }] },
    });
    render(
      <TextAdvancedDialog
        datasetId="ds1"
        open
        onOpenChange={() => undefined}
        textColumns={[{ value: 'open', label: 'Open comment' }]}
        weightColumns={[]}
        outcomeColumns={[{ value: 'sat', label: 'Satisfaction' }]}
        initialColumn="open"
        initialKind="word_tree"
      />
    );
    fireEvent.change(screen.getByLabelText('Predict outcome'), { target: { value: 'sat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    const body = JSON.parse(String(flowJson.mock.calls[0][1].body));
    expect(body.outcome_column).toBe('sat');
    expect(await screen.findByTestId('text-adv-tree')).toBeInTheDocument();
  });
});
