import { tensrApiUrl } from '@/lib/tensr-api-url';

export type ModelOption = { id: string; label: string };
export type EffortOption = { id: 'low' | 'medium' | 'high'; label: string };

export type ModelChoices = {
  models: ModelOption[];
  efforts: EffortOption[];
  defaultModel: string;
  defaultEffort: string | null;
};

/** The models and effort levels a person can pick for chat (TEN-174). */
export async function fetchModelChoices(token: string): Promise<ModelChoices> {
  const res = await fetch(tensrApiUrl('/api/assistant/model-options'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Could not load model choices (${res.status})`);
  const body = (await res.json()) as {
    models?: ModelOption[];
    efforts?: EffortOption[];
    default_model?: string;
    default_effort?: string | null;
  };
  return {
    models: body.models ?? [],
    efforts: body.efforts ?? [],
    defaultModel: body.default_model ?? '',
    defaultEffort: body.default_effort ?? null,
  };
}

/** Only keep a pick the server listed; anything else means "use the default". */
export function validChoice(
  choices: ModelChoices,
  pick: { model?: string | null; effort?: string | null }
): { model: string | null; effort: string | null } {
  const model = choices.models.some(item => item.id === pick.model) ? (pick.model ?? null) : null;
  const effort = choices.efforts.some(item => item.id === pick.effort)
    ? (pick.effort ?? null)
    : null;
  return { model, effort };
}
