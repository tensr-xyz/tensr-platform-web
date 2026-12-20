import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  CHOICE_VARIABLE_GROUPS,
  choiceVariablesBody,
  choiceVariablesProblem,
  conjointBodyFromRoles,
  maxdiffAnalyzeBody,
  rolesFromSavedChoiceBody,
  suggestChoiceRoles,
} from './choice-roles';

describe('choice column roles', () => {
  it('maps qa_cbc_long.csv and treats other long-format columns as attributes', () => {
    const header = readFileSync(path.join(__dirname, 'fixtures', 'qa_cbc_long.csv'), 'utf8')
      .split(/\r?\n/, 1)[0]
      .split(',');
    const roles = suggestChoiceRoles(header);
    expect(roles).toEqual({
      respondent: 'respondent',
      task: 'task',
      alternative: 'alternative',
      chosen: 'chosen',
      brand: 'attribute',
    });
    expect(suggestChoiceRoles(['best', 'worst', 'set_1', 'set_2', 'notes'])).toMatchObject({
      set_1: 'attribute',
      set_2: 'attribute',
      notes: 'attribute',
    });
  });

  it.each([
    {
      name: 'md_tN_best wide grid',
      columns: [
        'md_t1_shown1',
        'md_t1_shown2',
        'md_t1_best',
        'md_t1_worst',
        'md_t2_shown1',
        'md_t2_best',
        'md_t2_worst',
      ],
      best: 'md_t1_best',
      worst: 'md_t1_worst',
      allBest: ['md_t1_best', 'md_t2_best'],
      allWorst: ['md_t1_worst', 'md_t2_worst'],
      shown: ['md_t1_shown1', 'md_t1_shown2', 'md_t2_shown1'],
    },
    {
      name: 'feature_tN_best apps grid',
      columns: [
        'feature_t1_best',
        'feature_t1_worst',
        'feature_t2_best',
        'feature_t2_worst',
        'age',
      ],
      best: 'feature_t1_best',
      worst: 'feature_t1_worst',
      allBest: ['feature_t1_best', 'feature_t2_best'],
      allWorst: ['feature_t1_worst', 'feature_t2_worst'],
      shown: [] as string[],
    },
    {
      name: 'plain best_item / worst_item',
      columns: ['respondent', 'best_item', 'worst_item', 'set_1', 'set_2'],
      best: 'best_item',
      worst: 'worst_item',
      allBest: ['best_item'],
      allWorst: ['worst_item'],
      shown: [] as string[],
    },
  ])(
    'Analyses MaxDiff suggests best/worst on $name',
    ({ columns, best, worst, allBest, allWorst, shown }) => {
      const roles = suggestChoiceRoles(columns);
      for (const column of allBest) expect(roles[column]).toBe('best');
      for (const column of allWorst) expect(roles[column]).toBe('worst');
      for (const column of shown) expect(roles[column]).toBe('shown');
      const run = maxdiffAnalyzeBody({
        roles,
        columns,
        items: '',
        individual: false,
        savedOp: 'maxdiff_count',
      });
      expect(run.op).toBe('maxdiff_count');
      expect(run.body.best_column).toBe(best);
      expect(run.body.worst_column).toBe(worst);
    }
  );

  it('maps a long CBC file and leaves set columns as attributes for MaxDiff', () => {
    const roles = suggestChoiceRoles([
      'respondent',
      'task',
      'alternative',
      'chosen',
      'brand',
      'price',
    ]);
    expect(roles.respondent).toBe('respondent');
    expect(suggestChoiceRoles(['resp_id', 'md_t1_best', 'md_t1_worst']).resp_id).toBe('respondent');
    expect(roles.task).toBe('task');
    expect(roles.chosen).toBe('chosen');
    expect(roles.brand).toBe('attribute');
    expect(roles.price).toBe('price');
    const body = conjointBodyFromRoles(
      { ...roles, brand: 'attribute', price: 'attribute' },
      { layout: 'long', priceAttribute: 'price' }
    );
    expect(body.attribute_columns).toEqual(['brand', 'price']);
    expect(body.price_attribute).toBe('price');
    expect(body.profile_id_column).toBe('task');
  });

  it('rebuilds a saved counting MaxDiff and a saved conjoint body', () => {
    const counted = rolesFromSavedChoiceBody({
      __op: 'maxdiff_count',
      best_column: 'best',
      worst_column: 'worst',
    });
    const countRun = maxdiffAnalyzeBody({
      roles: counted.roles,
      columns: ['best', 'worst', 'set_1', 'set_2'],
      items: '',
      individual: counted.individual,
      savedOp: counted.savedOp,
      savedSetColumns: counted.setColumns,
    });
    expect(countRun.op).toBe('maxdiff_count');
    expect(countRun.body).toEqual({
      best_column: 'best',
      worst_column: 'worst',
      set_columns: ['set_1', 'set_2'],
    });

    const logit = rolesFromSavedChoiceBody({
      __op: 'maxdiff_mnl',
      best_column: 'best',
      worst_column: 'worst',
      set_columns: ['set_1', 'set_2'],
      items: ['Price', 'Quality'],
    });
    const logitRun = maxdiffAnalyzeBody({
      roles: logit.roles,
      columns: ['best', 'worst'],
      items: logit.items,
      individual: false,
      savedOp: logit.savedOp,
      savedSetColumns: logit.setColumns,
    });
    expect(logitRun.op).toBe('maxdiff_mnl');
    expect(Object.keys(logitRun.body).sort()).toEqual([
      'best_column',
      'items',
      'set_columns',
      'worst_column',
    ]);
    const latent = maxdiffAnalyzeBody({
      roles: {
        resp_id: 'respondent',
        md_t1_best: 'best',
        md_t1_worst: 'worst',
        md_t1_shown1: 'shown',
      },
      columns: ['resp_id', 'md_t1_best', 'md_t1_worst', 'md_t1_shown1'],
      items: '',
      individual: false,
      choiceModel: 'latent_class',
      nClasses: 2,
    });
    expect(latent.op).toBe('maxdiff_mnl');
    expect(latent.body).toMatchObject({
      respondent_column: 'resp_id',
      choice_model: 'latent_class',
      n_classes: 2,
      set_columns: ['md_t1_shown1'],
    });

    const conjoint = rolesFromSavedChoiceBody({
      __op: 'conjoint_mnl',
      chosen_column: 'chosen',
      profile_id_column: 'task',
      attribute_columns: ['brand', 'price'],
    });
    const rebuilt = conjointBodyFromRoles(conjoint.roles, {
      layout: 'long',
      priceAttribute: 'price',
    });
    expect(rebuilt).toMatchObject({
      chosen_column: 'chosen',
      profile_id_column: 'task',
      attribute_columns: ['brand', 'price'],
      price_attribute: 'price',
    });
  });
});

describe('save choice variables', () => {
  const maxdiffRoles = {
    pid: 'respondent',
    pick_best: 'best',
    pick_worst: 'worst',
    shown_1: 'attribute',
  } as const;

  it('builds a MaxDiff body from whatever the columns are called', () => {
    const body = choiceVariablesBody({
      mode: 'maxdiff',
      roles: { ...maxdiffRoles },
      columns: ['pid', 'pick_best', 'pick_worst', 'set_1', 'set_2', 'set_3'],
      kinds: ['utilities_mean0', 'preference_shares_k'],
      kAlternatives: 5,
      segments: 3,
    });
    expect(body).toEqual({
      analysis_type: 'maxdiff_hb',
      variables: ['utilities_mean0', 'preference_shares_k'],
      respondent_column: 'pid',
      best_column: 'pick_best',
      worst_column: 'pick_worst',
      set_columns: ['set_1', 'set_2', 'set_3'],
      k_alternatives: 5,
    });
  });

  it('prefers the set columns saved with the analysis and keeps typed items', () => {
    const body = choiceVariablesBody({
      mode: 'maxdiff',
      roles: { ...maxdiffRoles },
      columns: ['pid', 'pick_best', 'pick_worst'],
      kinds: ['rlh'],
      savedSetColumns: ['a', 'b'],
      items: 'Red, Blue ,',
    });
    expect(body.set_columns).toEqual(['a', 'b']);
    expect(body.items).toEqual(['Red', 'Blue']);
    expect(body).not.toHaveProperty('k_alternatives');
    expect(body).not.toHaveProperty('n_classes');
  });

  it('sends shown columns and an RLH cutoff for a wide MaxDiff save', () => {
    const body = choiceVariablesBody({
      mode: 'maxdiff',
      roles: {
        resp_id: 'respondent',
        md_t1_best: 'best',
        md_t1_worst: 'worst',
        md_t1_shown1: 'shown',
        md_t1_shown2: 'shown',
      },
      columns: ['resp_id', 'md_t1_best', 'md_t1_worst', 'md_t1_shown1', 'md_t1_shown2'],
      kinds: ['rlh_keep'],
      rlhCutoff: 0.2,
    });
    expect(body.set_columns).toEqual(['md_t1_shown1', 'md_t1_shown2']);
    expect(body.respondent_column).toBe('resp_id');
    expect(body.rlh_cutoff).toBe(0.2);
  });

  it('builds a conjoint body from every attribute column and sends segments only when asked', () => {
    const roles = {
      resp: 'respondent',
      task_no: 'task',
      picked: 'chosen',
      brand: 'attribute',
      colour: 'attribute',
      size: 'attribute',
    } as const;
    const withSegments = choiceVariablesBody({
      mode: 'cbc',
      roles: { ...roles },
      columns: Object.keys(roles),
      kinds: ['utilities_min0_max100', 'class_membership'],
      segments: 4,
    });
    expect(withSegments).toMatchObject({
      analysis_type: 'conjoint_hb',
      respondent_column: 'resp',
      chosen_column: 'picked',
      task_column: 'task_no',
      attribute_columns: ['brand', 'colour', 'size'],
      n_classes: 4,
    });
    const without = choiceVariablesBody({
      mode: 'cbc',
      roles: { ...roles },
      columns: Object.keys(roles),
      kinds: ['coefficients'],
      segments: 4,
    });
    expect(without).not.toHaveProperty('n_classes');
  });

  it('names the first thing to fix in plain words', () => {
    const base = { mode: 'maxdiff' as const, roles: { ...maxdiffRoles }, kinds: ['rlh' as const] };
    expect(choiceVariablesProblem({ ...base, kinds: [] })).toBe(
      'Pick at least one variable to save'
    );
    expect(choiceVariablesProblem({ ...base, roles: { pid: 'respondent', b: 'best' } })).toBe(
      'Mark the best and worst columns'
    );
    expect(choiceVariablesProblem({ ...base, roles: { b: 'best', w: 'worst' } })).toBe(
      'Mark the respondent column'
    );
    expect(choiceVariablesProblem({ ...base, kinds: ['class_probabilities'], segments: 1 })).toBe(
      'Say how many segments to find (2 or more)'
    );
    expect(
      choiceVariablesProblem({ ...base, kinds: ['class_probabilities'], segments: 3 })
    ).toBeNull();
    expect(
      choiceVariablesProblem({
        mode: 'cbc',
        roles: { r: 'respondent', c: 'chosen' },
        kinds: ['rlh'],
      })
    ).toBe('Mark chosen, task, and at least one attribute');
  });

  it.each([1, 2, 5])('sends how many top items to flag (%i) only when that option is chosen', n => {
    const roles = { id: 'respondent', b: 'best', w: 'worst' } as const;
    const asked = choiceVariablesBody({
      mode: 'maxdiff',
      roles: { ...roles },
      columns: ['id', 'b', 'w'],
      kinds: ['top_items'],
      topItems: n,
    });
    expect(asked.top_n).toBe(n);
    const skipped = choiceVariablesBody({
      mode: 'maxdiff',
      roles: { ...roles },
      columns: ['id', 'b', 'w'],
      kinds: ['rlh'],
      topItems: n,
    });
    expect(skipped).not.toHaveProperty('top_n');
    expect(
      choiceVariablesProblem({
        mode: 'maxdiff',
        roles: { ...roles },
        kinds: ['top_items'],
        topItems: 0,
      })
    ).toBe('Say how many top items to flag (1 or more)');
  });

  it('offers only labelled options and keeps shares to item-style choices', () => {
    const labels = CHOICE_VARIABLE_GROUPS.flatMap(group =>
      group.options.map(option => option.label)
    );
    expect(labels.every(label => !/_/.test(label))).toBe(true);
    expect(
      CHOICE_VARIABLE_GROUPS.filter(group => group.itemsOnly).map(group => group.title)
    ).toEqual(['Preference shares', 'Top items for reach (TURF)']);
  });
});
