import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeframeRefinePanel } from './codeframe-refine-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const tree = {
  source_text_column: 'why_score',
  tree: [
    {
      id: 'price',
      label: 'Price',
      codes: [
        {
          id: 'price_high',
          label: 'Too expensive',
          inclusion_criteria: 'Mentions high cost',
          exclusion_criteria: 'Quality only',
          examples: ['Too pricey'],
        },
        {
          id: 'price_value',
          label: 'Not worth the price',
          inclusion_criteria: 'Cost not justified',
          exclusion_criteria: '',
          examples: [],
        },
      ],
    },
    {
      id: 'staff',
      label: 'Staff',
      codes: [
        {
          id: 'staff_friendly',
          label: 'Friendly staff',
          inclusion_criteria: 'Staff were kind',
          exclusion_criteria: 'Rude service',
          examples: ['Lovely barista'],
        },
      ],
    },
  ],
};

describe('CodeframeRefinePanel (M1 / TEN-303 C79)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('shows include/exclude criteria and sample answers for the selected code', async () => {
    flowJson.mockResolvedValue(tree);

    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
        title="why_score"
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText('Too expensive').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Include when')).toBeInTheDocument();
    expect(screen.getByText('Mentions high cost')).toBeInTheDocument();
    expect(screen.getByText('Exclude when')).toBeInTheDocument();
    expect(screen.getByText('Quality only')).toBeInTheDocument();
    expect(screen.getByText(/Too pricey/)).toBeInTheDocument();
    expect(flowJson).toHaveBeenCalledWith(
      '/datasets/ds-1/open-end/frame-tree?code_column=why_score_codes'
    );
  });

  it('AI Expand posts expand for that theme only and shows new criteria', async () => {
    flowJson.mockResolvedValueOnce(tree).mockResolvedValueOnce({
      ...tree,
      tree: [
        {
          ...tree.tree[0],
          codes: [
            ...tree.tree[0]!.codes,
            {
              id: 'price_deal',
              label: 'Wants a deal',
              inclusion_criteria: 'Asks for discounts',
              exclusion_criteria: 'Quality only',
              examples: ['Any deals?'],
            },
          ],
        },
        tree.tree[1],
      ],
    });

    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
      />
    );

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'AI Expand' }).length).toBe(2)
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'AI Expand' })[0]!);

    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            code_column: 'why_score_codes',
            action: 'expand',
            theme_id: 'Price',
          }),
        })
      );
    });
    await waitFor(() => expect(screen.getAllByText('Wants a deal').length).toBeGreaterThan(0));
    expect(screen.getByText('Asks for discounts')).toBeInTheDocument();
    expect(screen.getByText('Friendly staff')).toBeInTheDocument();
  });

  it('refine instruction posts a whole-frame refine action', async () => {
    flowJson.mockResolvedValueOnce(tree).mockResolvedValueOnce(tree);

    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
      />
    );
    await waitFor(() =>
      expect(screen.getByLabelText(/Refine the whole code frame/i)).toBeInTheDocument()
    );
    const box = screen.getByLabelText(/Refine the whole code frame/i);
    fireEvent.change(box, { target: { value: 'Make Price clearer' } });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            code_column: 'why_score_codes',
            action: 'refine',
            instruction: 'Make Price clearer',
          }),
        })
      );
    });
  });

  it('AI Modify and Rename are available on each theme', async () => {
    flowJson.mockResolvedValue(tree);
    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
      />
    );
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'AI Modify' }).length).toBe(2)
    );
    expect(screen.getAllByRole('button', { name: 'Rename' }).length).toBe(2);
  });
});
