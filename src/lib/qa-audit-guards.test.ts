/**
 * TEN-308 C2: web message re-readers and chat/lead text surgery must read 0,
 * and the guard fails on anything above 0.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '../..');
const SRC = join(ROOT, 'src');
const TEST_FILE = '.test.';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

function productFiles(): string[] {
  return walk(SRC)
    .map(path => relative(ROOT, path).replace(/\\/g, '/'))
    .filter(rel => !rel.includes(TEST_FILE) && !rel.includes('.spec.'));
}

/** Chat files that used to re-read the user's ask. */
const CHAT_READER_FILES = [
  'src/lib/run-agent-data-action.ts',
  'src/lib/chat-actions.ts',
  'src/lib/chart-intent.ts',
  'src/lib/agent-exploratory-intent.ts',
  'src/lib/survey-pass.ts',
  'src/lib/output-styles.ts',
  'src/lib/prep-playbook.ts',
  'src/lib/report-document.ts',
  'src/lib/agent-chart-from-dataset.ts',
  'src/lib/agent-conversation-history.ts',
  'src/lib/run-agent-analysis-plan.ts',
  'src/components/flow/agent-thread.tsx',
  'src/components/flow/flow-app.tsx',
  'src/components/organisms/agent-panel/index.tsx',
];

const DELETED_READERS = [
  'shouldRouteMessageToDataIntent',
  'resolveChatAction',
  'isChartIntent',
  'shouldRouteToInlineChart',
  'asksOverallSurveyRead',
  'surveyPassAskFromChat',
  'parseOutputStyleRequest',
  'parseOutputStyleQualifier',
  'isPrepPlaybookTrigger',
  'asksPowerpointUpdateInPlace',
  'asksNewClientDeckBuild',
  'parseReportReshapeRequest',
  'isAnalysisFollowUpQuestion',
  'shouldSuggestExploratoryAnalyses',
];

/** A function that takes the chat message and inspects that text. */
function messageReaders(text: string): number {
  let count = 0;
  let from = 0;
  while (from < text.length) {
    const fn = text.indexOf('function ', from);
    if (fn < 0) break;
    const open = text.indexOf('(', fn);
    const close = text.indexOf(')', open);
    if (open < 0 || close < 0) break;
    const params = text.slice(open, close + 1);
    const takesMessage = params.includes('userMessage') || params.includes('rawText');
    const bodyStart = text.indexOf('{', close);
    if (takesMessage && bodyStart > 0) {
      const body = text.slice(bodyStart, Math.min(text.length, bodyStart + 1200));
      const inspects =
        body.includes('.test(') ||
        body.includes('.includes(') ||
        body.includes('.match(') ||
        body.includes('.startsWith(') ||
        body.includes('toLowerCase');
      if (inspects) count += 1;
    }
    from = fn + 9;
  }
  for (const name of DELETED_READERS) {
    if (text.includes(`function ${name}`) || text.includes(`export function ${name}`)) count += 1;
  }
  return count;
}

function textSurgery(text: string): number {
  let count = 0;
  for (const token of ['.replace(', '.replaceAll(', '.test(']) {
    let from = 0;
    while (from < text.length) {
      const hit = text.indexOf(token, from);
      if (hit < 0) break;
      count += 1;
      from = hit + token.length;
    }
  }
  return count;
}

const CHAT_FILES = [
  'src/components/flow/chat-output.ts',
  'src/lib/stream-agent-loop.ts',
  'src/lib/chat-session-turn.ts',
  'src/lib/api-result-copy.ts',
];

describe('TEN-308 web guards', () => {
  it('no-message-rereads reads 0', () => {
    let total = 0;
    const hits: string[] = [];
    for (const rel of productFiles()) {
      const text = readFileSync(join(ROOT, rel), 'utf8');
      let n = 0;
      if (CHAT_READER_FILES.includes(rel)) n += messageReaders(text);
      else {
        for (const name of DELETED_READERS) {
          if (text.includes(`function ${name}`) || text.includes(`export function ${name}`)) n += 1;
        }
        if (text.includes('rawText') && (text.includes('.test(') || text.includes('.includes('))) {
          // rawText is the chat send path. Count a remaining inspector.
          if (rel.includes('agent-thread') || rel.includes('flow-app')) n += 1;
        }
      }
      if (n) {
        total += n;
        hits.push(`${rel}:${n}`);
      }
    }
    if (total > 0) {
      throw new Error(`no-message-rereads: ${total}. ${hits.join(', ')}`);
    }
    expect(total).toBe(0);
  });

  it('no-text-surgery reads 0 on chat and lead text', () => {
    let total = 0;
    const hits: string[] = [];
    for (const rel of CHAT_FILES) {
      const n = textSurgery(readFileSync(join(ROOT, rel), 'utf8'));
      if (n) {
        total += n;
        hits.push(`${rel}:${n}`);
      }
    }
    if (total > 0) {
      throw new Error(`no-text-surgery: ${total}. ${hits.join(', ')}`);
    }
    expect(total).toBe(0);
  });
});
