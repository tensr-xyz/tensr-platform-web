'use client';

/** TEN-305 C48: compare findings to an attached deck without citing it as data. */
export type AgainstTheDeckPayload = {
  title?: string;
  body?: string;
  footnote?: string;
  attachment_names?: string[];
  cited_as_data?: boolean;
};

export function AgainstTheDeckCard({ card }: { card: AgainstTheDeckPayload | null | undefined }) {
  if (!card) return null;
  const title = card.title || 'Against the deck';
  const footnote = card.footnote || 'From the attachment · not cited as data';
  return (
    <section className="against-the-deck" aria-label={title}>
      <h3 className="against-the-deck-title">{title}</h3>
      {card.body ? <p className="against-the-deck-body">{card.body}</p> : null}
      <p className="against-the-deck-footnote">{footnote}</p>
    </section>
  );
}
