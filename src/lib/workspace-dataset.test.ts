import {
  getDatasetIdFromTab,
  loadedColumnsForDataset,
  resolveDialogDataset,
  resolveSpreadsheetContextTab,
  resolveWorkspaceDatasetId,
} from './workspace-dataset';
import { ViewType, type Tab } from '@/stores/tabs-store';

describe('resolveWorkspaceDatasetId', () => {
  const datasetId = '11111111-1111-4111-8111-111111111111';
  const projectId = '22222222-2222-4222-8222-222222222222';

  const tab: Tab = {
    id: 'tab-1',
    name: 'data.csv',
    type: 'spreadsheet' as Tab['type'],
    content: '',
    isDirty: false,
    data: {
      filePath: projectId,
      fileId: datasetId,
      initialColumns: [{ id: 'Age', accessor: 'Age', header: 'Age', width: 80, type: 'numeric' }],
      initialData: [{ Age: 25 }],
    },
  };

  it('prefers explicit datasetId on tab data', () => {
    expect(
      getDatasetIdFromTab({
        ...tab,
        data: { ...tab.data, datasetId, fileId: '33333333-3333-4333-8333-333333333333' },
      })
    ).toBe(datasetId);
  });

  it('falls back to fileId when filePath is project id', () => {
    expect(getDatasetIdFromTab(tab)).toBe(datasetId);
    expect(
      resolveWorkspaceDatasetId({
        tab,
        projectId,
        fileSystem: [{ fileId: datasetId }],
      })
    ).toBe(datasetId);
  });

  it('reads sourceDatasetId from an analysis result tab', () => {
    const report: Tab = {
      id: 'tab-report',
      name: 'One-Way ANOVA',
      type: ViewType.ANALYSIS_RESULT,
      content: '',
      isDirty: false,
      path: datasetId,
      data: {
        sourceDatasetId: datasetId,
        filePath: datasetId,
      },
    };
    expect(getDatasetIdFromTab(report)).toBe(datasetId);
  });

  it('finds the sheet when a report tab is active so wizards keep the schema', () => {
    const sheet = tab;
    const report: Tab = {
      id: 'tab-report',
      name: 'One-Way ANOVA',
      type: ViewType.ANALYSIS_RESULT,
      content: '',
      isDirty: false,
      path: datasetId,
      data: { sourceDatasetId: datasetId, filePath: datasetId },
    };
    expect(resolveSpreadsheetContextTab([sheet, report], report)).toEqual(sheet);
    const moved = {
      ...sheet,
      data: {
        ...sheet.data,
        datasetId: '44444444-4444-4444-8444-444444444444',
        filePath: '44444444-4444-4444-8444-444444444444',
      },
    };
    expect(resolveSpreadsheetContextTab([moved, report], report)).toEqual(moved);
    expect(resolveWorkspaceDatasetId({ tab: report, fileSystem: [{ fileId: datasetId }] })).toBe(
      datasetId
    );
  });
});

describe('resolveDialogDataset', () => {
  const ids = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
  ];
  const sheet = (datasetId: string, columns: string[] = []): Tab => ({
    id: `sheet-${datasetId.slice(0, 4)}`,
    name: 'data',
    type: ViewType.SPREADSHEET,
    content: '',
    isDirty: false,
    path: datasetId,
    data: {
      datasetId,
      initialColumns: columns.map(id => ({
        id,
        accessor: id,
        header: id,
        width: 80,
        type: 'text',
      })),
      initialData: [],
    },
  });
  const other = (type: Tab['type']): Tab => ({
    id: 'other',
    name: 'Other',
    type,
    content: '',
    isDirty: false,
  });

  it('uses the project active dataset whichever tab is in front', () => {
    for (const active of [sheet(ids[1]), other(ViewType.ANALYSIS_REPORT), undefined]) {
      const tabs = [sheet(ids[1])];
      const { datasetId } = resolveDialogDataset({
        tabs,
        activeTab: active,
        activeDatasetId: ids[0],
      });
      expect(datasetId).toBe(ids[0]);
    }
  });

  it('falls back to the open sheet, then the project file, without an active dataset', () => {
    const tabs = [sheet(ids[2])];
    expect(resolveDialogDataset({ tabs, activeTab: tabs[0] }).datasetId).toBe(ids[2]);
    expect(
      resolveDialogDataset({
        tabs: [],
        activeTab: undefined,
        projectId: ids[0],
        fileSystem: [{ fileId: ids[1] }],
      }).datasetId
    ).toBe(ids[1]);
    expect(resolveDialogDataset({ tabs: [], activeTab: undefined }).datasetId).toBeNull();
  });

  it('ignores an active dataset that is not an id', () => {
    const tabs = [sheet(ids[2])];
    expect(
      resolveDialogDataset({ tabs, activeTab: tabs[0], activeDatasetId: 'not-an-id' }).datasetId
    ).toBe(ids[2]);
  });
});

describe('loadedColumnsForDataset', () => {
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';
  const sheet = (datasetId: string, columns: string[]): Tab => ({
    id: `sheet-${datasetId.slice(0, 4)}`,
    name: 'data',
    type: ViewType.SPREADSHEET,
    content: '',
    isDirty: false,
    data: {
      datasetId,
      initialColumns: columns.map(id => ({
        id,
        accessor: id,
        header: id,
        width: 80,
        type: 'text',
      })),
      initialData: [],
    },
  });

  it('reads the loaded sheet of that dataset only, hiding lineage columns', () => {
    const tabs = [sheet(a, ['q1', '_weight', 'q2']), sheet(b, ['x'])];
    const hidden = new Set(['_weight']);
    expect(loadedColumnsForDataset(tabs, a, hidden)).toEqual(['q1', 'q2']);
    expect(loadedColumnsForDataset(tabs, b)).toEqual(['x']);
  });

  it('is empty when no loaded sheet holds columns for the dataset', () => {
    expect(loadedColumnsForDataset([sheet(a, [])], a)).toEqual([]);
    expect(loadedColumnsForDataset([sheet(b, ['x'])], a)).toEqual([]);
    expect(loadedColumnsForDataset([sheet(a, ['q'])], null)).toEqual([]);
  });
});
