/**
 * Ratchet: panel/page loading states use molecules/loading Loader (or atoms/spinner
 * for inline buttons). Bare "Loading…" text and direct lucide Loader2/LoaderCircle
 * imports outside the two standard components fail this test.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '../../..');
const ALLOWED = new Set([
  'components/molecules/loading/index.tsx',
  'components/atoms/spinner/index.tsx',
]);

const BARE_LOADING = /(?:>|['"`])\s*Loading(?: |\u2026|\.\.\.)/;
const MESSAGE_PROP = /message=/;
const LUCIDE_LOADER =
  /import\s*\{[^}]*\b(?:Loader2|LoaderCircle|Loader2Icon)\b[^}]*\}\s*from\s*['"]lucide-react['"]/;
const TEST_FILE = /\.(?:test|spec)\.[jt]sx?$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (/\.[jt]sx?$/.test(name)) out.push(path);
  }
  return out;
}

describe('loading standard', () => {
  const files = walk(SRC).filter(path => {
    const rel = relative(SRC, path).replace(/\\/g, '/');
    if (TEST_FILE.test(rel)) return false;
    if (ALLOWED.has(rel)) return false;
    return rel.endsWith('.tsx') || rel.endsWith('.ts');
  });

  it('has no bare JSX Loading text outside a Loader message prop', () => {
    const hits: string[] = [];
    for (const path of files) {
      if (!path.endsWith('.tsx')) continue;
      const rel = relative(SRC, path).replace(/\\/g, '/');
      const lines = readFileSync(path, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!BARE_LOADING.test(line)) return;
        if (MESSAGE_PROP.test(line)) return;
        // Comments / docs about the old copy are fine.
        if (/^\s*\/\//.test(line) || /^\s*\*/.test(line)) return;
        hits.push(`${rel}:${i + 1}:${line.trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it('does not import lucide Loader2 / LoaderCircle outside the standard components', () => {
    const hits: string[] = [];
    for (const path of files) {
      const rel = relative(SRC, path).replace(/\\/g, '/');
      const text = readFileSync(path, 'utf8');
      if (LUCIDE_LOADER.test(text)) hits.push(rel);
    }
    expect(hits).toEqual([]);
  });
});
