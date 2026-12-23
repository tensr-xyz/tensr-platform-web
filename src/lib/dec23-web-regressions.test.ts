import ftBanner from '@/lib/__fixtures__/dec23/ft-banner-singapore-csuite.json';
import ftReopen from '@/lib/__fixtures__/dec23/ft-reopen.json';
import ftStandoutPending from '@/lib/__fixtures__/dec23/ft-standout-pending.json';
import coffeeCorrelation from '@/lib/__fixtures__/dec23/coffee-correlation-trust-sat.json';
import coffeeQuality from '@/lib/__fixtures__/dec23/coffee-quality-scan.json';
import coffeeMissing from '@/lib/__fixtures__/dec23/coffee-missing-data.json';
import { displayLead, displayTitle } from '@/lib/api-result-copy';
import { attachStoredRuns, normalizeStoredAnalysisRun } from '@/lib/analysis-runs';
import { restoredChatAnswer } from '@/lib/chat-session-turn';
import {
  clientDeckNeedsLiveResolve,
  resolvePendingClientDeckInResponse,
} from '@/lib/client-deck-job';
import { pendingAnalysisKind } from '@/components/flow/chat-output';
import { resultFootnote, resultViewFromToolResults } from '@/components/flow/result-tables';
import { AGENT_LOOP_RETRYING_MESSAGE, runAgentLoop } from '@/lib/run-agent-loop';
import { streamAgentLoop } from '@/lib/stream-agent-loop';
import { apiClient } from '@/lib/api-client';

jest.mock('@/lib/stream-agent-loop', () => ({
  streamAgentLoop: jest.fn(),
}));

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      clientDeckJob: jest.fn(),
    },
  },
}));

const stream = streamAgentLoop as jest.Mock;
const deckJob = apiClient.datasets.clientDeckJob as jest.Mock;

describe('23 Dec web regressions on recorded FT and Coffee results', () => {
  it('reopened FT chat shows the finding, and the audience base stays 216', () => {
    const run = normalizeStoredAnalysisRun(ftBanner);
    expect(run).not.toBeNull();
    const sessionCard = [
      {
        name: 'banner_table',
        procedure: 'banner_table',
        analysis_type: 'banner_table',
        run_id: run!.id,
        summary: { title: ftReopen.fallback_title, line: ftReopen.qa_reopen_line },
        result: { run_id: run!.id, summary: { line: ftReopen.fallback_line } },
      },
    ];
    const shown = restoredChatAnswer({
      user: 'What share of Singapore C-suite read the Financial Times?',
      answer: ftReopen.finding,
      tool_results: sessionCard,
    });
    expect(shown).toContain('Financial Times reaches');
    expect(shown).toContain('Singapore, C-suite');
    expect(shown).not.toContain('n = 1154');
    expect(shown).not.toBe(ftReopen.qa_reopen_line);

    const enriched = attachStoredRuns(sessionCard, [run!]);
    const lead = displayLead(shown, enriched as never);
    expect(lead).toContain('Financial Times reaches');
    expect(lead).not.toContain('n = 1154');
    const view = resultViewFromToolResults(enriched);
    const footnote = resultFootnote(view, '', 'Crosstab');
    expect(footnote).toContain('216');
    expect(footnote).not.toContain('1,154');
    expect(footnote).not.toContain('1154');
    expect(ftReopen.audience_n).toBe(216);
  });

  it('a reopened FT card keeps the finding when the session line is only the base', () => {
    const sessionCard = [
      {
        name: 'banner_table',
        procedure: 'banner_table',
        analysis_type: 'banner_table',
        summary: { title: ftReopen.fallback_title, line: ftReopen.qa_reopen_line },
        result: { summary: { line: ftReopen.fallback_line } },
      },
    ];
    const lead = displayLead(ftReopen.finding, sessionCard as never);
    expect(lead).toContain('Financial Times reaches');
    expect(lead).toContain('Singapore, C-suite');
    expect(lead).not.toContain('n = 1154');
    expect(lead).not.toBe(ftReopen.qa_reopen_line);
  });

  it('a Coffee quality scan card title is the scan, not the base line', () => {
    const results = [
      {
        procedure: coffeeQuality.procedure,
        summary: coffeeQuality.summary,
      },
    ];
    const title = displayTitle(results);
    const lead = displayLead('', results);
    expect(lead).toContain('questions flagged');
    expect(title).not.toBe('n = 800');
    expect(title).not.toContain('n = 800');
    expect(title.toLowerCase()).not.toContain('weighted by');
    // The base line is what the API lead builder emits when the procedure is missing.
    // The web card must not promote that stamped title over a scan finding.
    expect(coffeeQuality.blank_procedure_lead.title).toBe('n = 800');
  });

  it('a Coffee missing-data lead stays the finding the scan returned', () => {
    const results = [
      {
        procedure: coffeeMissing.procedure,
        summary: coffeeMissing.summary,
      },
    ];
    const lead = displayLead('', results);
    expect(lead).toContain('missing values');
    expect(lead).not.toMatch(/^n = 800/);
    expect(displayTitle(results)).not.toBe('n = 800');
  });

  it('a pending FT standout scan is a scan, and the deck poll does not say Building the deck', async () => {
    const results = ftStandoutPending as never;
    expect(pendingAnalysisKind(results)).toBe('standout');
    expect(clientDeckNeedsLiveResolve(results)).toBe(false);

    deckJob.mockRejectedValue(new Error('That job was not found.'));
    const progress: string[] = [];
    const resolved = await resolvePendingClientDeckInResponse(
      {
        status: 'ok',
        mode: 'agent',
        answer_markdown: 'Scanning 12 of 94 questions',
        tool_results: ftStandoutPending as never,
      },
      {
        datasetId: 'da66475f-a2c1-4fcf-b7c0-d517dc364c6b',
        onProgress: (_step, message) => progress.push(message),
      }
    );
    expect(progress.join('\n')).not.toContain('Building the deck');
    const kept = resolved.tool_results?.[0] as
      | { analysis_type?: string; procedure?: string }
      | undefined;
    expect(kept?.analysis_type).toBe('standout_stats');
    expect(deckJob).not.toHaveBeenCalled();
  });

  it('a Coffee correlation footer uses the pairwise base 500, not the file base 800', () => {
    const run = normalizeStoredAnalysisRun(coffeeCorrelation);
    expect(run).not.toBeNull();
    const streamed = [
      {
        name: 'correlation',
        procedure: 'correlation',
        analysis_type: 'correlation',
        run_id: run!.id,
        summary: {
          title: 'No real link between Brew & Co is a brand I trust',
          line: String(
            (coffeeCorrelation as { report?: { answer?: string } }).report?.answer || ''
          ),
        },
        result: { run_id: run!.id },
      },
    ];
    const enriched = attachStoredRuns(streamed, [run!]);
    const view = resultViewFromToolResults(enriched);
    const footnote = resultFootnote(view, displayLead('', enriched as never), 'Correlation');
    const tableN = view.tables
      .flatMap(table => table.rows)
      .map(row => String(row[row.length - 1] || ''))
      .find(cell => cell === '500');
    expect(tableN).toBe('500');
    expect(footnote).toContain('500');
    expect(footnote).not.toContain('base = 800');
    expect(footnote).not.toContain('of 800');
  });

  it('a finished chat stream does not show the restarting line before the answer', async () => {
    stream.mockReset();
    stream.mockResolvedValue({
      status: 'ok',
      mode: 'agent',
      answer_markdown: ftReopen.finding,
    });
    const progress: string[] = [];
    const result = await runAgentLoop({
      message: 'What share of Singapore C-suite read the Financial Times?',
      mode: 'agent',
      onProgress: event => {
        if (event.message) progress.push(event.message);
      },
    });
    expect(result.answer_markdown).toContain('Financial Times reaches');
    expect(progress).not.toContain(AGENT_LOOP_RETRYING_MESSAGE);
    expect(stream).toHaveBeenCalledTimes(1);
  });
});
