/** Calibration factors for purchase intent: one number per answer, keyed by the answer label. */

export type CalibrationRow = {
  category: string;
  label: string;
  /** How many people gave this answer. */
  n: number;
  /** The suggested factor from the answer wording, or null when none could be read. */
  factor: number | null;
};

export type CalibrationInputs = Record<string, string>;

export function suggestedInputs(rows: CalibrationRow[]): CalibrationInputs {
  const out: CalibrationInputs = {};
  for (const row of rows) {
    out[row.category] = row.factor === null || row.factor === undefined ? '' : String(row.factor);
  }
  return out;
}

export function parseCalibrationRows(payload: unknown): CalibrationRow[] {
  const raw = (payload as { categories?: unknown } | null)?.categories;
  if (!Array.isArray(raw)) return [];
  const rows: CalibrationRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const category = String(row.category ?? '').trim();
    if (!category) continue;
    const factor =
      typeof row.factor === 'number' && Number.isFinite(row.factor) ? row.factor : null;
    rows.push({
      category,
      label: String(row.label ?? '').trim() || category,
      n: typeof row.n === 'number' ? row.n : 0,
      factor,
    });
  }
  return rows;
}

export const FACTOR_MIN = 0;
export const FACTOR_MAX = 100;

/**
 * The calibration map to send, keyed by answer label.
 * Nothing typed and nothing suggested sends no map, so the server decides.
 * An answer someone gave must have a factor; an answer nobody gave may stay blank.
 */
export function buildCalibration(
  rows: CalibrationRow[],
  inputs: CalibrationInputs
): { calibration?: Record<string, number>; error?: string } {
  if (!rows.length) return {};
  const typed = rows.some(row => (inputs[row.category] ?? '').trim() !== '');
  if (!typed) return {};
  const calibration: Record<string, number> = {};
  for (const row of rows) {
    const text = (inputs[row.category] ?? '').trim();
    if (!text) {
      if (row.n > 0) return { error: `Say how much “${row.label}” counts.` };
      continue;
    }
    const value = Number(text);
    if (!Number.isFinite(value) || value < FACTOR_MIN || value > FACTOR_MAX) {
      return {
        error: `“${row.label}” needs a number from ${FACTOR_MIN} to ${FACTOR_MAX}.`,
      };
    }
    // Key by the answer label (what people read) and by the stored category code so
    // the engine can resolve either shape against the dataset's value labels.
    calibration[row.label] = value;
    if (row.category && row.category !== row.label) {
      calibration[row.category] = value;
    }
  }
  return { calibration };
}
