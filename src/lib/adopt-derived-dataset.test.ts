import {
  adoptDerivedDataset,
  codingDerivedDatasetIdFromToolResults,
  createdDatasetFromToolResults,
  derivedDatasetFromToolResults,
  derivedWorkspacePath,
  editedVersionFromToolResults,
  segmentVersionFromAnalyzeResult,
  segmentVersionFromToolResults,
  spreadsheetPatchFromDerivedDataset,
  toolResultsSavedWorkingVersion,
  userFacingSchemaColumns,
  weightingDerivedDatasetIdFromToolResults,
} from './adopt-derived-dataset';
import type { TabData } from '@/stores/tabs-store';
import { useChatStore } from '@/stores/chat-store';

const tabs: Array<Record<string, unknown>> = [];
let activeTabId = '';
const mockProjectState: {
  currentProject: { id: string } | null;
  importData: null;
  fileSystem: unknown[];
} = {
  currentProject: null,
  importData: null,
  fileSystem: [],
};

jest.mock('@/stores/tabs-store', () => ({
  ViewType: { SPREADSHEET: 'spreadsheet' },
  useTabsStore: {
    getState: () => ({
      get tabs() {
        return tabs;
      },
      get activeTabId() {
        return activeTabId;
      },
      addTab(tab: Record<string, unknown>) {
        const id = 'sheet-1';
        tabs.push({ ...tab, id, type: 'spreadsheet' });
        activeTabId = id;
      },
      updateTab(id: string, updates: Record<string, unknown>) {
        const tab = tabs.find(item => item.id === id);
        if (tab) Object.assign(tab, updates);
      },
      setActiveTab(id: string) {
        activeTabId = id;
      },
    }),
  },
}));

jest.mock('@/stores/project-store', () => ({
  useProjectStore: {
    getState: () => mockProjectState,
  },
}));

describe('spreadsheetPatchFromDerivedDataset', () => {
  const parentId = '11111111-1111-4111-8111-111111111111';
  const derivedId = 'e5d1c555-9f80-497d-b0fb-2bfa07983d4c';

  const current: TabData = {
    datasetId: parentId,
    filePath: parentId,
    initialColumns: [
      { id: 'Pos', accessor: 'Pos', header: 'Pos', width: 80, type: 'string' },
      { id: 'PTS', accessor: 'PTS', header: 'PTS', width: 80, type: 'numeric' },
    ],
    initialData: [{ Pos: 'PG', PTS: 18 }],
    totalRows: 1,
    totalColumns: 2,
  };

  it('points the tab at the derived dataset and adds PosGroup without a workspace remount payload', () => {
    const patch = spreadsheetPatchFromDerivedDataset(current, {
      dataset_id: derivedId,
      original_filename: "NBA Per-Game Stats ('23-24)_recoded.csv",
      n_rows: 505,
      n_cols: 32,
      preview: {
        variable_names: ['Pos', 'PTS', 'PosGroup', '_row_uid'],
        headers: ['Pos', 'PTS', 'Pos (recode)', '_row_uid'],
        rows: [['PG', 18, 'Guard', 'uid-1']],
        columns: [
          { name: 'Pos', type: 'string' },
          { name: 'PTS', type: 'numeric' },
          { name: 'PosGroup', type: 'string', label: 'Pos (recode)' },
          { name: '_row_uid', type: 'string' },
        ],
      },
    });

    expect(patch.datasetId).toBe(derivedId);
    expect(patch.filePath).toBe(derivedId);
    expect(patch.totalRows).toBe(505);
    expect(patch.initialColumns?.map(c => c.id)).toEqual(['Pos', 'PTS', 'PosGroup']);
    expect(patch.initialColumns?.find(c => c.id === 'PosGroup')?.header).toBe('Pos (recode)');
    expect(patch.initialData?.[0]).toEqual({ Pos: 'PG', PTS: 18, PosGroup: 'Guard' });
    expect(patch.initialData?.[0]).not.toHaveProperty('_row_uid');
  });

  it('still switches dataset id when preview is missing', () => {
    const patch = spreadsheetPatchFromDerivedDataset(current, { dataset_id: derivedId });
    expect(patch.datasetId).toBe(derivedId);
    expect(patch.initialColumns).toEqual(current.initialColumns);
  });
});

describe('userFacingSchemaColumns', () => {
  it('drops lineage internals so analysis pickers cannot select _row_uid', () => {
    const cols = userFacingSchemaColumns([
      { name: 'Pos', type: 'categorical', missing_count: 0 },
      { name: '_row_uid', type: 'categorical', missing_count: 0 },
      { name: '_weight', type: 'numeric', missing_count: 0 },
      { name: '_source_row_uids', type: 'string', missing_count: 0 },
      { name: 'Age', type: 'numeric', missing_count: 0 },
    ]);
    expect(cols.map(c => c.name)).toEqual(['Pos', 'Age']);
  });
});

describe('adoptDerivedDataset', () => {
  beforeEach(() => {
    tabs.splice(0, tabs.length);
    activeTabId = '';
  });

  it('opens a sheet on this page when none is open, instead of navigating away', () => {
    const replace = jest
      .spyOn(History.prototype, 'replaceState')
      .mockImplementation(() => undefined);
    expect(
      adoptDerivedDataset({
        dataset_id: 'e5d1c555-9f80-497d-b0fb-2bfa07983d4c',
        original_filename: 'cars_EN + FR',
        n_rows: 20,
      })
    ).toBe(true);
    expect(tabs).toHaveLength(1);
    expect(tabs[0].name).toBe('cars_EN + FR');
    expect(activeTabId).toBe('sheet-1');
    expect(replace).toHaveBeenCalled();
    expect(String(replace.mock.calls[0][2])).toContain('/workspace/dataset/e5d1c555');
    replace.mockRestore();
  });

  it('keeps the open thread against the derived dataset after later messages', () => {
    mockProjectState.currentProject = { id: 'parent-project' };
    useChatStore.setState({ projects: {} });
    useChatStore.getState().initializeSession('parent-project');
    const messageId = useChatStore.getState().addMessage('parent-project', {
      role: 'assistant',
      content: 'Stacked.',
      timestamp: new Date(),
    });
    const replace = jest
      .spyOn(History.prototype, 'replaceState')
      .mockImplementation(() => undefined);
    expect(
      adoptDerivedDataset({
        dataset_id: 'e5d1c555-9f80-497d-b0fb-2bfa07983d4c',
        original_filename: 'cars_EN + FR',
      })
    ).toBe(true);
    useChatStore.getState().updateMessage('parent-project', messageId, {
      content: 'Scan score 91.',
    });
    const derived = useChatStore.getState().projects['e5d1c555-9f80-497d-b0fb-2bfa07983d4c'];
    const messages = Object.values(derived.threads)[0].messages;
    expect(messages.map(message => message.content)).toEqual(['Scan score 91.']);
    replace.mockRestore();
    mockProjectState.currentProject = null;
    useChatStore.setState({ projects: {} });
  });
});

describe('derivedWorkspacePath', () => {
  it('does not use a Next.js navigation that remounts Workspace', () => {
    expect(derivedWorkspacePath('e5d1c555-9f80-497d-b0fb-2bfa07983d4c', 'nba_recoded.csv')).toBe(
      '/workspace/dataset/e5d1c555-9f80-497d-b0fb-2bfa07983d4c?name=nba_recoded.csv'
    );
  });
});

describe('toolResultsSavedWorkingVersion', () => {
  it('detects a raked working version from the slim stream payload', () => {
    expect(
      toolResultsSavedWorkingVersion([
        {
          name: 'run_analysis',
          derived_dataset_id: 'coffee-raked',
        },
      ])
    ).toBe(true);
  });

  it('ignores analysis turns that did not save a file', () => {
    expect(
      toolResultsSavedWorkingVersion([
        {
          name: 'run_analysis',
          result: { ok: true, analysis_type: 'descriptives' },
        },
      ])
    ).toBe(false);
  });
});

describe('codingDerivedDatasetIdFromToolResults', () => {
  it('returns the coded themes file so chat can put it in use', () => {
    expect(
      codingDerivedDatasetIdFromToolResults([
        {
          name: 'run_analysis',
          args: { analysis_type: 'code_open_text' },
          result: {
            ok: true,
            derived_dataset_id: 'themes-file',
            saved_label: 'Why that score? themes',
            out_column: 'reason_themes',
          },
        },
        {
          name: 'run_analysis',
          args: { analysis_type: 'banner_table' },
          result: { ok: true, derived_dataset_id: 'should-not-win' },
        },
      ])
    ).toBe('themes-file');
  });

  it('ignores non-coding turns', () => {
    expect(
      codingDerivedDatasetIdFromToolResults([
        {
          name: 'run_analysis',
          args: { analysis_type: 'rake' },
          result: { ok: true, derived_dataset_id: 'raked' },
        },
      ])
    ).toBeNull();
  });

  it.each([
    {
      name: 'score_sentiment',
      procedure: 'score_sentiment',
      derived_dataset_id: 'sentiment-file',
      code_frequency: [{ label: 'Positive', n: 10, percent: 70 }],
      sentiment_column: 'open_sentiment',
    },
    {
      name: 'score_sentiment',
      procedure: 'score_sentiment',
      result: {
        derived_dataset_id: 'classifier-file',
        code_frequency: [{ label: 'Mentions staff', n: 3, percent: 12.5 }],
        classified_column: 'open_mentions_staff',
      },
    },
    {
      name: 'run_analysis',
      procedure: 'score_sentiment',
      result: {
        ok: true,
        derived_dataset_id: 'emotion-file',
        sentiment_column: 'why_emotion',
      },
    },
  ])('adopts a scored sentiment/classifier file %#', entry => {
    expect(codingDerivedDatasetIdFromToolResults([entry])).toMatch(/-file$/);
  });
});

describe('weightingDerivedDatasetIdFromToolResults', () => {
  it('returns the raked file so chat can put it in use', () => {
    expect(
      weightingDerivedDatasetIdFromToolResults([
        {
          name: 'run_analysis',
          args: { analysis_type: 'rake' },
          result: {
            ok: true,
            derived_dataset_id: 'raked-file',
            weighting_efficiency: 0.876,
          },
        },
        {
          name: 'run_analysis',
          args: { analysis_type: 'frequencies' },
          result: { ok: true, derived_dataset_id: 'should-not-win' },
        },
      ])
    ).toBe('raked-file');
  });

  it('ignores non-weighting turns', () => {
    expect(
      weightingDerivedDatasetIdFromToolResults([
        {
          name: 'run_analysis',
          args: { analysis_type: 'code_open_text' },
          result: { ok: true, derived_dataset_id: 'themes' },
        },
      ])
    ).toBeNull();
  });
});

describe('derivedDatasetFromToolResults', () => {
  it('adopts an auto-persisted speed-cell table from data_edit', () => {
    const payload = derivedDatasetFromToolResults([
      {
        name: 'data_edit',
        result: {
          ok: true,
          executed: true,
          apply_to_ui: true,
          derived_dataset_id: 'e49b16bd-2045-4879-8399-ab949fb5efd4',
          n_rows: 45,
          derived: {
            dataset_id: 'e49b16bd-2045-4879-8399-ab949fb5efd4',
            original_filename: 'wave.csv',
            n_rows: 45,
            n_cols: 6,
            preview: {
              variable_names: ['Interval', 'Pay', 'Session', 'Time_50', 'Time_90', 'Time_cv'],
              headers: ['Interval', 'Pay', 'Session', 'Time_50', 'Time_90', 'Time_cv'],
              rows: [['short', 'high', 1, 0.1, 0.4, 1.0]],
            },
          },
        },
      },
    ]);
    expect(payload?.dataset_id).toBe('e49b16bd-2045-4879-8399-ab949fb5efd4');
    expect(payload?.n_rows).toBe(45);
    expect(payload?.preview?.rows).toHaveLength(1);
  });

  it('opens the merged dataset from a chat merge plan, not the imported file', () => {
    const mergedId = '7b0c6a1e-0f3d-4d8e-9a55-3c2f1d9e8a10';
    const payload = derivedDatasetFromToolResults([
      {
        name: 'import_file',
        result: {
          ok: true,
          dataset_id: 'a1a1a1a1-0000-4000-8000-000000000001',
          derived_dataset_id: 'a1a1a1a1-0000-4000-8000-000000000001',
          role: 'merge_file',
        },
      },
      {
        name: 'run_analysis',
        result: {
          ok: true,
          executed: true,
          derived_dataset_id: mergedId,
          n_rows: 24,
          derived: {
            dataset_id: mergedId,
            original_filename: 'survey_wave1_merged.csv',
            n_rows: 24,
            n_cols: 8,
            preview: {
              variable_names: ['respondent_id', 'gender', 'income_band'],
              headers: ['respondent_id', 'gender', 'income_band'],
              rows: [[1001, 'Female', '<25k']],
            },
          },
        },
      },
    ]);
    expect(payload?.dataset_id).toBe(mergedId);
    expect(payload?.n_rows).toBe(24);
    expect(payload?.preview?.variable_names).toContain('income_band');
  });

  it('ignores analysis results that carry no dataset preview', () => {
    expect(
      derivedDatasetFromToolResults([
        {
          name: 'run_analysis',
          result: {
            ok: true,
            executed: true,
            derived_dataset_id: 'e49b16bd-2045-4879-8399-ab949fb5efd4',
          },
        },
      ])
    ).toBeNull();
  });

  it('does not replace the working wave with a response-speed summary table', () => {
    expect(
      derivedDatasetFromToolResults([
        {
          name: 'data_edit',
          result: {
            ok: true,
            executed: true,
            apply_to_ui: false,
            derived_dataset_id: 'e49b16bd-2045-4879-8399-ab949fb5efd4',
            n_rows: 45,
          },
        },
      ])
    ).toBeNull();
  });
});

describe('createdDatasetFromToolResults', () => {
  it('opens the dataset a chat stack created', () => {
    expect(
      createdDatasetFromToolResults([
        {
          procedure: 'stack',
          created_dataset: true,
          dataset_id: '3c0d9850-aaaa',
          original_filename: 'cars_EN + FR + DE',
          n_rows: 900,
        },
      ])
    ).toEqual({
      dataset_id: '3c0d9850-aaaa',
      original_filename: 'cars_EN + FR + DE',
      n_rows: 900,
    });
  });
});

describe('segmentVersionFromToolResults', () => {
  const saved = (id: string, column: string, extra: Record<string, unknown> = {}) => ({
    name: 'run_analysis',
    result: {
      ok: true,
      derived_dataset_id: id,
      result: {
        saved_column: column,
        segment_dataset_id: id,
        cluster_sizes: { '0': 10, '1': 12 },
        ...extra,
      },
    },
  });

  it.each([
    ['v-segments-2', 'Satisfaction segments (2)'],
    ['v-segments-3', 'Trust and value segments (3)'],
    ['v-segments-5', 'Segments (5)'],
  ])('returns the saved version %s and the variable name', (id, column) => {
    expect(segmentVersionFromToolResults([saved(id, column)])).toEqual({
      datasetId: id,
      column,
    });
  });

  it('takes the latest segmentation in the turn', () => {
    expect(
      segmentVersionFromToolResults([
        saved('first', 'A segments (2)'),
        saved('second', 'B segments (3)'),
      ])
    ).toEqual({ datasetId: 'second', column: 'B segments (3)' });
  });

  it('reads a latent class result that only lists class sizes', () => {
    expect(
      segmentVersionFromToolResults([
        {
          name: 'run_analysis',
          result: {
            ok: true,
            result: {
              saved_column: 'Classes (3)',
              saved_dataset_id: 'lca-file',
              class_size_rows: [['1', 20]],
            },
          },
        },
      ])
    ).toEqual({ datasetId: 'lca-file', column: 'Classes (3)' });
  });

  it.each([
    ['stream-seg-2', 'Spend segments (2)'],
    ['stream-seg-4', 'Brand attitude segments (4)'],
    ['stream-seg-3', 'Classes (3)'],
  ])('reads %s from the stream entry that drops the full result', (id, column) => {
    expect(
      segmentVersionFromToolResults([
        {
          name: 'run_analysis',
          derived_dataset_id: id,
          saved_column: column,
          segment_dataset_id: id,
        },
      ])
    ).toEqual({ datasetId: id, column });
  });

  it('ignores a stream entry with a column but no saved version', () => {
    expect(
      segmentVersionFromToolResults([{ name: 'run_analysis', saved_column: 'Themes' }])
    ).toBeNull();
  });

  it('ignores a run that saved nothing, a failed run and a non-segment save', () => {
    expect(
      segmentVersionFromToolResults([
        { name: 'run_analysis', result: { ok: true, result: { cluster_sizes: { '0': 4 } } } },
        {
          name: 'run_analysis',
          result: { ok: false, result: { saved_column: 'X', segment_dataset_id: 'x' } },
        },
        {
          name: 'run_analysis',
          result: { ok: true, derived_dataset_id: 'themes', result: { saved_column: 'Themes' } },
        },
      ])
    ).toBeNull();
    expect(segmentVersionFromToolResults(undefined)).toBeNull();
  });
});

describe('segmentVersionFromAnalyzeResult', () => {
  it.each([
    [
      'k-means style cluster',
      {
        saved_column: 'Satisfaction segments (3)',
        segment_dataset_id: 'menu-seg-3',
        cluster_sizes: { '0': 40, '1': 35, '2': 25 },
      },
      { datasetId: 'menu-seg-3', column: 'Satisfaction segments (3)' },
    ],
    [
      'density clusters with noise',
      {
        saved_column: 'Visit pattern groups',
        saved_dataset_id: 'menu-dbscan',
        segment_labels: ['Regular', 'Occasional', 'Noise'],
      },
      { datasetId: 'menu-dbscan', column: 'Visit pattern groups' },
    ],
    [
      'latent classes',
      {
        saved_column: 'Attitude classes (4)',
        derived_dataset_id: 'menu-lca-4',
        class_size_rows: [
          ['1', 50],
          ['2', 40],
          ['3', 30],
          ['4', 20],
        ],
      },
      { datasetId: 'menu-lca-4', column: 'Attitude classes (4)' },
    ],
  ])('reads a %s save from the menu analyze envelope', (_label, result, expected) => {
    expect(segmentVersionFromAnalyzeResult(result)).toEqual(expected);
  });

  it.each([
    ['no membership variable', { cluster_sizes: { '0': 10 }, n_clusters: 2 }],
    ['column without a version id', { saved_column: 'Segments (2)', cluster_sizes: { '0': 1 } }],
    ['non-segment analysis with a derived id', { saved_column: 'Themes', derived_dataset_id: 't' }],
  ])('ignores %s', (_label, result) => {
    expect(segmentVersionFromAnalyzeResult(result)).toBeNull();
  });
});

describe('editedVersionFromToolResults', () => {
  const edit = (operation: string, id: string, extra: Record<string, unknown> = {}) => ({
    name: 'data_edit',
    result: { ok: true, executed: true, operation, derived_dataset_id: id, ...extra },
  });

  it.each([
    ['recode', 'v-recoded'],
    ['label_edit', 'v-labels'],
    ['compute', 'v-computed'],
    ['create_variables', 'v-created'],
    ['filter_from_answers', 'v-filter'],
    ['filter_apply', 'v-filtered'],
    ['set_dont_know_missing', 'v-missing'],
  ])('returns the saved version for a %s', (operation, id) => {
    expect(editedVersionFromToolResults([edit(operation, id)])).toBe(id);
  });

  it('takes the latest edit in the turn', () => {
    expect(editedVersionFromToolResults([edit('recode', 'first'), edit('compute', 'second')])).toBe(
      'second'
    );
  });

  it('reads a version that sits on the nested derived result', () => {
    expect(
      editedVersionFromToolResults([
        {
          name: 'data_edit',
          result: {
            ok: true,
            executed: true,
            operation: 'recode',
            derived: { dataset_id: 'nested' },
          },
        },
      ])
    ).toBe('nested');
  });

  it.each([
    ['a plan that was not run', { executed: false }],
    ['a refused edit', { ok: false }],
    ['an edit that asked not to change the sheet', { apply_to_ui: false }],
    ['an operation that saves no version of the data', { operation: 'prep_playbook' }],
  ])('ignores %s', (_label, extra) => {
    expect(editedVersionFromToolResults([edit('recode', 'v-x', extra)])).toBeNull();
  });

  it('ignores an analysis and an empty turn', () => {
    expect(
      editedVersionFromToolResults([
        { name: 'run_analysis', result: { ok: true, executed: true, derived_dataset_id: 'v-a' } },
      ])
    ).toBeNull();
    expect(editedVersionFromToolResults(undefined)).toBeNull();
    expect(editedVersionFromToolResults([])).toBeNull();
  });
});
