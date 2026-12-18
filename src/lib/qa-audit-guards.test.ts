/**
 * QA audit guards: counts must not rise vs origin/development. No baseline file.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '../..');
const SRC = join(ROOT, 'src');
const BASE_REF = 'origin/development';
const TEST_FILE = /\.(?:test|spec)\.[jt]sx?$/;

const TEXT_TEST = /\.test\((?:message|text|msg|trimmed|userMessage|lower)\b/;
const FIXTURE_WORDS =
  /Brew & Co|brewco|Financial Times|C-suite|liquid assets|coffee qa|igi demo|eat well|Singapore|Hong Kong/gi;

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

function ensureBase(): void {
  const verify = () => git(['rev-parse', '--verify', BASE_REF]);
  try {
    verify();
    return;
  } catch {
    // Shallow CI checkouts only have the PR commit.
  }
  try {
    git(['fetch', '--no-tags', 'origin', 'development:refs/remotes/origin/development']);
    verify();
  } catch {
    throw new Error(
      `${BASE_REF} is missing. Fetch it so the guard can compare counts. Do not add a baseline file.`
    );
  }
}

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

function worktreeFiles(): string[] {
  return walk(SRC)
    .map(path => relative(ROOT, path).replace(/\\/g, '/'))
    .filter(rel => !TEST_FILE.test(rel));
}

function baseFiles(): string[] {
  return git(['ls-tree', '-r', '--name-only', BASE_REF, 'src'])
    .split('\n')
    .map(line => line.trim())
    .filter(rel => rel && /\.[jt]sx?$/.test(rel) && !TEST_FILE.test(rel));
}

function readWorktree(rel: string): string {
  try {
    return readFileSync(join(ROOT, rel), 'utf8');
  } catch {
    return '';
  }
}

function readBase(rel: string): string {
  try {
    return git(['show', `${BASE_REF}:${rel}`]);
  } catch {
    return '';
  }
}

function count(files: string[], pattern: RegExp, base: boolean): number {
  let total = 0;
  for (const rel of files) {
    const text = base ? readBase(rel) : readWorktree(rel);
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    const copy = new RegExp(pattern.source, flags);
    total += text.match(copy)?.length ?? 0;
  }
  return total;
}

function failIfUp(name: string, now: number, before: number, instead: string): void {
  if (now > before) {
    throw new Error(`${name}: count rose from ${before} on ${BASE_REF} to ${now}. ${instead}`);
  }
}

describe('QA audit guards vs origin/development', () => {
  beforeAll(() => {
    ensureBase();
  });

  it('no-text-surgery: .test(message|text|…) count does not rise', () => {
    const now = count(worktreeFiles(), TEXT_TEST, false);
    const before = count(baseFiles(), TEXT_TEST, true);
    failIfUp(
      'no-text-surgery',
      now,
      before,
      'Send typed fields. Do not regex-filter the typed chat text.'
    );
  });

  it('no-fixture-words count does not rise', () => {
    const now = count(worktreeFiles(), FIXTURE_WORDS, false);
    const before = count(baseFiles(), FIXTURE_WORDS, true);
    failIfUp(
      'no-fixture-words',
      now,
      before,
      'Keep test-file names and demo brands out of product code.'
    );
  });
});
