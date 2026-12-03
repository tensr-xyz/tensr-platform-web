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
      expect(screen.getByRole('status')).toHaveTextContent('Loading the questions in your file');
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
});
