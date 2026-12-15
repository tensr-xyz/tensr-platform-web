'use client';

import Link from 'next/link';

import {
  quoteOpenHref,
  quoteProvenanceLabel,
  type ProvenanceQuote,
} from '@/lib/quote-provenance';

type CheckedQuotesProps = {
  quotes: ProvenanceQuote[];
  projectId?: string;
  emptyLabel?: string;
  testId?: string;
};

/** TEN-305 C15/C16: render checked quotes; paraphrases show as held-back summaries. */
export function CheckedQuotes({
  quotes,
  projectId,
  emptyLabel = 'No quotes yet.',
  testId = 'checked-quotes',
}: CheckedQuotesProps) {
  if (!quotes.length) {
    return (
      <p className="interview-content-report-muted" data-testid={testId}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="interview-content-report-quote-grid" data-testid={testId}>
      {quotes.map((quote, index) => {
        const heldBack = Boolean(quote.held_back || quote.kind === 'held_back');
        const href = heldBack ? null : quoteOpenHref(quote, projectId);
        const label = quoteProvenanceLabel(quote);
        const body = heldBack
          ? quote.summary || quote.text || ''
          : quote.text || quote.summary || '';
        const key = `${quote.person_label || 'q'}-${quote.passage_id || index}`;
        return (
          <div
            key={key}
            className="interview-content-report-quote"
            data-held-back={heldBack ? 'true' : 'false'}
            data-testid={heldBack ? 'checked-quote-held-back' : 'checked-quote'}
          >
            {heldBack ? (
              <p className="interview-content-report-quote-text">
                <span className="interview-content-report-muted">held back · </span>
                {body}
              </p>
            ) : (
              <p className="interview-content-report-quote-text">“{body}”</p>
            )}
            <div className="interview-content-report-muted">
              {href ? (
                <Link href={href} data-testid="checked-quote-open">
                  {label}
                </Link>
              ) : (
                label
              )}
              {quote.theme ? ` · ${quote.theme}` : ''}
            </div>
          </div>
        );
      })}
    </div>
  );
}
