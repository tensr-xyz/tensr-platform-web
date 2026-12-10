import { looksLikeSameStudy, matchWave, type WaveColumn } from '@/lib/wave-match';

export type WaveUpdateOffer = {
  previousId: string;
  previousName: string;
  nextId: string;
  nextName: string;
  matchedCount: number;
  previousCount: number;
  outputCount: number;
};

/** Copy for the Sources upload banner: "Is A a new wave of B?" */
export function waveUpdateOfferCopy(offer: WaveUpdateOffer): {
  headline: string;
  detail: string;
} {
  const matched = offer.matchedCount;
  const total = offer.previousCount;
  const outputs = offer.outputCount;
  const questionWord = total === 1 ? 'question' : 'questions';
  const outputWord = outputs === 1 ? 'output' : 'outputs';
  return {
    headline: `Is ${offer.nextName} a new wave of ${offer.previousName}?`,
    detail:
      outputs > 0
        ? `${matched} of ${total} ${questionWord} match by name or label. Updating re-runs your ${outputs} saved ${outputWord} on the new data.`
        : `${matched} of ${total} ${questionWord} match by name or label. Updating swaps in the new data and keeps your outputs.`,
  };
}

/** Build an offer when the uploaded file looks like the same study (≥80% overlap). */
export function waveUpdateOfferFromColumns(args: {
  previousId: string;
  previousName: string;
  previous: WaveColumn[];
  nextId: string;
  nextName: string;
  next: WaveColumn[];
  outputCount?: number;
  threshold?: number;
}): WaveUpdateOffer | null {
  const previous = args.previous.filter(column => column.name);
  const next = args.next.filter(column => column.name);
  if (!looksLikeSameStudy(previous, next, args.threshold ?? 0.8)) return null;
  const matched = matchWave(previous, next);
  return {
    previousId: args.previousId,
    previousName: args.previousName.trim() || 'the open file',
    nextId: args.nextId,
    nextName: args.nextName.trim() || 'this file',
    matchedCount: matched.byName.length + matched.byLabel.length,
    previousCount: previous.length,
    outputCount: Math.max(0, args.outputCount ?? 0),
  };
}
