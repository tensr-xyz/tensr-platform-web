import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  CHOICE_VARIABLE_GROUPS,
  choiceVariablesBody,
  choiceVariablesProblem,
  conjointBodyFromRoles,
  maxdiffAnalyzeBody,
  maxdiffDialogColumns,
  maxdiffMappingProblem,
  rolesFromSavedChoiceBody,
  suggestChoiceRoles,
  suggestMaxdiffRoles,
} from './choice-roles';

describe('choice column roles', () => {
  it('does not map choice roles from the column name', () => {
    const header = readFileSync(path.join(__dirname, 'fixtures', 'qa_cbc_long.csv'), 'utf8')
      .split(/\r?\n/, 1)[0]
      .split(',');
    const roles = suggestChoiceRoles(header);
    expect(Object.values(roles).every(role => role === 'attribute')).toBe(true);
    expect(suggestChoiceRoles(['best', 'worst', 'set_1', 'set_2', 'notes'])).toEqual({
      best: 'attribute',
      worst: 'attribute',
      set_1: 'attribute',
      set_2: 'attribute',
      notes: 'attribute',
    });
  });

  it('marks a weight from the API record, not from the name', () => {
    expect(
      suggestChoiceRoles([
        { name: 'mass', column_kind: 'weight' },
        { name: 'design_weight' },
        { name: 'md_t1_best' },
      ])
    ).toEqual({
      mass: 'weight',
      design_weight: 'attribute',
      md_t1_best: 'attribute',
    });
  });

  it('runs MaxDiff from the roles the user marked', () => {
    const columns = ['md_t1_best', 'md_t1_worst', 'md_t1_shown1'];
    const roles = {
      md_t1_best: 'best',
      md_t1_worst: 'worst',
      md_t1_shown1: 'shown',
    } as const;
    const run = maxdiffAnalyzeBody({
      roles: { ...roles },
      columns,
      items: '',
      individual: false,
      savedOp: 'maxdiff_count',
    });
    expect(run.op).toBe('maxdiff_count');
    expect(run.body.best_column).toBe('md_t1_best');
    expect(run.body.worst_column).toBe('md_t1_worst');
    expect(run.body.set_columns).toEqual(['md_t1_shown1']);
  });

  it('builds a conjoint body from the roles the user marked', () => {
    const roles = {
      respondent: 'respondent',
      task: 'task',
      chosen: 'chosen',
      brand: 'attribute',
      price: 'attribute',
    } as const;
    const body = conjointBodyFromRoles({ ...roles }, { layout: 'long', priceAttribute: 'price' });
    expect(body.attribute_columns).toEqual(['brand', 'price']);
    expect(body.price_attribute).toBe('price');
    expect(body.profile_id_column).toBe('task');
  });

  it('rebuilds a saved counting MaxDiff and a saved conjoint body', () => {
    const counted = rolesFromSavedChoiceBody({
      __op: 'maxdiff_count',
      best_column: 'best',
      worst_column: 'worst',
      set_columns: ['set_1', 'set_2'],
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
      savedSetColumns: ['set_1', 'set_2', 'set_3'],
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

describe('MaxDiff Analyse roles', () => {
  const choiceFixture = [
    { name: 'resp_id', label: 'Respondent ID' },
    { name: 'segment', label: 'Shopper segment' },
    { name: 'weight', label: 'Weight', column_kind: 'weight' },
    { name: 'md_t1_shown1', label: 'MaxDiff task 1: item 1 shown' },
    { name: 'md_t1_best', label: 'MaxDiff task 1: most important' },
    { name: 'md_t1_worst', label: 'MaxDiff task 1: least important' },
    { name: 'md_t2_shown1', label: 'MaxDiff task 2: item 1 shown' },
    { name: 'md_t2_best', label: 'MaxDiff task 2: most important' },
    { name: 'md_t2_worst', label: 'MaxDiff task 2: least important' },
    { name: 'cbc_t1_choice', label: 'CBC task 1: which option would you choose?' },
    { name: 'pi_concept_A', label: 'How likely would you be to buy Concept A?' },
  ];

  it('marks every MaxDiff task, the weight, and the segment from the stored labels', () => {
    const roles = suggestMaxdiffRoles(choiceFixture);
    expect(roles.md_t1_best).toBe('best');
    expect(roles.md_t1_worst).toBe('worst');
    expect(roles.md_t2_best).toBe('best');
    expect(roles.md_t2_worst).toBe('worst');
    expect(roles.md_t1_shown1).toBe('shown');
    expect(roles.md_t2_shown1).toBe('shown');
    expect(roles.weight).toBe('weight');
    expect(roles.segment).toBe('segment');
    expect(roles.resp_id).toBe('respondent');
    expect(roles.cbc_t1_choice).toBe('ignore');
    expect(roles.pi_concept_A).toBe('ignore');
    expect(maxdiffMappingProblem(roles, choiceFixture)).toBeNull();
  });

  it('reads renamed MaxDiff columns from the labels, not from the names', () => {
    const renamed = [
      { name: 'v001', label: 'MaxDiff task 1: most important' },
      { name: 'v002', label: 'MaxDiff task 1: least important' },
      { name: 'v003', label: 'MaxDiff task 1: item 1 shown' },
      { name: 'v004', label: 'MaxDiff task 2: most important' },
      { name: 'v005', label: 'MaxDiff task 2: least important' },
      { name: 'v006', label: 'MaxDiff task 2: item 1 shown' },
      { name: 'mass', label: 'Weight', column_kind: 'weight' },
      { name: 'group', label: 'Shopper segment' },
    ];
    const roles = suggestMaxdiffRoles(renamed);
    expect(roles.v001).toBe('best');
    expect(roles.v005).toBe('worst');
    expect(roles.v006).toBe('shown');
    expect(roles.mass).toBe('weight');
    expect(roles.group).toBe('segment');
    expect(maxdiffMappingProblem(roles, renamed)).toBeNull();
  });

  it('keeps Run off until every task is marked and the weight is not an attribute', () => {
    const roles = suggestMaxdiffRoles(choiceFixture);
    expect(maxdiffMappingProblem({ ...roles, md_t2_best: 'attribute' }, choiceFixture)).toBe(
      'Mark every MaxDiff task as best'
    );
    expect(maxdiffMappingProblem({ ...roles, weight: 'attribute' }, choiceFixture)).toBe(
      'Mark the weight column as weight'
    );
    expect(maxdiffMappingProblem({ ...roles, segment: 'attribute' }, choiceFixture)).toBe(
      'Mark the segment column as segment'
    );
  });

  it('lists best, worst, weight, and segment before the shown columns', () => {
    const roles = suggestMaxdiffRoles(choiceFixture);
    const listed = maxdiffDialogColumns(
      choiceFixture.map(column => column.name),
      roles
    );
    expect(listed.slice(0, 6)).toEqual([
      'md_t1_best',
      'md_t2_best',
      'md_t1_worst',
      'md_t2_worst',
      'weight',
      'segment',
    ]);
  });

  it('still leaves suggestChoiceRoles unmapped from the column name', () => {
    expect(suggestChoiceRoles(['md_t1_best', 'md_t1_worst', 'weight']).md_t1_best).toBe(
      'attribute'
    );
  });
});
