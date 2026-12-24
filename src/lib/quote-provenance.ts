/** TEN-305 C16: provenance label + transcript open target for checked quotes. */

export type QuoteOpenTarget = {
  project_id?: string;
  interview_id?: string;
  passage_id?: string | null;
  line?: string | number | null;
  href?: string;
};

export type QuoteProvenance = {
  pseudonym?: string | null;
  segment?: string | null;
  locator?: string | null;
  timestamp?: string | null;
  passage_id?: string | null;
  open_target?: QuoteOpenTarget | null;
};

export type ProvenanceQuote = {
  text?: string;
  summary?: string;
  person_label?: string;
  segment?: string | null;
  timestamp?: string | null;
  passage_id?: string | null;
  locator?: string | null;
  held_back?: boolean;
  kind?: string;
  marker?: string;
  checked?: boolean;
  theme?: string;
  provenance?: QuoteProvenance;
  open_target?: QuoteOpenTarget | null;
  interview_id?: string | null;
  question?: string | null;
};

export function quoteProvenanceLabel(quote: ProvenanceQuote): string {
  const prov = quote.provenance;
  const person = prov?.pseudonym || quote.person_label || quote.interview_id || 'Participant';
  const segment = prov?.segment || quote.segment || null;
  const locator = prov?.locator || quote.locator || quote.timestamp || quote.passage_id || null;
  return [person, segment, locator].filter(Boolean).join(' · ');
}

export function quoteOpenHref(quote: ProvenanceQuote, projectId?: string): string | null {
  const target = quote.open_target || quote.provenance?.open_target || null;
  if (target?.href) return target.href;
  const interviewId = target?.interview_id || quote.interview_id;
  if (!projectId || !interviewId) return null;
  const params = [`interview=${encodeURIComponent(String(interviewId))}`];
  const passageId = target?.passage_id || quote.passage_id || quote.provenance?.passage_id;
  if (passageId) params.push(`passage=${encodeURIComponent(String(passageId))}`);
  return `/flow/p/${projectId}/interviews?${params.join('&')}`;
}
