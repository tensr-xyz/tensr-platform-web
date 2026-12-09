/** Detect a recipe-produced analysis run so Add to report can pin it as live. */

export type RecipeStamp = { recipeId: string; recipeName: string; recipeVersion?: number };

/** Read the recipe stamp from a stored analysis run (report.meta or an existing pin). */
export function recipeStampFromRun(run: unknown): RecipeStamp | null {
  if (!run || typeof run !== 'object') return null;
  const record = run as Record<string, unknown>;
  const report = record.report;
  const meta =
    report && typeof report === 'object'
      ? ((report as { meta?: Record<string, unknown> }).meta as Record<string, unknown> | undefined)
      : undefined;
  const pin =
    record.report_pin && typeof record.report_pin === 'object'
      ? (record.report_pin as Record<string, unknown>)
      : undefined;
  const recipeId = String(meta?.recipe_id || pin?.recipe_id || '').trim();
  if (!recipeId) return null;
  const recipeName = String(meta?.recipe || meta?.recipe_name || pin?.recipe_name || '').trim();
  const versionRaw = meta?.recipe_version ?? pin?.recipe_version;
  const recipeVersion =
    typeof versionRaw === 'number'
      ? versionRaw
      : typeof versionRaw === 'string' && versionRaw.trim()
        ? Number(versionRaw)
        : undefined;
  return {
    recipeId,
    recipeName: recipeName || 'Recipe',
    recipeVersion: Number.isFinite(recipeVersion) ? recipeVersion : undefined,
  };
}
