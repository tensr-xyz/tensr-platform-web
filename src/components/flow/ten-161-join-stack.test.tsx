import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { JoinFiles } from './join-files';
import { StackWaves } from './stack-waves';

function renderDialog(ui: ReactElement) {
  return render(
    <Dialog open>
      <DialogContent>{ui}</DialogContent>
    </Dialog>
  );
}

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async (url: string) => {
    const path = String(url);
    if ((path.includes('coffee') || path.includes('wave')) && path.includes('/metadata')) {
      return {
        columns: [
          { name: 'resp_id', label: 'Respondent ID' },
          { name: 'region', label: 'Region' },
          { name: 'sat', label: 'Satisfaction' },
        ],
      };
    }
    if (path.includes('cars') && path.includes('/metadata')) {
      return {
        columns: [
          { name: 'make', label: 'Make' },
          { name: 'model', label: 'Model' },
        ],
      };
    }
    if (path.includes('/projects')) return { projects: [] };
    return {};
  }),
}));

jest.mock('@/lib/dataset-data-ops', () => {
  const actual = jest.requireActual('@/lib/dataset-data-ops');
  return {
    ...actual,
    suggestJoinKeys: jest.fn(async () => ({ pairs: [] })),
    mergeDatasets: jest.fn(),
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

const coffee = {
  dataset_id: 'coffee',
  id: 'coffee',
  original_filename: 'coffee.csv',
  n_rows: 800,
  n_cols: 3,
  project_id: 'proj-1',
};

const cars = {
  dataset_id: 'cars',
  id: 'cars',
  original_filename: 'cars.csv',
  n_rows: 200,
  n_cols: 2,
  project_id: 'proj-1',
};

const coffeeCopy = {
  dataset_id: 'coffee-copy',
  id: 'coffee-copy',
  original_filename: 'coffee (1).csv',
  n_rows: 800,
  n_cols: 3,
  project_id: 'proj-1',
};

const wave = {
  dataset_id: 'wave',
  id: 'wave',
  original_filename: 'coffee-wave2.csv',
  n_rows: 820,
  n_cols: 3,
  project_id: 'proj-1',
};

function pickerChecked(name: string): boolean {
  const label = screen
    .getAllByText(name)
    .map(node => node.closest('label'))
    .find(node => node?.classList.contains('stack-file'));
  return label?.querySelector('button')?.getAttribute('data-state') === 'checked';
}

describe('TEN-161 Join and Stack defaults', () => {
  it('explains Join when the only pair shares no column, and leaves Join off', async () => {
    renderDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={[coffee, cars] as never}
        activeDatasetId="coffee"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    expect(await screen.findByText('No column is shared by both files')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show matched counts' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Join files' })).toBeDisabled();
  });

  it('opens Join on a file that shares a column, not the unrelated file listed second', async () => {
    renderDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={[coffee, cars, wave] as never}
        activeDatasetId="coffee"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Second file')).toHaveTextContent('coffee-wave2.csv');
    });
    expect(screen.queryByText('No column is shared by both files')).toBeNull();
  });

  it('does not start Stack on every file, including a duplicate upload', async () => {
    renderDialog(
      <StackWaves
        projectId="proj-1"
        datasets={[coffee, coffeeCopy, wave, cars] as never}
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    await screen.findByText('coffee-wave2.csv');
    await waitFor(() => expect(pickerChecked('coffee-wave2.csv')).toBe(true));
    expect(pickerChecked('coffee.csv')).toBe(true);
    expect(pickerChecked('coffee (1).csv')).toBe(false);
    expect(pickerChecked('cars.csv')).toBe(false);
  });

  it('does not offer Stack anyway when the picked files share no columns', async () => {
    renderDialog(
      <StackWaves
        projectId="proj-1"
        datasets={[coffee, cars] as never}
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    await screen.findByText('cars.csv');
    await waitFor(() => expect(pickerChecked('coffee.csv')).toBe(true));
    const carsBox = screen
      .getAllByText('cars.csv')
      .map(node => node.closest('label'))
      .find(node => node?.classList.contains('stack-file'))
      ?.querySelector('button');
    expect(carsBox).toBeTruthy();
    fireEvent.click(carsBox!);
    await waitFor(() => expect(pickerChecked('cars.csv')).toBe(true));

    expect(await screen.findByText(/share no columns/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stack anyway' })).toBeNull();
    expect(screen.getByRole('button', { name: /Stack 2 files/ })).toBeDisabled();
  });
});
