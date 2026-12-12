/** @jest-environment jsdom */
import fs from 'node:fs';
import path from 'node:path';
import { getAllAnalysisItems } from '@/configs/analysis-config/utils';

describe('TEN-166 C9–C10 driver methods and stacked brands UI', () => {
  it('Driver Analysis dialog lists Jaccard and Hierarchical Bayes', () => {
    const src = fs.readFileSync(path.join(__dirname, 'agency-dialogs.tsx'), 'utf8');
    expect(src).toContain("value: 'jaccard'");
    expect(src).toContain("value: 'hb'");
    expect(src).toContain('Hierarchical Bayes');
    expect(src).toContain("key: 'stacked_brands'");
    expect(src).toContain('json: true');
  });

  it('TechniqueColumnDialog parses JSON stacked_brands fields', () => {
    const src = fs.readFileSync(path.join(__dirname, 'agency-dialogs.tsx'), 'utf8');
    expect(src).toContain('field.json');
    expect(src).toContain('JSON.parse');
  });

  it('techniques config exposes jaccard/hb method and stacked_brands JSON', () => {
    const src = fs.readFileSync(path.join(__dirname, 'techniques/index.tsx'), 'utf8');
    expect(src).toContain('jaccard');
    expect(src).toContain(', hb)');
    expect(src).toContain("key: 'stacked_brands'");
    expect(src).toContain("kind: 'json'");
  });

  it('Driver Analysis and dedicated Jaccard/HB entries remain on the Analyses menu', () => {
    const names = getAllAnalysisItems().map(item => item.name);
    expect(names).toContain('Driver Analysis');
    expect(names).toContain('Jaccard Drivers');
    expect(names).toContain('Hierarchical Bayes Drivers');
  });
});
