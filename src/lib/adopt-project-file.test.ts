import { adoptProjectFile, tablesAdoptFile } from '@/lib/adopt-project-file';
import {
  announceProjectVersionRestored,
  setProjectActiveDataset,
} from '@/lib/dataset-version-undo';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

jest.mock('@/lib/dataset-version-undo', () => ({
  announceProjectVersionRestored: jest.fn(),
  setProjectActiveDataset: jest.fn(() => Promise.resolve('v-next')),
}));

const setActive = setProjectActiveDataset as jest.Mock;
const announce = announceProjectVersionRestored as jest.Mock;

describe('adoptProjectFile (TEN-163 C7 version-sync)', () => {
  beforeEach(() => {
    setActive.mockClear();
    announce.mockClear();
    useAnalysisSetupStore.setState({ workspaceDatasetId: 'v-old' });
  });

  it.each([
    ['weighted working copy', 'proj-a', 'ds-weighted'],
    ['create-variables tip', 'proj-b', 'ds-create-vars'],
    ['earlier restored tip', 'proj-c', 'ds-restored'],
  ])('PATCH + announce + workspace for %s', async (_label, projectId, datasetId) => {
    await adoptProjectFile(projectId, datasetId);
    expect(setActive).toHaveBeenCalledWith(projectId, datasetId);
    expect(announce).toHaveBeenCalledWith(projectId, datasetId);
    expect(useAnalysisSetupStore.getState().workspaceDatasetId).toBe(datasetId);
  });

  it('no-ops when project or dataset is blank', async () => {
    await adoptProjectFile('', 'ds-1');
    await adoptProjectFile('proj-1', '  ');
    expect(setActive).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });
});

describe('tablesAdoptFile (TEN-163 C7 Tables File picker)', () => {
  it.each([
    ['File list pick', 'p1', 'file-b'],
    ['open saved table on another file', 'p2', 'file-other'],
    ['weight-derived adopt path', 'p3', 'file-weighted'],
  ])('%s sets chosen and adopts in-use', async (_label, projectId, datasetId) => {
    const setChosen = jest.fn();
    const adopt = jest.fn(() => Promise.resolve(datasetId));
    tablesAdoptFile({ projectId, datasetId, setChosen, adopt });
    expect(setChosen).toHaveBeenCalledWith(datasetId);
    expect(adopt).toHaveBeenCalledWith(projectId, datasetId);
  });

  it('still sets chosen when the project id is missing (local preview)', () => {
    const setChosen = jest.fn();
    const adopt = jest.fn();
    tablesAdoptFile({ projectId: '', datasetId: 'local-only', setChosen, adopt });
    expect(setChosen).toHaveBeenCalledWith('local-only');
    expect(adopt).not.toHaveBeenCalled();
  });
});
