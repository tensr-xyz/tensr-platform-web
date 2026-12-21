/** Column names from tensr-api GET /datasets/{id}/schema */
export function columnNamesFromSchemaResponse(json: { schema?: { name: string }[] }): string[] {
  return (json.schema ?? []).map(col => col.name).filter(Boolean);
}

/** Schema rows, including the column type the API stamped. */
export function schemaColumnsFromResponse(json: {
  schema?: Array<{
    name: string;
    column_kind?: string | null;
    role?: string | null;
    producing_operation?: string | null;
  }>;
}): Array<{
  name: string;
  column_kind?: string | null;
  role?: string | null;
  producing_operation?: string | null;
}> {
  return (json.schema ?? []).filter(col => col.name);
}
