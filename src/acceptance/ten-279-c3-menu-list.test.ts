import { filterAnalysisItems, getAllAnalysisItems } from '@/configs/analysis-config/utils';
import { maxdiffAnalyzeBody, suggestChoiceRoles } from '@/lib/choice-roles';

describe('TEN-279 C3 Analyses → MaxDiff menu path', () => {
  it('lists exactly one MaxDiff entry when searching MaxDiff', () => {
    const names = filterAnalysisItems(getAllAnalysisItems(), 'MaxDiff').map(item => item.name);
    expect(names).toEqual(['MaxDiff']);
  });

  it('does not map best, worst, shown, or weight from the column name', () => {
    const columns = ['md_t1_best', 'md_t1_worst', 'md_t1_shown1', 'design_weight', 'wt'];
    const roles = suggestChoiceRoles(columns);
    expect(roles.md_t1_best).toBe('attribute');
    expect(roles.md_t1_worst).toBe('attribute');
    expect(roles.md_t1_shown1).toBe('attribute');
    expect(roles.design_weight).toBe('attribute');
    expect(roles.wt).toBe('attribute');
  });

  it('runs MaxDiff from the roles the user marked, including a stamped weight', () => {
    const columns = [
      { name: 'md_t1_best' },
      { name: 'md_t1_worst' },
      { name: 'md_t1_shown1' },
      { name: 'mass', column_kind: 'weight' },
    ];
    const suggested = suggestChoiceRoles(columns);
    expect(suggested.mass).toBe('weight');
    const roles = {
      ...suggested,
      md_t1_best: 'best' as const,
      md_t1_worst: 'worst' as const,
      md_t1_shown1: 'shown' as const,
    };
    const run = maxdiffAnalyzeBody({
      roles,
      columns: columns.map(column => column.name),
      items: '',
      individual: false,
      savedOp: 'maxdiff_count',
    });
    expect(run.op).toBe('maxdiff_count');
    expect(run.body.best_column).toBe('md_t1_best');
    expect(run.body.worst_column).toBe('md_t1_worst');
    expect(run.body.weight_column).toBe('mass');
    expect(run.body.set_columns).toEqual(['md_t1_shown1']);
  });
});
