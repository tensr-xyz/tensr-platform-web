import {
  FALLBACK_CONNECTORS,
  connectorLabel,
  fetchSurveyConnectors,
  listPlatformSurveys,
  missingConnectorFields,
  pullPlatformSurvey,
  pullableConnectors,
  refreshConnectorDataset,
  requestSurveyConnector,
  surveyStatusNote,
} from './survey-connectors';

describe('survey connectors client', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('lists connectors from the catalog', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        connectors: [{ id: 'qualtrics', label: 'Qualtrics', status: 'available' }],
      }),
    }) as unknown as typeof fetch;
    const rows = await fetchSurveyConnectors('tok');
    expect(rows[0]?.id).toBe('qualtrics');
  });

  it.each(['qualtrics', 'surveymonkey', 'forsta', 'alchemer', 'unicom'])(
    'lists and pulls a %s survey through the same routes',
    async platform => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ surveys: [{ id: 'S1', name: 'Wave 1', is_active: true }] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ dataset_id: 'ds-1', n_rows: 2 }),
        });
      global.fetch = fetchMock as unknown as typeof fetch;
      const surveys = await listPlatformSurveys('tok', platform, { api_key: ' k ', blank: ' ' });
      expect(surveys[0]?.name).toBe('Wave 1');
      const pulled = await pullPlatformSurvey('tok', {
        platform,
        credentials: { api_key: 'k' },
        surveyId: 'S1',
        scope: 'personal',
      });
      expect(pulled.dataset_id).toBe('ds-1');
      expect(String(fetchMock.mock.calls[0][0])).toContain(
        `/datasets/connectors/${platform}/surveys`
      );
      expect(String(fetchMock.mock.calls[1][0])).toContain(`/datasets/connectors/${platform}/pull`);
      const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sent.credentials).toEqual({ api_key: 'k' });
    }
  );

  it('refreshes a file from its platform and sends only the logins given', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ dataset_id: 'ds-2', carried_columns: ['theme'] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const out = await refreshConnectorDataset('tok', 'ds-1', { access_token: 'abc' });
    expect(out.dataset_id).toBe('ds-2');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/datasets/ds-1/connector/refresh');
  });

  it('surfaces a refusal from the platform instead of a blank result', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ detail: 'Alchemer did not accept those credentials.' }),
    }) as unknown as typeof fetch;
    await expect(
      pullPlatformSurvey('tok', { platform: 'alchemer', credentials: {}, surveyId: 'S' })
    ).rejects.toThrow(/did not accept/);
  });

  it('sends a request for another connector', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, message: 'Thanks', email_to: 'hello@tensr.xyz' }),
    }) as unknown as typeof fetch;
    const out = await requestSurveyConnector('tok', 'Dynata', 'Need detailed data sets');
    expect(out.message).toBe('Thanks');
    expect(out.email_to).toBe('hello@tensr.xyz');
  });

  it.each(['qualtrics', 'surveymonkey', 'forsta'])(
    'saves and removes a %s login without echoing secrets',
    async platform => {
      const {
        saveConnectorCredentials,
        removeConnectorCredentials,
        fetchSavedConnectorCredentials,
      } = await import('./survey-connectors');
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            ok: true,
            credential: { platform, label: platform, has_secrets: true },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ credentials: [{ platform, label: platform, has_secrets: true }] }),
        })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, removed: true }) });
      global.fetch = fetchMock as unknown as typeof fetch;
      const saved = await saveConnectorCredentials('tok', platform, {
        api_token: 'never-echo-this',
        access_token: 'never-echo-this',
        api_key: 'never-echo-this',
      });
      expect(saved.platform).toBe(platform);
      expect(String(JSON.stringify(saved))).not.toContain('never-echo-this');
      const listed = await fetchSavedConnectorCredentials('tok');
      expect(listed[0]?.platform).toBe(platform);
      await removeConnectorCredentials('tok', platform);
      expect(String(fetchMock.mock.calls[2][0])).toContain(
        `/datasets/connectors/credentials/${platform}`
      );
    }
  );
});

describe('connector form helpers', () => {
  it('shows only platforms that can be pulled, and falls back to the built-in list', () => {
    const rows = pullableConnectors([
      { id: 'a', label: 'A', status: 'available', fields: [{ key: 'k', label: 'Key' }] },
      { id: 'b', label: 'B', status: 'coming_soon', fields: [] },
      { id: 'c', label: 'C', status: 'available', fields: [] },
    ]);
    expect(rows.map(row => row.id)).toEqual(['a']);
    expect(pullableConnectors([])).toBe(FALLBACK_CONNECTORS);
    expect(pullableConnectors(null)).toBe(FALLBACK_CONNECTORS);
    expect(FALLBACK_CONNECTORS.map(row => row.label)).toEqual([
      'Qualtrics',
      'SurveyMonkey',
      'Forsta / Decipher',
      'Alchemer',
    ]);
    expect(
      pullableConnectors([
        {
          id: 'unicom',
          label: 'UNICOM Intelligence',
          status: 'available',
          fields: [{ key: 'api_key', label: 'Key' }],
        },
        {
          id: 'qualtrics',
          label: 'Qualtrics',
          status: 'available',
          fields: [{ key: 'api_token', label: 'Token' }],
        },
      ]).map(row => row.id)
    ).toEqual(['qualtrics']);
  });

  it('asks for every required field and never for optional ones', () => {
    const alchemer = FALLBACK_CONNECTORS.find(row => row.id === 'alchemer')!;
    expect(missingConnectorFields(alchemer, {}).map(f => f.key)).toEqual([
      'api_token',
      'api_token_secret',
    ]);
    expect(
      missingConnectorFields(alchemer, { api_token: 'a', api_token_secret: ' ' }).map(f => f.key)
    ).toEqual(['api_token_secret']);
    expect(missingConnectorFields(alchemer, { api_token: 'a', api_token_secret: 'b' })).toEqual([]);
    const forsta = FALLBACK_CONNECTORS.find(row => row.id === 'forsta')!;
    expect(missingConnectorFields(forsta, { api_key: 'k' })).toEqual([]);
  });

  it('words a survey and a platform for people, not codes', () => {
    expect(surveyStatusNote({ id: '1', name: 'A', is_active: true })).toBe('fieldwork open');
    expect(surveyStatusNote({ id: '1', name: 'A', is_active: false })).toBe('closed');
    expect(surveyStatusNote({ id: '1', name: 'A' })).toBe('');
    expect(connectorLabel('forsta')).toBe('Forsta / Decipher');
    expect(connectorLabel('questionpro')).toBe('Questionpro');
    expect(connectorLabel('')).toBe('Survey platform');
  });
});
