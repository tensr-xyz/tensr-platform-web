import { adoptDerivedDataset, segmentVersionFromAnalyzeResult } from '@/lib/adopt-derived-dataset';
import {
  announceProjectVersionRestored,
  showDatasetVersionUndoToast,
} from '@/lib/dataset-version-undo';
import { flowJson } from '@/lib/flow-api';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

/**
 * After a menu segmentation (cluster / DBSCAN / latent class) saves membership as a variable,
 * switch the project to that working version and offer Undo — same behaviour as chat.
 * Returns false when the run did not save a new version to switch to.
 */
export function adoptMenuSegmentVersion(opts: {
  projectId: string | null | undefined;
  previousDatasetId: string | null | undefined;
  result: Record<string, unknown> | null | undefined;
}): boolean {
  const projectId = String(opts.projectId || '').trim();
  const previous = String(opts.previousDatasetId || '').trim();
  const segment = segmentVersionFromAnalyzeResult(opts.result);
  if (!projectId || !previous || !segment || segment.datasetId === previous) return false;

  void flowJson(`/api/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify({ active_dataset_id: segment.datasetId }),
  }).then(() => {
    useAnalysisSetupStore.getState().setWorkspaceDatasetId(segment.datasetId);
    adoptDerivedDataset({ dataset_id: segment.datasetId });
    showDatasetVersionUndoToast({
      projectId,
      previousDatasetId: previous,
      currentDatasetId: segment.datasetId,
      title: `Now working in the file with ${segment.column}`,
      description: 'Tables and Details list it. Undo goes back to the file before.',
      onRestored: id => announceProjectVersionRestored(projectId, id),
    });
    announceProjectVersionRestored(projectId, segment.datasetId);
  });
  return true;
}
