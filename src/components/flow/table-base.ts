/** Shared table base copy so the pane and the agent read the same book fields. */

import {
  normalizeTableBasePopulation,
  type TableBasePopulation,
} from '@/lib/table-base-population';

export type TableBaseBook = {
  base_label?: string | null;
  base_population?: string | null;
  answered_n?: number | null;
  respondent_n?: number | null;
  weight?: {
    weight_aware?: boolean;
    weighted_n?: number | null;
    unweighted_n?: number | null;
    /** Kish effective sample size from the engine (Displayr/Q effective n). */
    kish_effective_base?: number | null;
    /** Alias used by NPS / techniques weight blocks. */
    kish_ess?: number | null;
  } | null;
};

function formatBase(value: number): string {
  return Math.round(value).toLocaleString('en-GB');
}

function effectiveNSuffix(weight: TableBaseBook['weight'] | null | undefined): string {
  if (!weight?.weight_aware) return '';
  const raw = weight.kish_effective_base ?? weight.kish_ess;
  if (raw == null) return '';
  const ess = Number(raw);
  if (!Number.isFinite(ess)) return '';
  return ` · Kish effective n ${formatBase(ess)}`;
}

/** "Base: …" once. A label that already starts with base is not prefixed again. */
export function baseLineFromLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '';
  if (/^base\s*:/i.test(trimmed)) return `Base:${trimmed.replace(/^base\s*:/i, '')}`;
  if (/^base\b/i.test(trimmed)) return `Base: ${trimmed.replace(/^base\s+/i, '')}`;
  return trimmed;
}

/** Footer figures from the engine's base_label when it carries the table base. */
export function footFromBaseLabel(label: string): string {
  const weighted = label.match(/([\d,.]+)\s*weighted\s*\(\s*unweighted\s*([\d,.]+)\s*\)/i);
  if (weighted) {
    const asInt = (raw: string) => {
      const number = Number(raw.replace(/,/g, ''));
      return Number.isFinite(number) ? Math.round(number).toLocaleString('en-GB') : raw;
    };
    return `${asInt(weighted[1])} weighted (${asInt(weighted[2])} unweighted)`;
  }
  const unweighted = label.match(/Unweighted,\s*n\s*=\s*([\d,.]+)/i);
  if (unweighted) {
    return `${unweighted[1]} respondents`;
  }
  return '';
}

/** Who-phrase for the chosen population (answered / asked / all respondents). */
export function basePopulationWho(raw: unknown): string {
  const mode: TableBasePopulation = normalizeTableBasePopulation(raw);
  if (mode === 'all') return 'all respondents';
  return mode;
}

/**
 * Short "Base: asked 500 of 800" clause for the table footnote.
 * Follows base_population (and the engine base_label's who-word) — never hardcodes
 * "answered" when the Base menu chose Asked or All (TEN-290 / TEN-163 C7).
 */
export function bannerBaseClause(book: TableBaseBook | null | undefined): string {
  if (!book) return '';
  const mode = normalizeTableBasePopulation(book.base_population);
  const phrase = basePopulationWho(mode);
  const nRaw =
    book.weight?.unweighted_n != null
      ? Number(book.weight.unweighted_n)
      : book.answered_n != null
        ? Number(book.answered_n)
        : null;
  if (nRaw == null || !Number.isFinite(nRaw)) return '';
  const n = formatBase(nRaw);
  const total =
    book.respondent_n != null && Number.isFinite(Number(book.respondent_n))
      ? formatBase(Number(book.respondent_n))
      : null;
  if (mode === 'all') {
    return total ? `Base: ${phrase} ${n} of ${total}` : `Base: ${phrase} (${n})`;
  }
  return total ? `Base: ${phrase} ${n} of ${total}` : `Base: ${phrase} ${n}`;
}

/** Title line and footer from the book the engine already computed. */
export function tableBaseCopy(book: TableBaseBook | null | undefined): {
  line: string;
  foot: string;
} {
  if (!book) return { line: '', foot: '' };
  const weight = book.weight;
  const ess = effectiveNSuffix(weight);
  const label = String(book.base_label || '').trim();
  if (label) {
    const line = baseLineFromLabel(label);
    const fromLabel = footFromBaseLabel(label);
    if (fromLabel) return { line, foot: `${fromLabel}${ess}` };
    if (weight?.weight_aware && weight.weighted_n != null && weight.unweighted_n != null) {
      return {
        line,
        foot: `${formatBase(Number(weight.weighted_n))} weighted (${formatBase(Number(weight.unweighted_n))} unweighted)${ess}`,
      };
    }
    if (book.respondent_n != null) {
      return { line, foot: `${formatBase(Number(book.respondent_n))} respondents` };
    }
    return { line, foot: label };
  }
  const clause = bannerBaseClause(book);
  if (clause && book.respondent_n != null) {
    return {
      line: clause,
      foot: `${formatBase(Number(book.respondent_n))} respondents`,
    };
  }
  if (weight?.weight_aware && weight.weighted_n != null && weight.unweighted_n != null) {
    const shown = formatBase(Number(weight.weighted_n));
    const unweighted = formatBase(Number(weight.unweighted_n));
    return {
      line: `Base: ${shown} weighted (unweighted ${unweighted})`,
      foot: `${shown} weighted (${unweighted} unweighted)${ess}`,
    };
  }
  if (book.respondent_n != null) {
    return {
      line: `Base: all respondents (${formatBase(Number(book.respondent_n))})`,
      foot: `${formatBase(Number(book.respondent_n))} respondents`,
    };
  }
  return { line: '', foot: '' };
}
