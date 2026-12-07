import { adoptMenuSegmentVersion } from './adopt-menu-segment-version';
import { adoptDerivedDataset, segmentVersionFromAnalyzeResult } from './adopt-derived-dataset';
import {
  announceProjectVersionRestored,
  showDatasetVersionUndoToast,
} from './dataset-version-undo';
import { flowJson } from './flow-api';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

jest.mock('./adopt-derived-dataset', () => {
  const actual = jest.requireActual('./adopt-derived-dataset');
  return {
    ...actual,
    adoptDerivedDataset: jest.fn(() => true),
  };
});

jest.mock('./dataset-version-undo', () => ({
  announceProjectVersionRestored: jest.fn(),
  showDatasetVersionUndoToast: jest.fn(),
}));

jest.mock('./flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({})),
}));

const adopt = adoptDerivedDataset as jest.Mock;
const toast = showDatasetVersionUndoToast as jest.Mock;
const announce = announceProjectVersionRestored as jest.Mock;
const patch = flowJson as jest.Mock;

describe('adoptMenuSegmentVersion', () => {
  beforeEach(() => {
    adopt.mockClear();
    toast.mockClear();
    announce.mockClear();
    patch.mockClear();
    useAnalysisSetupStore.setState({ workspaceDatasetId: 'parent-file' });
  });

  it.each([
    [
      'cluster',
      {
        saved_column: 'Attitude segments (3)',
        segment_dataset_id: 'v-cluster-3',
        cluster_sizes: { '0': 10, '1': 12, '2': 8 },
      },
      'Attitude segments (3)',
      'v-cluster-3',
    ],
    [
      'dbscan',
      {
        saved_column: 'Spend groups',
        saved_dataset_id: 'v-dbscan',
        segment_labels: ['Dense', 'Noise'],
      },
      'Spend groups',
      'v-dbscan',
    ],
    [
      'latent class',
      {
        saved_column: 'Classes (4)',
        derived_dataset_id: 'v-lca-4',
        class_size_rows: [
          ['1', 20],
          ['2', 25],
        ],
      },
      'Classes (4)',
      'v-lca-4',
    ],
  ])(
    'switches to the %s membership version and offers Undo',
    async (_label, result, column, nextId) => {
      expect(
        adoptMenuSegmentVersion({
          projectId: 'proj-1',
          previousDatasetId: 'parent-file',
          result,
        })
      ).toBe(true);

      expect(patch).toHaveBeenCalledWith('/api/projects/proj-1', {
        method: 'PATCH',
        body: JSON.stringify({ active_dataset_id: nextId }),
      });
      await Promise.resolve();
      await Promise.resolve();

      expect(useAnalysisSetupStore.getState().workspaceDatasetId).toBe(nextId);
      expect(adopt).toHaveBeenCalledWith({ dataset_id: nextId });
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'proj-1',
          previousDatasetId: 'parent-file',
          currentDatasetId: nextId,
          title: `Now working in the file with ${column}`,
        })
      );
      expect(announce).toHaveBeenCalledWith('proj-1', nextId);
    }
  );

  it.each([
    ['no project', { projectId: '', previousDatasetId: 'parent', result: { saved_column: 'A' } }],
    [
      'no new version',
      {
        projectId: 'proj-1',
        previousDatasetId: 'parent',
        result: { cluster_sizes: { '0': 4 } },
      },
    ],
    [
      'already on that version',
      {
        projectId: 'proj-1',
        previousDatasetId: 'same',
        result: {
          saved_column: 'Seg',
          segment_dataset_id: 'same',
          cluster_sizes: { '0': 1 },
        },
      },
    ],
    [
      'declined save',
      {
        projectId: 'proj-1',
        previousDatasetId: 'parent',
        result: { membership_declined: true, cluster_sizes: { '0': 2 } },
      },
    ],
  ])('does nothing when %s', (_label, opts) => {
    expect(adoptMenuSegmentVersion(opts as Parameters<typeof adoptMenuSegmentVersion>[0])).toBe(
      false
    );
    expect(patch).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('segmentVersionFromAnalyzeResult (menu shapes)', () => {
  it.each([
    [
      { saved_column: 'Trust segments (2)', segment_dataset_id: 'a', cluster_sizes: { '0': 1 } },
      { datasetId: 'a', column: 'Trust segments (2)' },
    ],
    [
      {
        saved_column: 'Noise-aware groups',
        saved_dataset_id: 'b',
        segment_labels: ['A', 'Noise'],
      },
      { datasetId: 'b', column: 'Noise-aware groups' },
    ],
    [
      { saved_column: 'Classes (5)', derived_dataset_id: 'c', class_size_rows: [['1', 3]] },
      { datasetId: 'c', column: 'Classes (5)' },
    ],
  ])('reads the saved version from a menu envelope result', (result, expected) => {
    expect(segmentVersionFromAnalyzeResult(result)).toEqual(expected);
  });

  it('ignores a frequencies result and a failed membership shape', () => {
    expect(
      segmentVersionFromAnalyzeResult({
        analysis_type: 'frequencies',
        derived_dataset_id: 'x',
      })
    ).toBeNull();
    expect(segmentVersionFromAnalyzeResult(null)).toBeNull();
    expect(segmentVersionFromAnalyzeResult(undefined)).toBeNull();
  });
});
