/** Starter chips from the open dataset, not a hardcoded NBA example. */

import { columnKind, type ColumnKindRecord } from '@/lib/column-kind';

const HIDDEN = new Set(['_row_uid', '_source_row_uids', '_weight', 'select', 'id']);

export type StarterColumn = ColumnKindRecord & {
  id?: string;
  header?: string;
  type?: string;
  uniqueCount?: number;
};

function label(column: StarterColumn): string {
  return (column.header || column.id || '').trim();
}

function typeText(column: StarterColumn): string {
  return String(column.type || '')
    .trim()
    .toLowerCase();
}

function isNumeric(column: StarterColumn): boolean {
  const type = typeText(column);
  return (
    type.includes('number') ||
    type.includes('numeric') ||
    type.includes('float') ||
    type.includes('int') ||
    type.includes('decimal')
  );
}

function isHighUniquenessInteger(column: StarterColumn): boolean {
  if (typeof column.uniqueCount !== 'number' || column.uniqueCount < 40) return false;
  return isNumeric(column) || typeText(column).includes('int');
}

export function isIdColumn(column: StarterColumn): boolean {
  if (columnKind(column) === 'id') return true;
  const id = String(column.id || '').trim();
  if (id.startsWith('_')) return true;
  return isHighUniquenessInteger(column);
}

function isDateColumn(column: StarterColumn): boolean {
  const type = typeText(column);
  return type.includes('date') || type.includes('datetime') || type.includes('timestamp');
}

/** More than about 12 distinct values is a continuous column, such as Age. */
function isContinuous(column: StarterColumn): boolean {
  return typeof column.uniqueCount === 'number' && column.uniqueCount > 12;
}

function crosstabColumns(columns: StarterColumn[]): StarterColumn[] {
  const eligible = columns.filter(
    column =>
      column.id &&
      !HIDDEN.has(column.id) &&
      !isNumeric(column) &&
      !isContinuous(column) &&
      !isIdColumn(column) &&
      !isDateColumn(column)
  );
  const counted = eligible.filter(column => typeof column.uniqueCount === 'number');
  if (counted.length) {
    return [...eligible].sort((a, b) => (a.uniqueCount ?? 99) - (b.uniqueCount ?? 99));
  }
  return eligible;
}

export function starterPromptsForColumns(
  columns: StarterColumn[],
  options?: { notebook?: boolean }
): string[] {
  const usable = columns.filter(
    column => column.id && !HIDDEN.has(column.id) && !isIdColumn(column)
  );
  const numeric = usable.filter(isNumeric);
  const categorical = crosstabColumns(columns);
  const continuous = usable.filter(column => isContinuous(column) && !isDateColumn(column));
  const prompts: string[] = [];
  if (options?.notebook) {
    if (numeric.length >= 2) {
      prompts.push(`Plot ${label(numeric[0])} against ${label(numeric[1])}`);
      prompts.push(`Run a correlation matrix on the numeric columns`);
    }
    if (numeric[0]) prompts.push(`Flag outliers in ${label(numeric[0])}`);
    if (categorical[0] && numeric[0]) {
      prompts.push(`Group by ${label(categorical[0])} and summarise ${label(numeric[0])}`);
    }
  } else {
    if (categorical.length >= 2) {
      prompts.push(
        `Make a crosstab of ${label(categorical[0])} by ${label(categorical[1])} with column percentages`
      );
    } else if (continuous[0] && categorical[0]) {
      prompts.push(
        `Bin ${label(continuous[0])} and crosstab it by ${label(categorical[0])} with column percentages`
      );
    } else if (continuous[0]) {
      prompts.push(`Bin ${label(continuous[0])} before using it in a crosstab`);
    }
    if (numeric.length >= 2) {
      prompts.push(`Plot the correlation between ${label(numeric[0])} and ${label(numeric[1])}`);
    } else if (numeric[0] && categorical[0]) {
      prompts.push(`Compare ${label(numeric[0])} across ${label(categorical[0])}`);
    }
    if (categorical[0]) {
      prompts.push(`Filter rows where ${label(categorical[0])} meets a condition`);
    }
    prompts.push('Summarise this dataset and flag outliers');
  }
  const unique = prompts.filter((prompt, index) => prompt && prompts.indexOf(prompt) === index);
  if (unique.length) return unique.slice(0, 5);
  return options?.notebook
    ? ['Summarise the numeric columns', 'Flag outliers in a numeric column']
    : [
        'Summarise this dataset and flag outliers',
        'Make a crosstab of two categorical columns with column percentages',
        'Compare a numeric column across groups',
      ];
}
