import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeframeRefinePanel } from './codeframe-refine-panel';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const tree = {
  source_text_column: 'why_score',
  iteration: {
    index: 1,
    summary: 'Draft from sample of 12 of 40',
    changed_code_ids: [],
    sample_size: 12,
    sample_total: 40,
    counts: { price_high: 8, price_value: 3, staff_friendly: 5 },
  },
  iteration_count: 1,
  history_label: '1: Draft from sample',
  can_step_back: false,
  can_step_forward: false,
  changed_code_ids: [],
  counts: { price_high: 8, price_value: 3, staff_friendly: 5 },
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
            source_text_column: 'why_score',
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
            source_text_column: 'why_score',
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

  it('empty frame instruction drafts iteration 1 with sample counts (C80)', async () => {
    const empty = {
      empty: true,
      hint: 'No saved codeframe yet. Type an instruction listing the codes and press Enter.',
      tree: [] as typeof tree.tree,
      iteration: null,
      iteration_count: 0,
      can_step_back: false,
      can_step_forward: false,
      counts: {},
    };
    const drafted = {
      ...tree,
      iteration: {
        index: 1,
        summary: 'Draft from sample of 12 of 40',
        changed_code_ids: [],
        sample_size: 12,
        sample_total: 40,
        counts: { price_high: 8, price_value: 3, staff_friendly: 5 },
      },
      iteration_count: 1,
      history_label: '1: Draft from sample of 12 of 40',
      can_step_back: false,
      can_step_forward: false,
    };
    flowJson.mockResolvedValueOnce(empty).mockResolvedValueOnce(drafted);

    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
      />
    );

    await waitFor(() => expect(screen.getByTestId('codeframe-empty-hint')).toBeInTheDocument());
    const box = screen.getByLabelText(/Refine the whole code frame/i);
    fireEvent.change(box, {
      target: { value: 'Atmosphere / seating; Speed / queue; Taste / consistency' },
    });
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });

    await waitFor(() => expect(screen.getByText(/Iteration 1 of 1/)).toBeInTheDocument());
    expect(screen.queryByTestId('codeframe-empty-hint')).not.toBeInTheDocument();
    expect(screen.getAllByText(/Too expensive/).length).toBeGreaterThan(0);
  });

  it('iteration bar steps back, rotates, auto-enhances and finalises (C80)', async () => {
    const iter2 = {
      ...tree,
      iteration: {
        index: 2,
        summary: 'expanded Price',
        changed_code_ids: ['price_deal'],
        sample_size: 12,
        sample_total: 40,
        counts: { price_high: 8, price_value: 3, staff_friendly: 5, price_deal: 2 },
      },
      iteration_count: 3,
      history_label: '2: expanded Price · 3: expanded Staff',
      can_step_back: true,
      can_step_forward: true,
      changed_code_ids: ['price_deal'],
      counts: { price_high: 8, price_value: 3, staff_friendly: 5, price_deal: 2 },
      tree: [
        {
          ...tree.tree[0],
          codes: [
            ...tree.tree[0]!.codes,
            {
              id: 'price_deal',
              label: 'Wants a deal',
              inclusion_criteria: 'Asks for discounts',
              exclusion_criteria: '',
              examples: [],
            },
          ],
        },
        tree.tree[1],
      ],
    };
    flowJson
      .mockResolvedValueOnce(iter2)
      .mockResolvedValueOnce({
        ...iter2,
        can_step_forward: true,
        iteration: { ...iter2.iteration, index: 2 },
      })
      .mockResolvedValueOnce(iter2)
      .mockResolvedValueOnce(iter2)
      .mockResolvedValueOnce({
        ...iter2,
        finalised_index: 2,
        counts: iter2.counts,
      });

    render(
      <CodeframeRefinePanel
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        codeColumn="why_score_codes"
      />
    );

    await waitFor(() => expect(screen.getByText(/Iteration 2 of 3/)).toBeInTheDocument());
    expect(screen.getByText(/new in 2/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rotate sample' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Auto-enhance' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finalise iteration 2/ })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Previous iteration'));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          body: JSON.stringify({
            code_column: 'why_score_codes',
            source_text_column: 'why_score',
            action: 'step_back',
          }),
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Rotate sample' }));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          body: JSON.stringify({
            code_column: 'why_score_codes',
            source_text_column: 'why_score',
            action: 'rotate_sample',
          }),
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Auto-enhance' }));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          body: JSON.stringify({
            code_column: 'why_score_codes',
            source_text_column: 'why_score',
            action: 'auto_enhance',
          }),
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Finalise iteration/ }));
    await waitFor(() => {
      expect(flowJson).toHaveBeenCalledWith(
        '/datasets/ds-1/open-end/frame-refine',
        expect.objectContaining({
          body: JSON.stringify({
            code_column: 'why_score_codes',
            source_text_column: 'why_score',
            action: 'finalise',
          }),
        })
      );
    });
  });
});
