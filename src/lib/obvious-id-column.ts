import { columnKind, type ColumnKindRecord } from '@/lib/column-kind';

export type IdColumnRecord = { name: string } & ColumnKindRecord;

/** Shared column the API record marks as an id. Name and label are not used. */
export function pickObviousIdColumn(columns: IdColumnRecord[]): string | null {
  for (const column of columns) {
    if (columnKind(column) === 'id' && column.name) return column.name;
  }
  return null;
}
