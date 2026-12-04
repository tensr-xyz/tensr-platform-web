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

/** The same list through the signed-in client the screens use. */
export async function loadModelChoices(): Promise<ModelChoices> {
  const { flowJson } = await import('@/lib/flow-api');
  const body = await flowJson<{
    models?: ModelOption[];
    efforts?: EffortOption[];
    default_model?: string;
    default_effort?: string | null;
  }>('/api/assistant/model-options');
  return {
    models: body.models ?? [],
    efforts: body.efforts ?? [],
    defaultModel: body.default_model ?? '',
    defaultEffort: body.default_effort ?? null,
  };
}

/** Button text for the composer: the pick if listed, else what the server defaults to. */
export function modelButtonLabel(
  choices: ModelChoices,
  pick: { model?: string | null; effort?: string | null }
): string {
  const valid = validChoice(choices, pick);
  const model = choices.models.find(item => item.id === (valid.model ?? choices.defaultModel));
  const effort = choices.efforts.find(item => item.id === (valid.effort ?? choices.defaultEffort));
  return ['Model', model?.label, effort?.label].filter(Boolean).join(' · ');
}

/** Only worth showing when there is something to choose. */
export function hasModelChoice(choices: ModelChoices | null): choices is ModelChoices {
  return Boolean(choices && (choices.models.length > 1 || choices.efforts.length > 1));
}

/** The names shown in the "Sent with this message" pill: the open file, first. */
export function sentContextLabels(fileName: string | null | undefined): string[] {
  const name = (fileName || '').trim();
  return name ? [name] : [];
}

/**
 * What a message went out with, for the line under it: the open file, then the
 * model and effort when the workspace offers a choice (TEN-174).
 */
export function sentWithLabels(
  fileName: string | null | undefined,
  choices: ModelChoices | null,
  pick: { model?: string | null; effort?: string | null },
  openOutput?: string | null
): string[] {
  const labels = sentContextLabels(fileName);
  if (openOutput) labels.push(openOutput);
  if (hasModelChoice(choices)) labels.push(modelButtonLabel(choices, pick));
  return labels;
}
