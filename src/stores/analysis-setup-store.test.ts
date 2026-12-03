import { readRecentPaletteActions } from '@/lib/palette-recent';
import { useAnalysisSetupStore } from './analysis-setup-store';

describe('analysis-setup-store retired ops', () => {
  beforeEach(() => {
    useAnalysisSetupStore.setState({
      setupOp: null,
      setupInitialBody: null,
      dialogName: null,
      unavailableName: null,
      unavailableKind: null,
      commandPaletteOpen: false,
    });
  });

  it('opens a wizard for restored ops that used to be retired', () => {
    useAnalysisSetupStore.getState().openSetup('mcnemar');
    const state = useAnalysisSetupStore.getState();
    expect(state.setupOp).toBe('mcnemar');
    expect(state.unavailableName).toBeNull();
    expect(state.unavailableKind).toBeNull();
  });

  it('still opens a wizard for a live analysis', () => {
    useAnalysisSetupStore.getState().openSetup('descriptives');
    expect(useAnalysisSetupStore.getState().setupOp).toBe('descriptives');
    expect(useAnalysisSetupStore.getState().unavailableName).toBeNull();
  });

  it('opens a wizard for LCA from the palette path', () => {
    useAnalysisSetupStore.getState().openSetupFromPalette('latent_class_analysis');
    expect(useAnalysisSetupStore.getState().setupOp).toBe('latent_class_analysis');
    expect(useAnalysisSetupStore.getState().unavailableKind).toBeNull();
  });
});

describe('analysis-setup-store recent actions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('records an analysis opened from any entry point, newest first', () => {
    const store = useAnalysisSetupStore.getState();
    store.openSetup('descriptives');
    store.openSetupFromPalette('frequencies');
    store.openDialog('Custom Tables');
    expect(readRecentPaletteActions().map(row => row.name)).toEqual([
      'Custom Tables',
      'op:frequencies',
      'op:descriptives',
    ]);
  });

  it('records an analysis run from chat, and does not repeat it', () => {
    const store = useAnalysisSetupStore.getState();
    store.noteRun({ op: 'chi_square', runId: 'r1', datasetId: 'd1' });
    store.noteRun({ op: 'chi_square', runId: 'r2', datasetId: 'd1' });
    expect(readRecentPaletteActions().map(row => row.name)).toEqual(['op:chi_square']);
  });
});
