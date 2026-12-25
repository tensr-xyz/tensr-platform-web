/**
 * Lead, title, and footer come from the API result. Web displays those fields
 * and does not rewrite them from the model text or the user's wording.
 */

export type ApiResultCopyItem = {
  lead?: unknown;
  title?: unknown;
  footer?: unknown;
  base_footer?: unknown;
  baseFooter?: unknown;
  ok?: unknown;
  error?: unknown;
  summary?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
};

function textField(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function fieldOn(item: ApiResultCopyItem, keys: string[]): string {
  const nested = record(item.result);
  const summary = record(item.summary);
  const own = item as Record<string, unknown>;
  for (const key of keys) {
    const hit = textField(own[key]) || textField(nested[key]) || textField(summary[key]);
    if (hit) return hit;
  }
  return '';
}

/** A re-render that kept only the base and the weight, with no finding. */
export function baseOnlyLead(text: string): boolean {
  const line = typeof text === 'string' ? text.trim() : '';
  if (!line || !line.includes('n =')) return false;
  if (!line.includes('Weighted by') && !line.includes('Unweighted')) return false;
  if (line.includes('%') || line.includes('reaches') || line.includes('Spearman')) return false;
  return true;
}

function resultFailed(item: ApiResultCopyItem): boolean {
  const nested = record(item.result);
  const own = item as Record<string, unknown>;
  return own.ok === false || nested.ok === false || Boolean(own.error) || Boolean(nested.error);
}

/** The lead the API stamped, otherwise the answer the API sent, unchanged. */
export function displayLead(answer: string, results?: ApiResultCopyItem[]): string {
  const prose = typeof answer === 'string' ? answer : '';
  for (const item of results || []) {
    // A retry that worked is the reply. The first miss stays off the lead.
    if (resultFailed(item)) continue;
    const lead = fieldOn(item, ['lead', 'line']);
    if (!lead) continue;
    // A saved finding stays on screen when the reopened line is only the base.
    if (baseOnlyLead(lead) && prose.trim() && !baseOnlyLead(prose)) return prose;
    return lead;
  }
  return prose;
}

/** The title the API stamped on the result. */
export function displayTitle(results?: ApiResultCopyItem[]): string {
  for (const item of results || []) {
    const title = fieldOn(item, ['title']);
    if (title) return title;
  }
  return '';
}

/** The footer the API stamped on the result. */
export function displayFooter(results?: ApiResultCopyItem[]): string {
  for (const item of results || []) {
    const footer = fieldOn(item, ['base_footer', 'baseFooter', 'footer']);
    if (footer) return footer;
  }
  return '';
}

/** Footer stamped on a table book or pin. Custom notes stay the user's text. */
export function displayStampedFooter(source: unknown, customNote?: string | null): string {
  const book = record(source);
  const stamped =
    textField(book.base_footer) || textField(book.baseFooter) || textField(book.footer);
  const note = typeof customNote === 'string' ? customNote.trim() : '';
  if (stamped && note && !stamped.includes(note)) return `${stamped} ${note}`;
  return stamped || note;
}
