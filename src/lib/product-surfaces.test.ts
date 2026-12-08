/**
 * The assistant's product guide quotes the labels of the table edit screens
 * (tensr-api `app/assistant/v2/product_surfaces.py`). When a label here changes or
 * a rule is added, the guide must change with it, or how-to answers describe a
 * button that no longer exists (TEN-174).
 */
import fs from 'node:fs';
import path from 'node:path';
import { TABLE_RULE_CATALOG } from './table-presentation';

const REPO_ROOT = path.resolve(__dirname, '../..');
const SURFACE_FILE = 'app/assistant/v2/product_surfaces.py';

function surfaceSource(): string | null {
  const parent = path.dirname(REPO_ROOT);
  // tensr-web-prep pairs with tensr-api-prep, tensr-web-prep2 with tensr-api-prep2, so a
  // loop checkout is never compared with another loop's API branch.
  const paired = path.basename(REPO_ROOT).replace(/^tensr-web/, 'tensr-api');
  const candidates = [paired, 'tensr-api-prep2', 'tensr-api', 'tensr-api-prep'].map(name =>
    path.join(parent, name, SURFACE_FILE)
  );
  const found = candidates.find(file => fs.existsSync(file));
  return found ? fs.readFileSync(found, 'utf8') : null;
}

function quoted(source: string): Set<string> {
  return new Set([...source.matchAll(/"([^"\n]+)"/g)].map(match => match[1]!));
}

const editor = fs.readFileSync(
  path.join(REPO_ROOT, 'src/components/flow/report-editor.tsx'),
  'utf8'
);

const tablesTab = fs.readFileSync(
  path.join(REPO_ROOT, 'src/components/flow/survey-screens.tsx'),
  'utf8'
);

describe('product guide surfaces', () => {
  const source = surfaceSource();
  const maybe = source ? it : it.skip;

  maybe('lists every rule the Rules menu offers', () => {
    const labels = quoted(source!);
    const missing = TABLE_RULE_CATALOG.map(entry => entry.label).filter(
      label => !labels.has(label)
    );
    expect(missing).toEqual([]);
  });

  maybe('lists no rule the Rules menu does not offer', () => {
    const offered = new Set(TABLE_RULE_CATALOG.map(entry => entry.label));
    const block = /TABLE_RULES[^=]*=\s*\(([\s\S]*?)\n\)/.exec(source!)?.[1] ?? '';
    const listed = [...quoted(block)];
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter(label => !offered.has(label))).toEqual([]);
  });

  maybe.each(['Rename', 'Hide row', 'Move up', 'Move down', 'Merge into NET'])(
    'row menu label %s is rendered by the report editor',
    label => {
      expect(quoted(source!).has(label)).toBe(true);
      expect(editor).toContain(label);
    }
  );

  maybe.each(['+ Net', 'Add net', 'Top 2 box', 'Bottom 2 box', 'Mean'])(
    'table setup label %s is rendered on the Tables tab and quoted by the guide',
    label => {
      expect(quoted(source!).has(label)).toBe(true);
      expect(tablesTab).toContain(label);
    }
  );

  maybe.each([
    'Sort by this column, high to low',
    'Sort by this column, low to high',
    'Hide column',
    'Show hidden rows and columns',
    'Edit cells',
  ])('label %s is rendered by the report editor and quoted by the guide', label => {
    expect(quoted(source!).has(label)).toBe(true);
    expect(editor).toContain(label);
  });

  maybe.each(['R script', 'Python'])(
    'result script button %s is on the analysis card and quoted by the guide',
    label => {
      expect(quoted(source!).has(label)).toBe(true);
      const card = fs.readFileSync(
        path.join(REPO_ROOT, 'src/components/flow/analysis-result.tsx'),
        'utf8'
      );
      expect(card).toContain(label === 'Python' ? "'Python'" : "'R script'");
    }
  );
});
