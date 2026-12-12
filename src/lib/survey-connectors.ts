import { tensrApiUrl } from '@/lib/tensr-api-url';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { ApiRequestError, formatApiErrorMessage } from '@/lib/api-error';

export type ConnectorField = {
  key: string;
  label: string;
  placeholder?: string;
  secret?: boolean;
  optional?: boolean;
};

export type SurveyConnector = {
  id: string;
  label: string;
  status: 'available' | 'coming_soon' | string;
  auth?: string;
  note?: string;
  fields?: ConnectorField[];
};

export type PlatformSurvey = {
  id: string;
  name: string;
  is_active?: boolean;
};

export type PlatformPullResult = {
  dataset_id: string;
  n_rows?: number;
  prep?: Record<string, unknown>;
  carried_columns?: string[];
  survey_connector?: {
    platform?: string;
    survey_id?: string;
    survey_name?: string;
    label?: string;
    last_pulled_at?: string;
  };
  [key: string]: unknown;
};

/** Shown until the catalog arrives, and if it cannot be fetched. Matches the API catalog. */
export const FALLBACK_CONNECTORS: SurveyConnector[] = [
  {
    id: 'qualtrics',
    label: 'Qualtrics',
    status: 'available',
    fields: [
      { key: 'brand_host', label: 'Brand host', placeholder: 'acme.qualtrics.com' },
      {
        key: 'api_token',
        label: 'API token',
        secret: true,
        placeholder: 'Paste your Qualtrics API token',
      },
    ],
  },
  {
    id: 'surveymonkey',
    label: 'SurveyMonkey',
    status: 'available',
    fields: [
      {
        key: 'access_token',
        label: 'Access token',
        secret: true,
        placeholder: 'Paste your SurveyMonkey access token',
      },
    ],
  },
  {
    id: 'forsta',
    label: 'Forsta / Decipher',
    status: 'available',
    fields: [
      { key: 'api_key', label: 'API key', secret: true, placeholder: 'Paste your Forsta API key' },
      {
        key: 'host',
        label: 'Server (optional)',
        placeholder: 'v2.decipherinc.com',
        optional: true,
      },
    ],
  },
  {
    id: 'alchemer',
    label: 'Alchemer',
    status: 'available',
    fields: [
      {
        key: 'api_token',
        label: 'API key',
        secret: true,
        placeholder: 'Paste your Alchemer API key',
      },
      {
        key: 'api_token_secret',
        label: 'API secret',
        secret: true,
        placeholder: 'Paste your Alchemer API secret',
      },
      { key: 'region', label: 'Region (US, EU or CA)', placeholder: 'US', optional: true },
    ],
  },
];

/** Platforms decided out of Tensr (7 Dec) — never show on Import / Add data. */
export const RETIRED_CONNECTOR_IDS = new Set(['unicom', 'dynata']);

/** Labels for pulls that still exist on older files after a platform was retired. */
const RETIRED_CONNECTOR_LABELS: Record<string, string> = {
  unicom: 'UNICOM Intelligence',
  dynata: 'Dynata',
};

/** The name a customer sees for a platform id. Falls back to the id with a capital. */
export function connectorLabel(id: string): string {
  const known = FALLBACK_CONNECTORS.find(row => row.id === id);
  if (known) return known.label;
  const retired = RETIRED_CONNECTOR_LABELS[String(id || '').toLowerCase()];
  if (retired) return retired;
  const text = String(id || '').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Survey platform';
}

/** Platforms a customer can pull from today, with the form fields each one needs. */
export function pullableConnectors(rows: SurveyConnector[] | null | undefined): SurveyConnector[] {
  const live = (rows || []).filter(
    row =>
      row.status === 'available' &&
      (row.fields || []).length &&
      !RETIRED_CONNECTOR_IDS.has(String(row.id || '').toLowerCase())
  );
  return live.length ? live : FALLBACK_CONNECTORS;
}

/** The fields still missing a value. Optional fields never block. */
export function missingConnectorFields(
  connector: SurveyConnector,
  values: Record<string, string>
): ConnectorField[] {
  return (connector.fields || []).filter(
    field => !field.optional && !String(values[field.key] || '').trim()
  );
}

/** One line for a survey in the picker, e.g. "fieldwork open". Blank when the platform did not say. */
export function surveyStatusNote(survey: PlatformSurvey): string {
  if (survey.is_active === true) return 'fieldwork open';
  if (survey.is_active === false) return 'closed';
  return '';
}

function orgHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const orgId = localStorage.getItem('activeOrganizationId');
    if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) headers['X-Organization-Id'] = orgId;
  }
  return headers;
}

async function readError(response: Response): Promise<string> {
  const text = await response.text();
  return formatApiErrorMessage(new ApiRequestError(response.status, text));
}

export async function fetchSurveyConnectors(token: string): Promise<SurveyConnector[]> {
  const response = await fetch(tensrApiUrl('/datasets/connectors'), {
    headers: orgHeaders(token),
  });
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as { connectors?: SurveyConnector[] };
  return body.connectors || [];
}

export async function requestSurveyConnector(
  token: string,
  platform: string,
  note = ''
): Promise<{ message?: string; email_to?: string }> {
  const response = await fetch(tensrApiUrl('/datasets/connectors/request'), {
    method: 'POST',
    headers: orgHeaders(token),
    body: JSON.stringify({ platform, note }),
  });
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as { message?: string; email_to?: string };
}

export type SavedConnectorCredential = {
  platform: string;
  label?: string;
  has_secrets?: boolean;
  saved_at?: string;
  brand_host?: string;
  host?: string;
  region?: string;
  base_url?: string;
};

export async function fetchSavedConnectorCredentials(
  token: string
): Promise<SavedConnectorCredential[]> {
  const response = await fetch(tensrApiUrl('/datasets/connectors/credentials'), {
    headers: orgHeaders(token),
  });
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as { credentials?: SavedConnectorCredential[] };
  return body.credentials || [];
}

export async function saveConnectorCredentials(
  token: string,
  platform: string,
  credentials: Record<string, string>
): Promise<SavedConnectorCredential> {
  const response = await fetch(
    tensrApiUrl(`/datasets/connectors/credentials/${encodeURIComponent(platform)}`),
    {
      method: 'PUT',
      headers: orgHeaders(token),
      body: JSON.stringify({ credentials: trimmed(credentials) }),
    }
  );
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as { credential?: SavedConnectorCredential };
  if (!body.credential) throw new Error('The login was not saved.');
  return body.credential;
}

export async function removeConnectorCredentials(token: string, platform: string): Promise<void> {
  const response = await fetch(
    tensrApiUrl(`/datasets/connectors/credentials/${encodeURIComponent(platform)}`),
    {
      method: 'DELETE',
      headers: orgHeaders(token),
    }
  );
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
}

function trimmed(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    const text = String(value ?? '').trim();
    if (text) out[key] = text;
  }
  return out;
}

export async function listPlatformSurveys(
  token: string,
  platform: string,
  credentials: Record<string, string>
): Promise<PlatformSurvey[]> {
  const response = await fetch(
    tensrApiUrl(`/datasets/connectors/${encodeURIComponent(platform)}/surveys`),
    {
      method: 'POST',
      headers: orgHeaders(token),
      body: JSON.stringify({ credentials: trimmed(credentials), scope: 'team' }),
    }
  );
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as { surveys?: PlatformSurvey[] };
  return body.surveys || [];
}

export async function pullPlatformSurvey(
  token: string,
  input: {
    platform: string;
    credentials: Record<string, string>;
    surveyId: string;
    surveyName?: string;
    scope?: 'personal' | 'team';
  }
): Promise<PlatformPullResult> {
  const response = await fetch(
    tensrApiUrl(`/datasets/connectors/${encodeURIComponent(input.platform)}/pull`),
    {
      method: 'POST',
      headers: orgHeaders(token),
      body: JSON.stringify({
        credentials: trimmed(input.credentials),
        survey_id: input.surveyId,
        survey_name: input.surveyName || undefined,
        scope: input.scope || 'team',
      }),
    }
  );
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as PlatformPullResult;
  if (!body.dataset_id) throw new Error('The platform did not return a file.');
  return body;
}

/** Pull the newest responses into a new version. Coding and weights stay on the same people. */
export async function refreshConnectorDataset(
  token: string,
  datasetId: string,
  credentials: Record<string, string>
): Promise<PlatformPullResult> {
  const response = await fetch(tensrApiUrl(`/datasets/${datasetId}/connector/refresh`), {
    method: 'POST',
    headers: orgHeaders(token),
    body: JSON.stringify({ credentials: trimmed(credentials) }),
  });
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as PlatformPullResult;
  if (!body.dataset_id) throw new Error('The platform did not return a refreshed file.');
  return body;
}
