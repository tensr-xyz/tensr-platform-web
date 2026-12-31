import { displayFooter, displayLead, displayTitle } from '@/lib/api-result-copy';
import {
  analysisFailureMessage,
  guardUserText,
  outputChecks,
  outputTakeaway,
  outputTitle,
  resultLead,
} from '@/components/flow/chat-output';

describe('chat output displays the API fields', () => {
  const results = [
    {
      procedure: 'banner_table',
      summary: {
        lead: 'Heard is 40%.',
        title: 'Awareness',
        base_footer: 'Weighted base 312.',
      },
    },
  ];

  it('shows the API lead, title, and footer unchanged', () => {
    expect(resultLead('model prose', results)).toBe('Heard is 40%.');
    expect(outputTitle(results, 'model prose')).toBe('Awareness');
    expect(displayLead('model prose', results)).toBe('Heard is 40%.');
    expect(displayTitle(results)).toBe('Awareness');
    expect(displayFooter(results)).toBe('Weighted base 312.');
  });

  it('hides an earlier analysis miss once a later table succeeds', () => {
    expect(
      analysisFailureMessage([
        {
          procedure: 'banner_table',
          ok: false,
          error: 'I could not build that audience from the questions in this file.',
        },
        {
          procedure: 'banner_table',
          ok: true,
          result: { ok: true, rows: [{ label: 'Financial Times' }] },
        },
      ])
    ).toBe('');
  });

  it('does not rewrite the answer text', () => {
    const answer = 'Heard is 40%.\n\nweighted by proj_weight';
    expect(guardUserText(answer)).toBe(answer);
    expect(outputTakeaway(answer)).toBe(answer);
    expect(resultLead(answer, [])).toBe(answer);
  });

  it('does not call routed blanks missing on the output checks', () => {
    const checks = outputChecks([
      {
        procedure: 'chi_square',
        result: {
          report: {
            exclusion_summary: {
              rows_total: 640,
              rows_used: 410,
              rows_excluded: 230,
              missing_selected: 230,
              not_asked_selected: 230,
              not_asked_sentence:
                "410 of 640 were asked (230 weren't asked because they were routed past it).",
            },
          },
        },
      },
    ]);
    const labels = checks.map(check => check.label).join('\n');
    expect(labels).toContain(
      "410 of 640 were asked (230 weren't asked because they were routed past it)."
    );
    expect(labels).not.toMatch(/missing/i);
  });
});
