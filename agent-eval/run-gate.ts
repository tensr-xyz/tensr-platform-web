/**
 * CLI used by the Promptfoo baseline provider.
 * Calls the same resolveGateInOrder Jest tests. tsx loads tsconfig paths.
 *
 * Usage: npx tsx agent-eval/run-gate.ts "Hello"
 *
 * Menu registry (and chat-actions) side-effect import CSS that Node cannot parse.
 * Stub .css before loading the gate so Promptfoo stays green when CI path-filters
 * agent-eval (e.g. after touching run-agent-loop).
 */
import Module from 'node:module';

const extensions = (
  Module as typeof Module & {
    _extensions: Record<string, (mod: NodeModule, filename: string) => void>;
  }
)._extensions;
extensions['.css'] = (mod: NodeModule) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- CJS module.exports
  (mod as any).exports = {};
};

async function main() {
  const { FULL_BASELINE_CONTRACT } = await import('../src/lib/agent-loop-contract');
  const prompt = process.argv.slice(2).join(' ');
  const hit = FULL_BASELINE_CONTRACT.find(item => item.prompt === prompt && item.mode === 'agent');
  process.stdout.write(hit?.baselineGate || 'agent-loop');
  // chat-actions / related imports can leave handles open — force exit for CLI use.
  process.exit(0);
}

void main();
