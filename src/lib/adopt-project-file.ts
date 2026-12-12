import {
  announceProjectVersionRestored,
  setProjectActiveDataset,
} from '@/lib/dataset-version-undo';
import { useAnalysisSetupStore } from '@/stores/analysis-setup-store';

/**
 * Put one project file in use for Chat, Tables, Details and Analyses.
 * Tables File picker and open-saved-table switches must call this — a local
 * `chosen` alone leaves Chat on the previous active version (TEN-163 C7 QA).
 */
export async function adoptProjectFile(projectId: string, datasetId: string): Promise<string> {
  const project = String(projectId || '').trim();
  const next = String(datasetId || '').trim();
  if (!project || !next) return next;
  await setProjectActiveDataset(project, next);
  useAnalysisSetupStore.getState().setWorkspaceDatasetId(next);
  announceProjectVersionRestored(project, next);
  return next;
}

/** Tables File / open-saved-table: local chosen plus project in-use adopt. */
export function tablesAdoptFile(opts: {
  projectId: string | null | undefined;
  datasetId: string;
  setChosen: (id: string) => void;
  adopt?: (projectId: string, datasetId: string) => Promise<string>;
}): void {
  const id = String(opts.datasetId || '').trim();
  if (!id) return;
  opts.setChosen(id);
  const projectId = String(opts.projectId || '').trim();
  if (!projectId) return;
  void (opts.adopt || adoptProjectFile)(projectId, id);
}
