import { EXPORT_GUIDES, EXPORT_GUIDE_FOOTER, exportGuideFor } from './export-guides';
import { FALLBACK_CONNECTORS } from './survey-connectors';

describe('export guides for tools without a live connection', () => {
  it('covers the survey tools customers ask about, once each', () => {
    const ids = EXPORT_GUIDES.map(guide => guide.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['questionpro', 'google_forms', 'alida']) {
      expect(ids).toContain(id);
    }
  });

  it.each(EXPORT_GUIDES.map(guide => [guide.label, guide] as const))(
    '%s gives steps that end in adding a file, in customer words',
    (_label, guide) => {
      expect(guide.steps.length).toBeGreaterThanOrEqual(2);
      expect(guide.steps[guide.steps.length - 1]).toMatch(/Add the downloaded file/);
      for (const step of guide.steps) {
        expect(step.trim()).not.toBe('');
        // No variable names or snake_case ids in anything a customer reads.
        expect(step).not.toMatch(/\b[a-z]+_[a-z_]+\b/);
      }
      expect(guide.label).toBeTruthy();
      expect(guide.best).toBeTruthy();
    }
  );

  it('points to a format that keeps labels wherever the tool offers one', () => {
    for (const id of ['questionpro', 'alida']) {
      expect(exportGuideFor(id)?.steps.join(' ')).toMatch(/SPSS \(\.sav\)/);
    }
    expect(exportGuideFor('google_forms')?.steps.join(' ')).toMatch(/question text/);
    expect(exportGuideFor('dynata')).toBeNull();
    expect(exportGuideFor('unicom')).toBeNull();
  });

  it('never lists a tool that already has a live connection', () => {
    const live = FALLBACK_CONNECTORS.map(row => row.id);
    for (const guide of EXPORT_GUIDES) expect(live).not.toContain(guide.id);
  });

  it('finds a guide by id and returns nothing for an unknown one', () => {
    expect(exportGuideFor('alida')?.label).toBe('Alida Sparq');
    expect(exportGuideFor('')).toBeNull();
    expect(exportGuideFor('nonsense')).toBeNull();
    expect(EXPORT_GUIDE_FOOTER).toMatch(/Request a connector/);
  });
});
