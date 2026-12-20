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

function derivedIdFromEnvelope(envelope: Record<string, unknown> | null | undefined): string {
  if (!envelope || typeof envelope !== 'object') return '';
  const top = String(envelope.derived_dataset_id || '').trim();
  if (top) return top;
  const derived = envelope.derived_dataset;
  if (derived && typeof derived === 'object') {
    const nested = String((derived as { dataset_id?: unknown }).dataset_id || '').trim();
    if (nested) return nested;
  }
  const result = envelope.result;
  if (result && typeof result === 'object') {
    return String((result as { derived_dataset_id?: unknown }).derived_dataset_id || '').trim();
  }
  return '';
}

/**
 * After a menu regression or ML run saves fitted values or similar columns,
 * switch the project to that working version so Responses shows the new columns.
 */
export function adoptMenuSavedVariables(opts: {
  projectId: string | null | undefined;
  previousDatasetId: string | null | undefined;
  envelope: Record<string, unknown> | null | undefined;
}): boolean {
  const projectId = String(opts.projectId || '').trim();
  const previous = String(opts.previousDatasetId || '').trim();
  const nextId = derivedIdFromEnvelope(opts.envelope);
  if (!projectId || !previous || !nextId || nextId === previous) return false;
  const saved = Array.isArray(opts.envelope?.saved_variables)
    ? (opts.envelope?.saved_variables as Array<{ label?: unknown; column?: unknown }>)
    : [];
  const first = saved[0];
  const column = String(first?.label || first?.column || '').trim() || 'the saved model variables';

  void flowJson(`/api/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify({ active_dataset_id: nextId }),
  }).then(() => {
    useAnalysisSetupStore.getState().setWorkspaceDatasetId(nextId);
    adoptDerivedDataset({ dataset_id: nextId });
    showDatasetVersionUndoToast({
      projectId,
      previousDatasetId: previous,
      currentDatasetId: nextId,
      title: `Now working in the file with ${column}`,
      description: 'Tables and Details list it. Undo goes back to the file before.',
      onRestored: id => announceProjectVersionRestored(projectId, id),
    });
    announceProjectVersionRestored(projectId, nextId);
  });
  return true;
}
