/**
 * Resolve a composer recipe pick: starter ids become a saved team recipe first.
 * The chat API only accepts a real recipe_id.
 */

import { flowJson } from '@/lib/flow-api';
import { starterKeyFromPickId } from '@/lib/recipe-instructions';

export type AddedStarter = {
  recipe_id?: string;
  name?: string;
};

/** Turn a picker id into a saved recipe id, adding a starter when needed. */
export async function resolveComposerRecipePick(
  pickId: string | null,
  options: {
    projectId: string;
    existingRecipes?: Array<{ recipe_id?: string; name?: string }>;
  }
): Promise<string | null> {
  const { projectId, existingRecipes = [] } = options;
  if (!pickId) return null;
  const starterKey = starterKeyFromPickId(pickId);
  if (!starterKey) return pickId;
  const added = await flowJson<AddedStarter>(`/datasets/recipes/starters/${starterKey}`, {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId }),
  });
  const fromBody = String(added?.recipe_id || '').trim();
  if (fromBody) return fromBody;
  const name = String(added?.name || '')
    .trim()
    .toLowerCase();
  if (name) {
    const match = existingRecipes.find(
      recipe =>
        String(recipe.name || '')
          .trim()
          .toLowerCase() === name
    );
    if (match?.recipe_id) return match.recipe_id;
  }
  // Caller should reload recipes; the starter is saved even if the id is not in this response.
  return fromBody || null;
}
