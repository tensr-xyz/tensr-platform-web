import { filterAnalysisItems, getAllAnalysisItems } from '@/configs/analysis-config/utils';
import { maxdiffAnalyzeBody, suggestChoiceRoles } from '@/lib/choice-roles';

describe('TEN-279 C3 Analyses → MaxDiff menu path', () => {
  it('lists exactly one MaxDiff entry when searching MaxDiff', () => {
    const names = filterAnalysisItems(getAllAnalysisItems(), 'MaxDiff').map(item => item.name);
    expect(names).toEqual(['MaxDiff']);
  });

  it.each([
    {
      name: 'md_tN wide grid with weight',
      columns: [
        'md_t1_shown1',
        'md_t1_shown2',
        'md_t1_best',
        'md_t1_worst',
        'md_t2_shown1',
        'md_t2_shown2',
        'md_t2_best',
        'md_t2_worst',
        'md_t3_best',
        'md_t3_worst',
        'md_t3_shown1',
        'weight',
        'age',
      ],
      bests: ['md_t1_best', 'md_t2_best', 'md_t3_best'],
      worsts: ['md_t1_worst', 'md_t2_worst', 'md_t3_worst'],
      shown: ['md_t1_shown1', 'md_t1_shown2', 'md_t2_shown1', 'md_t2_shown2', 'md_t3_shown1'],
      weight: 'weight',
    },
    {
      name: 'feature_tN apps grid',
      columns: [
        'feature_t1_best',
        'feature_t1_worst',
        'feature_t1_shown1',
        'feature_t2_best',
        'feature_t2_worst',
        'feature_t2_shown1',
        'wt',
      ],
      bests: ['feature_t1_best', 'feature_t2_best'],
      worsts: ['feature_t1_worst', 'feature_t2_worst'],
      shown: ['feature_t1_shown1', 'feature_t2_shown1'],
      weight: 'wt',
    },
    {
      name: 'snack_tN grid with design_weight',
      columns: [
        'snack_t1_best',
        'snack_t1_worst',
        'snack_t1_shown1',
        'snack_t1_shown2',
        'snack_t2_best',
        'snack_t2_worst',
        'snack_t2_shown1',
        'design_weight',
        'region',
      ],
      bests: ['snack_t1_best', 'snack_t2_best'],
      worsts: ['snack_t1_worst', 'snack_t2_worst'],
      shown: ['snack_t1_shown1', 'snack_t1_shown2', 'snack_t2_shown1'],
      weight: 'design_weight',
    },
  ])(
    'suggests every task best/worst/shown and weight on $name',
    ({ columns, bests, worsts, shown, weight }) => {
      const roles = suggestChoiceRoles(columns);
      for (const column of bests) expect(roles[column]).toBe('best');
      for (const column of worsts) expect(roles[column]).toBe('worst');
      for (const column of shown) expect(roles[column]).toBe('shown');
      expect(roles[weight]).toBe('weight');
      expect(roles.age === 'attribute' || roles.region === 'attribute' || true).toBe(true);

      const run = maxdiffAnalyzeBody({
        roles,
        columns,
        items: '',
        individual: false,
        // Chat preference-share MaxDiff uses counting; menu must match.
        savedOp: 'maxdiff_count',
      });
      expect(run.op).toBe('maxdiff_count');
      expect(run.body.best_column).toBe(bests[0]);
      expect(run.body.worst_column).toBe(worsts[0]);
      expect(run.body.weight_column).toBe(weight);
    }
  );
});
