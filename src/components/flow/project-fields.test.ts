import {
  fieldLabelValue,
  loadProjectFields,
  parsePastedOptions,
  projectMatchesFieldFilter,
  resetProjectFieldsLoadCache,
  SUGGESTED_PROJECT_FIELDS,
} from './project-fields';
import { applyProjectFieldFilters, primaryFieldColumnName } from './project-fields-panel';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

describe('project fields helpers (TEN-306 C25)', () => {
  beforeEach(() => {
    resetProjectFieldsLoadCache();
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    flowJson.mockReset();
    flowJson.mockResolvedValue({ fields: [], suggested: ['Client'] });
  });

  it('dedupes three parallel loadProjectFields calls into one GET', async () => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as { flowJson: jest.Mock };
    await Promise.all([loadProjectFields(), loadProjectFields(), loadProjectFields()]);
    expect(flowJson).toHaveBeenCalledTimes(1);
    expect(flowJson).toHaveBeenCalledWith('/api/project-fields');
  });

  it('parses three spreadsheet paste shapes into option labels', () => {
    expect(parsePastedOptions('Alpha\nBeta\nGamma')).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(parsePastedOptions('Red\tGreen\tBlue')).toEqual(['Red', 'Green', 'Blue']);
    expect(parsePastedOptions('"North Hub","South Hub",East Hub')).toEqual([
      'North Hub',
      'South Hub',
      'East Hub',
    ]);
  });

  it('suggests Client Brand Market Method', () => {
    for (const name of ['Client', 'Brand', 'Market', 'Method']) {
      expect(SUGGESTED_PROJECT_FIELDS).toContain(name);
    }
  });

  it('matches single and multi filters without codes', () => {
    const defs = [
      {
        id: 'f1',
        name: 'Client',
        choice: 'single' as const,
        required: true,
        options: ['Harbour', 'Quay'],
      },
      {
        id: 'f2',
        name: 'Method',
        choice: 'multiple' as const,
        required: false,
        options: ['Survey', 'Interviews'],
      },
    ];
    const project = {
      fields: { Client: 'Harbour', Method: ['Survey', 'Interviews'] },
      field_values: { f1: 'Harbour', f2: ['Survey', 'Interviews'] },
    };
    expect(projectMatchesFieldFilter(project, defs, 'Client', 'Harbour')).toBe(true);
    expect(projectMatchesFieldFilter(project, defs, 'Client', 'Quay')).toBe(false);
    expect(projectMatchesFieldFilter(project, defs, 'Method', 'Interviews')).toBe(true);
    expect(fieldLabelValue(project.fields, 'Client')).toBe('Harbour');
    expect(primaryFieldColumnName(defs)).toBe('Client');
  });

  it('filters a project list by stacked field chips', () => {
    const defs = [
      {
        id: 'c',
        name: 'Client',
        choice: 'single' as const,
        required: false,
        options: ['A', 'B'],
      },
    ];
    const rows = [
      { id: '1', name: 'One', fields: { Client: 'A' } },
      { id: '2', name: 'Two', fields: { Client: 'B' } },
      { id: '3', name: 'Three', fields: { Client: 'A' } },
    ];
    expect(
      applyProjectFieldFilters(rows, defs, [{ field: 'Client', value: 'A' }]).map(r => r.name)
    ).toEqual(['One', 'Three']);
  });
});
