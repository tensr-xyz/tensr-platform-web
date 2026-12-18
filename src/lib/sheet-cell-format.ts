/** Design / raked weight columns: name contains "weight" (weight, weight_5, design_weight). */
const WEIGHT_COLUMN = /weight/i;

/** Paper 4a Responses sheet: weight cells are two decimal places, not raw floats. */
const WEIGHT_DECIMALS = 2;

export function isWeightColumnId(columnId?: string | null): boolean {
  return Boolean(columnId && WEIGHT_COLUMN.test(columnId));
}

export function formatSheetCellDisplay(value: unknown, columnId?: string): string {
  if (value === null || value === undefined) return '';
  if (isWeightColumnId(columnId)) {
    const number = typeof value === 'number' ? value : Number(String(value).trim());
    if (!Number.isFinite(number)) return String(value);
    return number.toFixed(WEIGHT_DECIMALS);
  }
  // Whole-number ids stored as "1001.0" / 1001.0 read without the trailing .0.
  if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)) {
    return String(value);
  }
  const text = String(value).trim();
  if (/^-?\d+\.0$/.test(text)) return text.slice(0, -2);
  return String(value);
}

/**
 * Responses sheet column subtitle (Paper 4a): "abc" / "123" only — never
 * nominal, ordinal, or scale. Numeric storage (including labelled codes) is
 * 123; text and categorical measures are abc.
 */
export function sheetColumnHint(
  meta?: {
    type?: string | null;
    measure?: string | null;
    value_labels?: Record<string, string> | null;
  } | null
): string {
  const type = String(meta?.type || '').toLowerCase();
  const measure = String(meta?.measure || '').toLowerCase();
  const labelled = Object.keys(meta?.value_labels || {}).length >= 2;
  // A choice question stores numbers but reads as words: it is never "123".
  // Slim schema drops value labels, so ordinal still reads as a choice.
  if (measure === 'nominal' || measure === 'ordinal') return 'abc';
  if (
    ['numeric', 'number', 'float', 'integer', 'double', 'int'].includes(type) ||
    measure === 'scale'
  ) {
    return '123';
  }
  if (
    measure === 'ordinal' ||
    ['categorical', 'string', 'text', 'boolean', 'id', 'date'].includes(type)
  ) {
    return 'abc';
  }
  if (type) return 'abc';
  return '\u00a0';
}

/**
 * Responses heading: the question label when the file has one, otherwise the
 * stored name. The inspector and the sheet header both read this, so a raw
 * column name is never the large title.
 */
export function responsesColumnTitle(
  meta?: { name?: string | null; label?: string | null } | null,
  fallback = ''
): string {
  const label = String(meta?.label || '').trim();
  if (label) return label;
  const name = String(meta?.name || '').trim();
  if (name) return name;
  return String(fallback || '').trim();
}

/**
 * Responses inspector type (TEN-253): single choice / multiple / numeric / text.
 * Never "scale" for a categorical — labelled codes are single choice.
 */
export function variablePanelKind(
  meta?: {
    type?: string | null;
    measure?: string | null;
    value_labels?: Record<string, string> | null;
    role?: string | null;
    multiple?: boolean | null;
  } | null,
  codeCount = 0
): string {
  const measure = String(meta?.measure || '').toLowerCase();
  const type = String(meta?.type || '').toLowerCase();
  const role = String(meta?.role || '').toLowerCase();
  const labels = meta?.value_labels || {};
  const labelled = Object.keys(labels).length >= 2;
  const bits: string[] = [];

  if (meta?.multiple) {
    bits.push('Multiple');
  } else if (labelled) {
    // Labelled codes are a choice question whatever the stored measure/type says
    // (SPSS often stores Region as numeric/scale).
    bits.push('Single choice');
  } else if (['string', 'text', 'open', 'open_end'].includes(type) || measure === 'text') {
    bits.push('Text');
  } else if (measure === 'nominal' || measure === 'ordinal') {
    bits.push('Single choice');
  } else if (
    measure === 'scale' ||
    ['numeric', 'number', 'float', 'integer', 'double', 'int'].includes(type) ||
    role === 'weight'
  ) {
    bits.push('Numeric');
  } else if (type) {
    bits.push(type.charAt(0).toUpperCase() + type.slice(1));
  }

  if (codeCount > 0 && bits[0] !== 'Numeric' && bits[0] !== 'Text') {
    bits.push(`${codeCount} code${codeCount === 1 ? '' : 's'}`);
  }
  return bits.join(' · ');
}
