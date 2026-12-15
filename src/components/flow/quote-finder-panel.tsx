'use client';

import { useState } from 'react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import { quoteOpenHref, quoteProvenanceLabel, type ProvenanceQuote } from '@/lib/quote-provenance';
import { CheckedQuotes } from '@/components/flow/checked-quotes';
import './quote-finder-panel.css';

type QuoteFinderGroup = {
  theme: string;
  count: number;
  quotes: ProvenanceQuote[];
};

type QuoteFinderResult = {
  q?: string;
  ask_prompt?: string;
  count?: number;
  groups?: QuoteFinderGroup[];
  quotes?: ProvenanceQuote[];
};

type QuoteFinderPanelProps = {
  projectId: string;
  onAskInChat?: (prompt: string) => void;
};

export function QuoteFinderPanel({ projectId, onAskInChat }: QuoteFinderPanelProps) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuoteFinderResult | null>(null);

  const runSearch = async () => {
    setBusy(true);
    setError(null);
    try {
      const page = await flowJson<QuoteFinderResult>(
        `/api/projects/${projectId}/quote-finder`,
        {
          method: 'POST',
          body: JSON.stringify({ q: query }),
        }
      );
      setResult(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quote Finder failed.');
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  const groups = result?.groups || [];
  const askPrompt = result?.ask_prompt || query;

  return (
    <section className="quote-finder-panel" data-testid="quote-finder-panel">
      <div className="quote-finder-head">
        <h3 className="quote-finder-title">Quote Finder</h3>
        <p className="quote-finder-kicker">
          Verbatim search across interviews · checked quotes only
        </p>
      </div>
      <div className="quote-finder-controls">
        <Input
          className="quote-finder-input"
          data-testid="quote-finder-input"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') void runSearch();
          }}
          placeholder="Search quotes (e.g. pricing, #concept)"
        />
        <Button
          type="button"
          className="flow-btn"
          data-testid="quote-finder-search"
          disabled={busy}
          onClick={() => void runSearch()}
        >
          {busy ? 'Searching…' : 'Search'}
        </Button>
        {onAskInChat && askPrompt ? (
          <Button
            type="button"
            className="flow-btn"
            data-testid="quote-finder-ask-chat"
            onClick={() => onAskInChat(askPrompt)}
          >
            Ask this in Analyse →
          </Button>
        ) : null}
      </div>
      {error ? <p className="quote-finder-error">{error}</p> : null}
      {result ? (
        <div className="quote-finder-results" data-testid="quote-finder-results">
          <p className="quote-finder-count">
            {result.count || 0} checked quote{(result.count || 0) === 1 ? '' : 's'}
          </p>
          {groups.length ? (
            groups.map(group => (
              <div key={group.theme} className="quote-finder-group">
                <h4 className="quote-finder-theme">
                  {group.theme} · {group.count}
                </h4>
                <CheckedQuotes
                  projectId={projectId}
                  quotes={group.quotes}
                  testId={`quote-finder-group-${group.theme}`}
                />
              </div>
            ))
          ) : (
            <p className="quote-finder-empty">No checked quotes matched.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function ChatWithQuoteFinder({
  projectId,
  onAsk,
}: {
  projectId: string;
  onAsk?: (prompt: string) => void;
}) {
  return (
    <div data-testid="chat-with-quote-finder">
      <QuoteFinderPanel projectId={projectId} onAskInChat={onAsk} />
    </div>
  );
}

// Keep helpers imported for tests that assert provenance links without rendering.
export { quoteOpenHref, quoteProvenanceLabel };
