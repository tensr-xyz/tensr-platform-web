import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareViewerPickerDialog } from './share-viewer-picker-dialog';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

const flowJson = (jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock }).flowJson;

function serve(body: unknown) {
  flowJson.mockImplementation((path: string) => {
    if (path.includes('viewer-control-options')) return Promise.resolve(body);
    return Promise.resolve({ share: {} });
  });
}

const twoFilters = {
  dataset_id: 'd1',
  filters: [
    {
      column: 'c1',
      label: 'Store format',
      type: 'dropdown',
      option_count: 2,
      options: [
        { value: '1', label: 'Kiosk' },
        { value: '2', label: 'Mall' },
      ],
    },
    {
      column: 'c2',
      label: 'Visit date',
      type: 'date',
      options: [],
    },
  ],
  weights: [{ column: 'w1', label: 'Population weight' }],
};

const threeChoiceFilters = {
  dataset_id: 'd1',
  filters: [
    {
      column: 'sat',
      label: 'Satisfaction',
      type: 'dropdown',
      option_count: 2,
      options: [
        { value: '1', label: 'High' },
        { value: '2', label: 'Low' },
      ],
    },
    {
      column: 'nps',
      label: 'NPS',
      type: 'dropdown',
      option_count: 2,
      options: [
        { value: '1', label: 'Promoter' },
        { value: '2', label: 'Detractor' },
      ],
    },
    {
      column: 'aware',
      label: 'Awareness',
      type: 'dropdown',
      option_count: 2,
      options: [
        { value: '1', label: 'Aware' },
        { value: '2', label: 'Not aware' },
      ],
    },
  ],
  weights: [{ column: 'w1', label: 'Population weight' }],
};

describe('ShareViewerPickerDialog', () => {
  beforeEach(() => flowJson.mockReset());

  it('lists filters by label and saves only the ticked ones', async () => {
    serve(twoFilters);
    const onSaved = jest.fn();
    const onClose = jest.fn();
    render(
      <ShareViewerPickerDialog projectId="p1" shareId="s1" onClose={onClose} onSaved={onSaved} />
    );
    expect(await screen.findByText('Store format')).toBeInTheDocument();
    expect(screen.getByText('2 answers · Kiosk, Mall')).toBeInTheDocument();
    expect(screen.queryByText('c1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Store format' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Let viewers switch weighting' }));
    expect(screen.getByText('2 filters on the link.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(2));
    const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
    expect(patch?.[0]).toBe('/api/projects/p1/shares/s1/viewer-controls');
    const sent = JSON.parse(patch?.[1].body).viewer_controls;
    expect(sent.map((row: { type: string }) => row.type)).toEqual(['dropdown', 'weight']);
    expect(onClose).toHaveBeenCalled();
  });

  it('starts with what the share already offers and can clear it', async () => {
    serve(twoFilters);
    const onSaved = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        currentControls={[{ id: 'k', type: 'dropdown', column: 'c1' }]}
        onClose={() => undefined}
        onSaved={onSaved}
      />
    );
    const box = await screen.findByRole('checkbox', { name: 'Store format' });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(screen.getByText('No filters on the link.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(0));
  });

  it('passes the output share file and hides weighting when the file has none', async () => {
    serve({ filters: [], weights: [] });
    render(
      <ShareViewerPickerDialog
        projectId="p9"
        shareId="s2"
        datasetId="ds 7"
        onClose={() => undefined}
        onSaved={() => undefined}
      />
    );
    expect(await screen.findByText(/no question with a small set of answers/)).toBeInTheDocument();
    expect(screen.queryByText('Weighting')).not.toBeInTheDocument();
    expect(flowJson.mock.calls[0][0]).toBe(
      '/api/projects/p9/shares/viewer-control-options?dataset_id=ds%207'
    );
  });

  it('shows the error and stays open when saving fails', async () => {
    serve(twoFilters);
    const onClose = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        onClose={onClose}
        onSaved={() => undefined}
      />
    );
    await screen.findByText('Store format');
    flowJson.mockImplementation((path: string) =>
      path.includes('viewer-controls')
        ? Promise.reject(new Error('Only the owner or an editor can share this project.'))
        : Promise.resolve({})
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    expect(await screen.findByText(/Only the owner or an editor/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ['a project link', { projectId: 'p1', shareId: 's1' }],
    ['an output link', { projectId: 'p2', shareId: 's2', datasetId: 'd9' }],
    ['a link with saved picks', { projectId: 'p3', shareId: 's3', currentControls: [] }],
  ])(
    'says it is loading, with a disabled save, until the questions arrive (%s)',
    async (_n, props) => {
      let resolve: (value: unknown) => void = () => undefined;
      flowJson.mockImplementation(
        () =>
          new Promise(done => {
            resolve = done;
          })
      );
      render(
        <ShareViewerPickerDialog {...props} onClose={() => undefined} onSaved={() => undefined} />
      );
      expect(screen.getByRole('status')).toHaveTextContent('Loading questions');
      expect(screen.getByRole('button', { name: 'Save filters' })).toBeDisabled();
      resolve(twoFilters);
      expect(await screen.findByText('Store format')).toBeInTheDocument();
      expect(screen.queryByTestId('share-picker-loading')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save filters' })).toBeEnabled();
    }
  );

  it('replaces the loading state with the error when the list cannot load', async () => {
    flowJson.mockRejectedValue(new Error('Could not load the filters'));
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        onClose={() => undefined}
        onSaved={() => undefined}
      />
    );
    expect(await screen.findByText('Could not load the filters')).toBeInTheDocument();
    expect(screen.queryByTestId('share-picker-loading')).not.toBeInTheDocument();
  });

  // TEN-152 C4 — failed before explore/hide checkboxes were wired into the PATCH body.
  it.each([
    {
      name: 'Age group via explore mode',
      label: 'Age group',
      explore: true,
      hideInView: false,
    },
    {
      name: 'Store format via explore mode',
      label: 'Store format',
      explore: true,
      hideInView: false,
    },
    {
      name: 'Age group hidden in view mode',
      label: 'Age group',
      explore: false,
      hideInView: true,
    },
  ])(
    'C4: hide $name is saved so the published link does not offer it',
    async ({ label, explore, hideInView }) => {
      serve({
        dataset_id: 'd1',
        filters: [
          {
            column: 'c1',
            label: 'Store format',
            type: 'dropdown',
            option_count: 2,
            options: [
              { value: '1', label: 'Kiosk' },
              { value: '2', label: 'Mall' },
            ],
          },
          {
            column: 'c_age',
            label: 'Age group',
            type: 'listbox',
            option_count: 3,
            options: [
              { value: '1', label: '18–34' },
              { value: '2', label: '35–54' },
              { value: '3', label: '55+' },
            ],
          },
        ],
        weights: [],
      });
      const onSaved = jest.fn();
      render(
        <ShareViewerPickerDialog
          projectId="p1"
          shareId="s1"
          onClose={() => undefined}
          onSaved={onSaved}
        />
      );
      await screen.findByText('Store format');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Store format' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Age group' }));
      if (explore) {
        fireEvent.click(screen.getByRole('checkbox', { name: 'Explore mode' }));
        fireEvent.click(screen.getByRole('checkbox', { name: `Hide ${label} from viewers` }));
      }
      if (hideInView) {
        fireEvent.click(screen.getByRole('checkbox', { name: `Hide ${label} in view mode` }));
      }
      fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
      await waitFor(() => expect(onSaved).toHaveBeenCalled());
      const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
      const body = JSON.parse(String(patch?.[1]?.body || '{}'));
      if (explore) {
        expect(body.explore_mode).toBe(true);
        const ageCol = label === 'Age group' ? 'c_age' : 'c1';
        expect(body.explore_hidden_columns).toContain(ageCol);
      }
      if (hideInView) {
        const row = (body.viewer_controls || []).find(
          (item: { label?: string }) => item.label === label
        );
        expect(row?.hide_from_viewers).toBe(true);
      }
    }
  );

  it.each([
    ['Not enough people in this group', 'price * (1 + uplift)'],
    ['Too few respondents after that filter', 'a + b'],
    ['Sample too small — widen the audience', 'reach / base'],
  ])('saves calculator and small-base message %j', async (message, formula) => {
    serve(twoFilters);
    const onSaved = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        onClose={() => undefined}
        onSaved={onSaved}
      />
    );
    await screen.findByText('Store format');
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Offer a calculator on the published link' })
    );
    fireEvent.change(screen.getByLabelText('Calculator formula'), { target: { value: formula } });
    fireEvent.change(screen.getByLabelText('Small base message'), { target: { value: message } });
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
    const body = JSON.parse(patch?.[1].body);
    expect(body.small_base_message).toBe(message);
    expect(body.calculators).toHaveLength(1);
    expect(body.calculators[0].formula).toBe(formula);
  });

  it('offers Let viewers swap the question shown and saves a variable control', async () => {
    serve(threeChoiceFilters);
    const onSaved = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        onClose={() => undefined}
        onSaved={onSaved}
      />
    );
    expect(await screen.findByText('Satisfaction')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Let viewers swap the question shown' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Let viewers swap the question shown' }));
    expect(
      screen.getByRole('checkbox', { name: 'Let viewers swap the question shown' })
    ).toBeChecked();
    expect(screen.getByLabelText('Question viewers can swap')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
    const sent = JSON.parse(patch?.[1].body).viewer_controls as Array<{
      type: string;
      column?: string;
      label?: string;
      values?: string[];
    }>;
    const swap = sent.find(row => row.type === 'variable');
    expect(swap?.column).toBe('sat');
    expect(String(swap?.label || '')).toContain('Satisfaction');
    expect(swap?.values).toEqual(expect.arrayContaining(['sat', 'nps', 'aware']));
  });

  it.each([
    ['weighting only', 'Let viewers switch weighting', ['weight']],
    ['weighting and variable swap', 'both', ['weight', 'variable']],
  ])('saves %s from the picker', async (_name, mode, wantTypes) => {
    serve(threeChoiceFilters);
    const onSaved = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        onClose={() => undefined}
        onSaved={onSaved}
      />
    );
    await screen.findByText('Satisfaction');
    if (mode === 'both' || mode === 'Let viewers switch weighting') {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Let viewers switch weighting' }));
    }
    if (mode === 'both') {
      fireEvent.click(
        screen.getByRole('checkbox', { name: 'Let viewers swap the question shown' })
      );
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
    const sent = JSON.parse(patch?.[1].body).viewer_controls as Array<{ type: string }>;
    expect(sent.map(row => row.type).sort()).toEqual([...wantTypes].sort());
  });

  it('lists Groups the published page will show after Combine (TEN-152 C2)', async () => {
    serve(threeChoiceFilters);
    const onSaved = jest.fn();
    render(
      <ShareViewerPickerDialog
        projectId="p1"
        shareId="s1"
        currentControls={[]}
        onClose={() => undefined}
        onSaved={onSaved}
      />
    );
    await screen.findByText('Satisfaction');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Satisfaction' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'NPS' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Combine filters into Groups' }));
    const preview = await screen.findByLabelText('Groups the published page will show');
    expect(preview.textContent).toContain('High Promoter');
    expect(preview.textContent).toContain('Low Detractor');
    fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
    const sent = JSON.parse(patch?.[1].body).viewer_controls;
    const groups = sent.find((row: { label?: string }) => row.label === 'Groups');
    expect(groups?.option_filters).toBeTruthy();
    expect(sent.some((row: { column?: string }) => row.column === 'sat')).toBe(false);
  });

  it('saves option_filters on Groups for three varied filter pairs (TEN-152 C2)', async () => {
    serve(threeChoiceFilters);
    const pairs: Array<[string, string]> = [
      ['Satisfaction', 'NPS'],
      ['Satisfaction', 'Awareness'],
      ['NPS', 'Awareness'],
    ];
    for (const [a, b] of pairs) {
      flowJson.mockReset();
      serve(threeChoiceFilters);
      const onSaved = jest.fn();
      const { unmount } = render(
        <ShareViewerPickerDialog
          projectId="p1"
          shareId="s1"
          currentControls={[]}
          onClose={() => undefined}
          onSaved={onSaved}
        />
      );
      await screen.findByText('Satisfaction');
      fireEvent.click(screen.getByRole('checkbox', { name: a }));
      fireEvent.click(screen.getByRole('checkbox', { name: b }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Combine filters into Groups' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save filters' }));
      await waitFor(() => expect(onSaved).toHaveBeenCalled());
      const patch = flowJson.mock.calls.find(call => String(call[0]).includes('viewer-controls'));
      const sent = JSON.parse(patch?.[1].body).viewer_controls as Array<{
        label?: string;
        option_filters?: Record<string, unknown>;
      }>;
      const groups = sent.find(row => row.label === 'Groups');
      expect(groups?.option_filters).toBeTruthy();
      expect(Object.keys(groups?.option_filters || {}).length).toBeGreaterThan(0);
      unmount();
    }
  });
});
