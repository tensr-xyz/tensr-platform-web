/**
 * QA 21 Dec Muse: Join opens on files with no shared ID and the picker stays
 * disabled; Stack ticks every project file, including duplicates, then offers
 * Stack anyway when 0 columns match.
 *
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { JoinFiles } from './join-files';
import { StackWaves } from './stack-waves';

const columnsByDataset: Record<string, { name: string; label: string }[]> = {
  'coffee-w1': [
    { name: 'id', label: 'Respondent ID' },
    { name: 'sat', label: 'Satisfaction' },
  ],
  'panel-weights': [
    { name: 'id', label: 'Respondent ID' },
    { name: 'weight', label: 'Panel weight' },
  ],
  comments: [
    { name: 'note', label: 'Comment' },
    { name: 'theme', label: 'Theme' },
  ],
  'cars-en': [
    { name: 'Q7', label: 'Brand' },
    { name: 'region', label: 'Region' },
  ],
};

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async (url: string) => {
    const id = Object.keys(columnsByDataset).find(key => String(url).includes(key));
    if (id && String(url).includes('/metadata')) return { columns: columnsByDataset[id] };
    if (String(url).includes('/metadata')) {
      return { columns: [{ name: 'q1', label: 'Q1' }] };
    }
    return {};
  }),
}));

jest.mock('@/lib/dataset-data-ops', () => {
  const actual = jest.requireActual('@/lib/dataset-data-ops');
  return {
    ...actual,
    suggestJoinKeys: jest.fn(async (left: string, right: string) => {
      if (
        (left === 'coffee-w1' && right === 'panel-weights') ||
        (left === 'panel-weights' && right === 'coffee-w1')
      ) {
        return { pairs: [{ left: 'id', right: 'id', matched: 10, share: 1, same_name: true }] };
      }
      return { pairs: [] };
    }),
    mergeDatasets: jest.fn(async () => ({ preview: true, merge_report: { row_count: 0 } })),
  };
});

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
}));

jest.mock('@/lib/dataset-version-undo', () => ({
  showDatasetVersionUndoToast: jest.fn(),
}));

jest.mock('@/components/flow/move-dataset', () => ({
  moveDatasetToProject: jest.fn(async () => undefined),
}));

function renderDialog(ui: React.ReactElement) {
  return render(
    <Dialog open>
      <DialogContent>{ui}</DialogContent>
    </Dialog>
  );
}

const joinFile = (id: string, name: string) => ({
  dataset_id: id,
  id,
  original_filename: name,
  n_rows: 100,
  n_cols: 2,
  created_at: '2026-12-01T10:00:00Z',
});

describe('Join files defaults (TEN-257, QA 21 Dec)', () => {
  it('does not open on the next listed file when that file shares no ID with the open file', async () => {
    renderDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={
          [
            joinFile('coffee-w1', 'coffee_wave1.sav'),
            joinFile('comments', 'open_ends.csv'),
            joinFile('panel-weights', 'panel_weights.csv'),
          ] as never
        }
        activeDatasetId="coffee-w1"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Second file' })).toHaveTextContent(
        'panel_weights.csv'
      );
    });
    expect(screen.getByRole('combobox', { name: 'ID column' })).not.toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'ID column' })).toHaveTextContent(/id/i);
  });

  it('explains a pair with no shared ID instead of leaving the ID picker disabled', async () => {
    renderDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={
          [
            joinFile('coffee-w1', 'coffee_wave1.sav'),
            joinFile('comments', 'open_ends.csv'),
          ] as never
        }
        activeDatasetId="coffee-w1"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    expect(await screen.findByText('No column is shared by both files')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'ID column' })).toBeNull();
  });
});

describe('Stack files defaults (TEN-257, QA 21 Dec)', () => {
  const files = [
    {
      dataset_id: 'coffee-w1',
      original_filename: 'coffee_wave1.sav',
      project_id: 'proj-1',
      n_rows: 800,
      n_cols: 15,
    },
    {
      dataset_id: 'coffee-w1-copy',
      original_filename: 'coffee_wave1.sav',
      project_id: 'proj-1',
      n_rows: 800,
      n_cols: 15,
    },
    ...Array.from({ length: 11 }, (_, index) => ({
      dataset_id: `other-${index}`,
      original_filename: `other_${index}.csv`,
      project_id: 'proj-1',
      n_rows: 20 + index,
      n_cols: 3,
    })),
    {
      dataset_id: 'cars-en',
      original_filename: 'cars_EN.sav',
      project_id: 'proj-1',
      n_rows: 300,
      n_cols: 2,
    },
  ];

  it('does not tick all 14 project files, including a duplicate upload', async () => {
    renderDialog(
      <StackWaves
        projectId="proj-1"
        datasets={files as never}
        activeDatasetId="coffee-w1"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    await waitFor(() => {
      const boxes = screen.getAllByRole('checkbox');
      const checked = boxes.filter(box => box.getAttribute('data-state') === 'checked');
      expect(boxes).toHaveLength(13);
      expect(checked).toHaveLength(1);
    });
    expect(screen.getAllByText('coffee_wave1.sav')).toHaveLength(1);
    expect(screen.queryByText(/0 of \d+ columns match/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stack anyway' })).toBeNull();
  });
});
