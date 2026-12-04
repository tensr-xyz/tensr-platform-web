import { create } from 'zustand';
import type { AnalysisKey } from '@/lib/analysis-definitions';
import { ANALYSIS_LABELS } from '@/lib/analysis-definitions';
import { isRetiredFromUi } from '@/lib/retired-from-ui';
import { recordRecentPaletteAction, recordRecentPaletteOp } from '@/lib/palette-recent';

export type UnavailableKind = 'roadmap' | 'retired';

type AnalysisSetupState = {
  setupOp: AnalysisKey | null;
  setupInitialBody: Record<string, unknown> | null;
  dialogName: string | null;
  dialogNonce: number;
  unavailableName: string | null;
  unavailableKind: UnavailableKind | null;
  commandPaletteOpen: boolean;
  /** The project's active dataset, set by the Flow shell so every dialog runs on it from any page. */
  workspaceDatasetId: string | null;
  setWorkspaceDatasetId: (datasetId: string | null) => void;
  lastRun: { op: string; runId: string; datasetId: string; nonce: number } | null;
  noteRun: (run: { op: string; runId: string; datasetId: string }) => void;
  openSetup: (op: AnalysisKey, initialBody?: Record<string, unknown> | null) => void;
  openSetupFromPalette: (op: AnalysisKey) => void;
  openDialog: (name: string, initialBody?: Record<string, unknown> | null) => void;
  openUnavailable: (featureName: string, kind?: UnavailableKind) => void;
  closeSetup: () => void;
  closeDialog: () => void;
  closeUnavailable: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  returnToCommandPalette: () => void;
};

function retiredUnavailable(op: AnalysisKey) {
  return {
    setupOp: null as AnalysisKey | null,
    setupInitialBody: null,
    dialogName: null,
    unavailableName: ANALYSIS_LABELS[op] || op,
    unavailableKind: 'retired' as const,
    commandPaletteOpen: false,
  };
}

export const useAnalysisSetupStore = create<AnalysisSetupState>(set => ({
  setupOp: null,
  setupInitialBody: null,
  dialogName: null,
  dialogNonce: 0,
  unavailableName: null,
  unavailableKind: null,
  commandPaletteOpen: false,
  workspaceDatasetId: null,
  setWorkspaceDatasetId: datasetId => set({ workspaceDatasetId: datasetId }),
  lastRun: null,
  noteRun: run => {
    recordRecentPaletteOp(run.op);
    set(state => ({ lastRun: { ...run, nonce: (state.lastRun?.nonce || 0) + 1 } }));
  },
  openSetup: (op, initialBody = null) => {
    if (!isRetiredFromUi(op)) recordRecentPaletteOp(op);
    set(
      isRetiredFromUi(op)
        ? retiredUnavailable(op)
        : {
            setupOp: op,
            setupInitialBody: initialBody,
            dialogName: null,
            unavailableName: null,
            unavailableKind: null,
            commandPaletteOpen: false,
          }
    );
  },
  openSetupFromPalette: op => {
    if (!isRetiredFromUi(op)) recordRecentPaletteOp(op);
    set(
      isRetiredFromUi(op)
        ? retiredUnavailable(op)
        : {
            setupOp: op,
            setupInitialBody: null,
            dialogName: null,
            unavailableName: null,
            unavailableKind: null,
            commandPaletteOpen: false,
          }
    );
  },
  openDialog: (name, initialBody = null) => {
    recordRecentPaletteAction(name);
    set(state => ({
      setupOp: null,
      setupInitialBody: initialBody,
      dialogName: name,
      dialogNonce: state.dialogNonce + 1,
      unavailableName: null,
      unavailableKind: null,
      commandPaletteOpen: false,
    }));
  },
  openUnavailable: (featureName, kind = 'roadmap') =>
    set({
      setupOp: null,
      dialogName: null,
      unavailableName: featureName,
      unavailableKind: kind,
      commandPaletteOpen: false,
    }),
  closeSetup: () => set({ setupOp: null, setupInitialBody: null }),
  closeDialog: () => set({ dialogName: null }),
  closeUnavailable: () => set({ unavailableName: null, unavailableKind: null }),
  setCommandPaletteOpen: open => set({ commandPaletteOpen: open }),
  returnToCommandPalette: () =>
    set({ setupOp: null, setupInitialBody: null, commandPaletteOpen: true }),
}));
