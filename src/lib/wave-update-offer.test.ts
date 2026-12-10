import { waveUpdateOfferCopy, waveUpdateOfferFromColumns } from './wave-update-offer';

describe('waveUpdateOfferFromColumns', () => {
  it.each([
    {
      shape: 'coffee-like rename with many shared names',
      previous: [
        { name: 'region', label: 'Region' },
        { name: 'gender', label: 'Gender' },
        { name: 'sat', label: 'Satisfaction' },
        { name: 'trust', label: 'Trust' },
        { name: 'spend', label: 'Weekly spend' },
      ],
      next: [
        { name: 'region_w2', label: 'Region' },
        { name: 'gender', label: 'Gender' },
        { name: 'sat', label: 'Satisfaction' },
        { name: 'trust', label: 'Trust' },
        { name: 'spend', label: 'Weekly spend' },
      ],
      expectOffer: true,
    },
    {
      shape: 'open-end coding columns with one unmatched theme',
      previous: [
        { name: 'oe_theme_a', label: 'Theme A' },
        { name: 'oe_theme_b', label: 'Theme B' },
        { name: 'oe_theme_c', label: 'Theme C' },
        { name: 'id', label: 'Respondent' },
      ],
      next: [
        { name: 'oe_theme_a', label: 'Theme A' },
        { name: 'oe_theme_b', label: 'Theme B' },
        { name: 'oe_theme_c2', label: 'Theme C' },
        { name: 'id', label: 'Respondent' },
      ],
      expectOffer: true,
    },
    {
      shape: 'different study under 80%',
      previous: [
        { name: 'a', label: 'One' },
        { name: 'b', label: 'Two' },
        { name: 'c', label: 'Three' },
        { name: 'd', label: 'Four' },
        { name: 'e', label: 'Five' },
      ],
      next: [
        { name: 'a', label: 'One' },
        { name: 'z', label: 'Zebra' },
        { name: 'y', label: 'Yacht' },
        { name: 'x', label: 'X-ray' },
        { name: 'w', label: 'Whale' },
      ],
      expectOffer: false,
    },
  ])('$shape', ({ previous, next, expectOffer }) => {
    const offer = waveUpdateOfferFromColumns({
      previousId: 'p1',
      previousName: 'study_w1.sav',
      previous,
      nextId: 'n1',
      nextName: 'study_w2.sav',
      next,
      outputCount: 7,
    });
    if (expectOffer) {
      expect(offer).not.toBeNull();
      expect(offer!.matchedCount).toBeGreaterThanOrEqual(4);
      const copy = waveUpdateOfferCopy(offer!);
      expect(copy.headline).toContain('study_w2.sav');
      expect(copy.headline).toContain('study_w1.sav');
      expect(copy.detail).toMatch(/7 saved outputs/);
    } else {
      expect(offer).toBeNull();
    }
  });
});
