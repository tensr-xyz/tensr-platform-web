import { EXPORT_GUIDES, EXPORT_GUIDE_FOOTER, exportGuideFor } from './export-guides';
import { FALLBACK_CONNECTORS } from './survey-connectors';

describe('export guides for tools without a live connection (TEN-158 C6)', () => {
  it('drops decided-out platforms from Import (QuestionPro, Google Forms, Alida, Dynata, UNICOM)', () => {
    const ids = EXPORT_GUIDES.map(guide => guide.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['questionpro', 'google_forms', 'alida', 'dynata', 'unicom']) {
      expect(ids).not.toContain(id);
      expect(exportGuideFor(id)).toBeNull();
    }
    for (const label of ['QuestionPro', 'Google Forms', 'Alida Sparq', 'Dynata', 'UNICOM']) {
      expect(EXPORT_GUIDES.some(guide => guide.label.includes(label.split(' ')[0]))).toBe(false);
    }
  });

  it.each(
    EXPORT_GUIDES.length
      ? EXPORT_GUIDES.map(guide => [guide.label, guide] as const)
      : ([
          [
            'empty guides list',
            { id: '', label: '', best: '', steps: ['Add the downloaded file'] },
          ],
        ] as const)
  )('%s gives steps that end in adding a file, in customer words', (_label, guide) => {
    if (!EXPORT_GUIDES.length) {
      expect(EXPORT_GUIDES).toEqual([]);
      return;
    }
    expect(guide.steps.length).toBeGreaterThanOrEqual(2);
    expect(guide.steps[guide.steps.length - 1]).toMatch(/Add the downloaded file/);
    for (const step of guide.steps) {
      expect(step.trim()).not.toBe('');
      expect(step).not.toMatch(/\b[a-z]+_[a-z_]+\b/);
    }
    expect(guide.label).toBeTruthy();
    expect(guide.best).toBeTruthy();
  });

  it('never lists a tool that already has a live connection', () => {
    const live = FALLBACK_CONNECTORS.map(row => row.id);
    for (const guide of EXPORT_GUIDES) expect(live).not.toContain(guide.id);
  });

  it('returns nothing for unknown or retired guide ids', () => {
    expect(exportGuideFor('')).toBeNull();
    expect(exportGuideFor('nonsense')).toBeNull();
    expect(exportGuideFor('alida')).toBeNull();
    expect(EXPORT_GUIDE_FOOTER).toMatch(/Request a connector/);
  });
});
