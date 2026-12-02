import { fetchModelChoices, validChoice, type ModelChoices } from './model-choice';

const choices: ModelChoices = {
  models: [
    { id: 'base', label: 'Default' },
    { id: 'big', label: 'Most capable' },
  ],
  efforts: [
    { id: 'low', label: 'Quick' },
    { id: 'high', label: 'Thorough' },
  ],
  defaultModel: 'base',
  defaultEffort: 'high',
};

describe('model choice', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    [
      { model: 'big', effort: 'low' },
      { model: 'big', effort: 'low' },
    ],
    [
      { model: 'unknown', effort: 'extreme' },
      { model: null, effort: null },
    ],
    [{ model: 'base' }, { model: 'base', effort: null }],
    [{}, { model: null, effort: null }],
  ])('keeps only listed picks %#', (pick, expected) => {
    expect(validChoice(choices, pick)).toEqual(expected);
  });

  it('loads the options from the API', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: choices.models,
        efforts: choices.efforts,
        default_model: 'base',
        default_effort: 'high',
      }),
    }) as unknown as typeof fetch;
    const loaded = await fetchModelChoices('tok');
    expect(loaded).toEqual(choices);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/assistant/model-options'),
      expect.anything()
    );
  });

  it('fails loudly when the API does', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch;
    await expect(fetchModelChoices('tok')).rejects.toThrow('500');
  });
});
