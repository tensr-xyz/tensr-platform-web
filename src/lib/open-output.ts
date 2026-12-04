import type { RunTable } from '@/components/flow/run-document';

/** The output open beside the chat, as sent with a message (TEN-174 · context pill). */
export type OpenOutputSpec = {
  title: string;
  tables: Array<{ title: string; columns: string[]; rows: string[][] }>;
};

const MAX_TABLES = 3;
const MAX_ROWS = 40;
const MAX_COLUMNS = 14;

function clean(text: unknown): string {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The printed columns and rows of the open output, capped to a size the assistant reads.
 * Null when no output is open or nothing printed has rows, so nothing is sent or shown.
 */
export function openOutputSpec(input: {
  open: boolean;
  title: string;
  tables: RunTable[];
}): OpenOutputSpec | null {
  if (!input.open) return null;
  const tables = input.tables
    .map(table => ({
      title: clean(table.title),
      columns: (table.columns || []).slice(0, MAX_COLUMNS).map(clean),
      rows: (table.rows || [])
        .slice(0, MAX_ROWS)
        .map(row => row.slice(0, MAX_COLUMNS).map(clean))
        .filter(row => row.some(Boolean)),
    }))
    .filter(table => table.columns.some(Boolean) && table.rows.length > 0)
    .slice(0, MAX_TABLES);
  if (!tables.length) return null;
  return { title: clean(input.title), tables };
}

/** The pill text: names the output by its title, never an id. */
export function openOutputLabel(title: string | null | undefined): string {
  const name = clean(title);
  return name ? `Open output · ${name}` : 'Open output';
}
