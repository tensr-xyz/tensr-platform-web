import { waveRerunSidebarCopy, waveReviewFooter } from '@/lib/wave-refresh-reruns';

describe('waveRerunSidebarCopy (TEN-150 C1)', () => {
  it('lists tables and optional live / report / held rows for three shapes', () => {
    const minimal = waveRerunSidebarCopy({ tables: 3 });
    expect(minimal.title).toMatch(/re-runs/i);
    expect(minimal.rows[0]).toEqual({ label: 'Saved tables and charts', value: '3' });

    const full = waveRerunSidebarCopy({
      tables: 9,
      reportPages: 3,
      liveValues: 5,
      rules: 2,
      held: 2,
      heldQuestionLabel: 'Do you trust the brand?',
    });
    expect(full.rows.map(r => r.label)).toEqual([
      'Saved tables and charts',
      'Report pages',
      'Live values and commentary flags',
      'Rules and audiences',
      'Held until you match “Do you trust the brand?”',
    ]);
    expect(full.rows[4].warn).toBe(true);

    const zeroHeld = waveRerunSidebarCopy({ tables: 1, held: 0, liveValues: 0 });
    expect(zeroHeld.rows.some(r => r.warn)).toBe(false);
    expect(zeroHeld.rows.find(r => r.label.includes('Live'))?.value).toBe('0');
  });
});

describe('waveReviewFooter', () => {
  it('keeps Sources copy free of deck-slide wording', () => {
    expect(waveReviewFooter('sources')).toMatch(/live values/i);
    expect(waveReviewFooter('sources').toLowerCase()).not.toContain('slide');
    expect(waveReviewFooter('report')).toMatch(/slide order/i);
  });
});
