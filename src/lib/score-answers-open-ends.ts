/** Open-text columns for Score answers (Search analyses → Sentiment / Classifier). */

import type { ColumnOption, SchemaColumn } from '@/lib/dialog-columns';
import { isOpenEndColumn, type FlowColumn } from '@/lib/flow-columns';

function asFlowColumn(column: SchemaColumn): FlowColumn {
  return {
    name: column.name,
    label: column.label || column.name,
    type: column.type || undefined,
    measure: column.measure || undefined,
    value_labels: column.value_labels || undefined,
    multi_response: Boolean(column.multi_response),
  };
}

/**
 * Answers to score: open text only, shown by question label.
 * Falls back to non-numeric options when the schema is still loading.
 */
export function openTextOptionsForScoring(
  options: readonly ColumnOption[],
  schema: readonly SchemaColumn[] | null | undefined
): { value: string; label: string }[] {
  if (schema && schema.length) {
    const byName = new Map(schema.map(column => [column.name, column]));
    const openEnds = options
      .map(option => {
        const meta = byName.get(option.name);
        if (!meta) return null;
        if (!isOpenEndColumn(asFlowColumn(meta))) return null;
        return { value: option.name, label: option.label || meta.label || option.name };
      })
      .filter((row): row is { value: string; label: string } => Boolean(row));
    if (openEnds.length) return openEnds;
  }
  // Schema missing: prefer non-numeric, never every variable including Region/Gender.
  return options
    .filter(option => !option.numeric)
    .map(option => ({ value: option.name, label: option.label || option.name }));
}
