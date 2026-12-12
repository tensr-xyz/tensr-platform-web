/** TEN-306 C25 · workspace project fields (J1). */

import { flowJson } from '@/lib/flow-api';

export type ProjectFieldChoice = 'single' | 'multiple';

export type ProjectFieldDefinition = {
  id: string;
  name: string;
  choice: ProjectFieldChoice;
  required: boolean;
  options: string[];
};

export type ProjectFieldValues = Record<string, string | string[]>;

export type ProjectFieldsResponse = {
  ok?: boolean;
  fields?: ProjectFieldDefinition[];
  suggested?: string[];
};

export const SUGGESTED_PROJECT_FIELDS = ['Client', 'Brand', 'Market', 'Method'] as const;

/** Shared in-flight + short cache so dialog/home remounts cannot spam GET (QA 12 Dec). */
const FIELDS_CACHE_MS = 8_000;
let fieldsCache: { at: number; data: ProjectFieldsResponse } | null = null;
let fieldsInflight: Promise<ProjectFieldsResponse> | null = null;

/** Test helper: clear the shared cache between Jest cases. */
export function resetProjectFieldsLoadCache(): void {
  fieldsCache = null;
  fieldsInflight = null;
}

export async function loadProjectFields(): Promise<ProjectFieldsResponse> {
  const now = Date.now();
  if (fieldsCache && now - fieldsCache.at < FIELDS_CACHE_MS) {
    return fieldsCache.data;
  }
  if (fieldsInflight) return fieldsInflight;
  fieldsInflight = flowJson<ProjectFieldsResponse>('/api/project-fields')
    .then(data => {
      fieldsCache = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      fieldsInflight = null;
    });
  return fieldsInflight;
}

export async function saveProjectFields(
  fields: Array<Record<string, unknown>>
): Promise<ProjectFieldsResponse> {
  const data = await flowJson<ProjectFieldsResponse>('/api/project-fields', {
    method: 'PUT',
    body: JSON.stringify({ fields }),
  });
  fieldsCache = { at: Date.now(), data };
  fieldsInflight = null;
  return data;
}

export function parsePastedOptions(raw: string): string[] {
  const text = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!text) return [];
  const lines = text.includes('\n') ? text.split('\n') : [text];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const parts =
      line.includes('\t') || (line.includes(',') && line.includes('"'))
        ? splitDelimited(line)
        : line.includes(',')
          ? splitDelimited(line)
          : [line.trim()];
    for (const part of parts) {
      const label = part.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(label);
    }
  }
  return out;
}

function splitDelimited(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map(part => part.trim());
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

export function fieldLabelValue(
  fields: Record<string, string | string[]> | undefined,
  name: string
): string {
  const raw = fields?.[name];
  if (Array.isArray(raw)) return raw.join(', ');
  return typeof raw === 'string' ? raw : '';
}

export function projectMatchesFieldFilter(
  project: { fields?: Record<string, string | string[]>; field_values?: ProjectFieldValues },
  definitions: ProjectFieldDefinition[],
  fieldName: string,
  value: string
): boolean {
  const def = definitions.find(
    row => row.name.toLowerCase() === fieldName.toLowerCase() || row.id === fieldName
  );
  if (!def || !value.trim()) return true;
  const fromLabels = project.fields?.[def.name];
  const fromIds = project.field_values?.[def.id];
  const raw = fromLabels ?? fromIds;
  if (raw == null) return false;
  const want = value.trim().toLowerCase();
  if (Array.isArray(raw)) return raw.some(item => String(item).trim().toLowerCase() === want);
  return String(raw).trim().toLowerCase() === want;
}

export function blankFieldDraft(name = ''): ProjectFieldDefinition {
  return {
    id: `draft-${Math.random().toString(36).slice(2, 10)}`,
    name,
    choice: 'single',
    required: false,
    options: [],
  };
}
