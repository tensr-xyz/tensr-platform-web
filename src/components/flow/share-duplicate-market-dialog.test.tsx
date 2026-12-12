import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareDuplicateMarketDialog } from './share-duplicate-market-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

jest.mock('@/components/ui/select', () => ({
  ChoiceSelect: ({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    options: { value: string; label: string }[];
    'aria-label'?: string;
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

describe('ShareDuplicateMarketDialog', () => {
  const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };

  beforeEach(() => {
    flowJson.mockReset();
  });

  it.each([
    {
      name: 'Germany wave',
      files: [
        { id: 'ds-uk', name: 'UK wave' },
        { id: 'ds-de', name: 'Germany wave.sav' },
      ],
      pickLabel: 'Germany wave.sav',
      datasetId: 'ds-de',
    },
    {
      name: 'US file',
      files: [
        { id: 'ds-a', title: 'Market A' },
        { id: 'ds-us', filename: 'us_2026.sav' },
      ],
      pickLabel: 'us_2026.sav',
      datasetId: 'ds-us',
    },
    {
      name: 'named copy',
      files: [{ id: 'ds-b', name: 'Brand tracker UK' }],
      pickLabel: 'Brand tracker UK',
      datasetId: 'ds-b',
    },
  ])('duplicates then swaps to $pickLabel', async ({ name, files, pickLabel, datasetId }) => {
    const onDone = jest.fn();
    flowJson.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (path === '/datasets?scope=all') {
        return Promise.resolve({ datasets: files });
      }
      if (path.includes('/duplicate') && init?.method === 'POST') {
        return Promise.resolve({ project: { id: 'copy-9' } });
      }
      if (path.includes('/swap-dataset') && init?.method === 'POST') {
        expect(JSON.parse(String(init.body || '{}')).dataset_id).toBe(datasetId);
        return Promise.resolve({ ok: true, dataset_id: datasetId });
      }
      return Promise.resolve({});
    });

    render(
      <ShareDuplicateMarketDialog
        projectId="p1"
        projectName={name}
        activeDatasetId="ds-active"
        onClose={() => undefined}
        onDone={onDone}
      />
    );

    expect(
      await screen.findByRole('heading', { name: 'Duplicate for another market' })
    ).toBeInTheDocument();
    const select = await screen.findByLabelText('Data file');
    fireEvent.change(select, { target: { value: datasetId } });
    expect((select as HTMLSelectElement).value).toBe(datasetId);
    expect(screen.getByText(pickLabel)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate and publish' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('copy-9'));
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/p1/duplicate',
      expect.objectContaining({ method: 'POST' })
    );
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/copy-9/swap-dataset',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
