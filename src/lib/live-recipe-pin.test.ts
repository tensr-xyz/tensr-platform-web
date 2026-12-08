import { recipeStampFromRun } from '@/lib/live-recipe-pin';

describe('recipeStampFromRun', () => {
  it('reads recipe stamps from meta, pin, and recipe_name keys', () => {
    expect(
      recipeStampFromRun({
        report: { meta: { recipe_id: 'r1', recipe: 'Net Promoter Score' } },
      })
    ).toEqual({ recipeId: 'r1', recipeName: 'Net Promoter Score', recipeVersion: undefined });
    expect(
      recipeStampFromRun({
        report: { meta: {} },
        report_pin: { recipe_id: 'r2', recipe_name: 'Brand funnel', recipe_version: 2 },
      })
    ).toEqual({ recipeId: 'r2', recipeName: 'Brand funnel', recipeVersion: 2 });
    expect(
      recipeStampFromRun({
        report: { meta: { recipe_id: 'r3', recipe_name: 'Drivers', recipe_version: '3' } },
      })
    ).toEqual({ recipeId: 'r3', recipeName: 'Drivers', recipeVersion: 3 });
  });

  it('returns null when there is no recipe id', () => {
    expect(recipeStampFromRun(null)).toBeNull();
    expect(recipeStampFromRun({})).toBeNull();
    expect(recipeStampFromRun({ report: { meta: { recipe: 'NPS' } } })).toBeNull();
  });
});
