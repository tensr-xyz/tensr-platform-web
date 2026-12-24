/**
 * TEN-96 C7: the conjoint card names attributes from Level utilities.
 * Add to Report must use those same labels when the importance table still
 * carries the column codes.
 */

type LabelTable = {
  title: string;
  columns: string[];
  rows: string[][];
};

function fold(value: string): string {
  return value.trim().toLowerCase();
}

function columnIndex(table: LabelTable, name: string): number {
  const wanted = fold(name);
  return table.columns.findIndex(column => fold(column) === wanted);
}

function isConjointOp(op: string | null | undefined): boolean {
  const text = fold(String(op || ''));
  return text === 'conjoint' || text.startsWith('conjoint_') || text === 'choice_simulator';
}

/** Rewrite Attribute importance codes to the labels the level table already shows. */
export function withConjointAttributeLabels<T extends LabelTable>(
  op: string | null | undefined,
  tables: T[]
): T[] {
  if (!isConjointOp(op)) return tables;
  const levelTable = tables.find(table => fold(table.title) === 'level utilities');
  const importance = tables.find(table => fold(table.title) === 'attribute importance');
  if (!levelTable || !importance) return tables;
  const levelAttr = columnIndex(levelTable, 'attribute');
  const importanceAttr = columnIndex(importance, 'attribute');
  if (levelAttr < 0 || importanceAttr < 0) return tables;

  const labels = new Map<string, string>();
  for (const row of levelTable.rows) {
    const label = String(row[levelAttr] ?? '').trim();
    if (label) labels.set(fold(label), label);
  }
  if (!labels.size) return tables;

  let changed = false;
  const rows = importance.rows.map(row => {
    const current = String(row[importanceAttr] ?? '').trim();
    const labelled = labels.get(fold(current));
    if (!labelled || labelled === current) return row;
    changed = true;
    const next = row.slice();
    next[importanceAttr] = labelled;
    return next;
  });
  if (!changed) return tables;
  return tables.map(table => (table === importance ? { ...table, rows } : table));
}
