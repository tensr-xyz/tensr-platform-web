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

import { hasModelChoice, modelButtonLabel, sentContextLabels } from './model-choice';

describe('composer model button and sent-with pill', () => {
  it.each([
    [{ model: 'big', effort: 'low' }, 'Model · Most capable · Quick'],
    [{ model: null, effort: null }, 'Model · Default · Thorough'],
    [{ model: 'gone', effort: 'extreme' }, 'Model · Default · Thorough'],
    [{ model: 'base', effort: 'high' }, 'Model · Default · Thorough'],
  ])('labels %j as %s', (pick, label) => {
    expect(modelButtonLabel(choices, pick)).toBe(label);
  });

  it('only shows the picker when there is something to choose', () => {
    expect(hasModelChoice(null)).toBe(false);
    expect(hasModelChoice({ ...choices, models: [], efforts: [] })).toBe(false);
    expect(
      hasModelChoice({ ...choices, models: [choices.models[0]], efforts: [choices.efforts[0]] })
    ).toBe(false);
    expect(hasModelChoice(choices)).toBe(true);
    expect(hasModelChoice({ ...choices, models: [choices.models[0]] })).toBe(true);
  });

  it.each([
    ['survey.sav', ['survey.sav']],
    ['  Wave 2 tracker.csv  ', ['Wave 2 tracker.csv']],
    ['', []],
    [null, []],
  ])('names the open file %j in the pill', (name, expected) => {
    expect(sentContextLabels(name)).toEqual(expected);
  });
});

import { sentWithLabels } from './model-choice';

describe('sentWithLabels', () => {
  const listed = {
    models: [
      { id: 'a', label: 'Default' },
      { id: 'b', label: 'Sonnet' },
    ],
    efforts: [
      { id: 'low' as const, label: 'Quick' },
      { id: 'medium' as const, label: 'Balanced' },
      { id: 'high' as const, label: 'Thorough' },
    ],
    defaultModel: 'a',
    defaultEffort: 'medium',
  };
  const single = { ...listed, models: [listed.models[0]], efforts: [listed.efforts[1]] };

  it.each([
    ['Survey.csv', listed, {}, ['Survey.csv', 'Model · Default · Balanced']],
    [
      'Survey.csv',
      listed,
      { model: 'b', effort: 'high' },
      ['Survey.csv', 'Model · Sonnet · Thorough'],
    ],
    ['', listed, { model: 'zzz', effort: 'low' }, ['Model · Default · Quick']],
    ['Wave 2.sav', single, { model: 'b' }, ['Wave 2.sav']],
    ['  ', null, {}, []],
  ])('%s', (file, choices, pick, expected) => {
    expect(sentWithLabels(file, choices, pick)).toEqual(expected);
  });

  it.each([
    [
      'Survey.csv',
      'Open output · Satisfaction by region',
      ['Survey.csv', 'Open output · Satisfaction by region'],
    ],
    ['', 'Open output · Spend by age', ['Open output · Spend by age']],
    ['Wave 2.sav', null, ['Wave 2.sav']],
  ])('names the open output after the file (%s)', (file, output, expected) => {
    expect(sentWithLabels(file, null, {}, output)).toEqual(expected);
  });
});
