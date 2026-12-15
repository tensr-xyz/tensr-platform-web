import { quoteOpenHref, quoteProvenanceLabel } from './quote-provenance';

describe('quote-provenance', () => {
  it('builds a provenance label from pseudonym, segment and locator', () => {
    expect(
      quoteProvenanceLabel({
        provenance: {
          pseudonym: 'P01',
          segment: '18-34',
          locator: '00:12:04',
        },
      })
    ).toBe('P01 · 18-34 · 00:12:04');
  });

  it('prefers open_target.href and falls back to interview/passage path', () => {
    expect(
      quoteOpenHref({
        open_target: { href: '/flow/p/p1/interviews?interview=iv-1&passage=p9' },
      })
    ).toBe('/flow/p/p1/interviews?interview=iv-1&passage=p9');

    expect(
      quoteOpenHref(
        { interview_id: 'iv-2', passage_id: 'pass-3' },
        'proj-9'
      )
    ).toBe('/flow/p/proj-9/interviews?interview=iv-2&passage=pass-3');
  });
});
