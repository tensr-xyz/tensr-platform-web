import { render, screen } from '@testing-library/react';
import { ThreadResult } from './use-enriched-results';

jest.mock('@/lib/analysis-runs', () => ({
  attachStoredRuns: (results: unknown) => results,
  fetchAnalysisRun: jest.fn(),
  storedRunIsPending: () => false,
  waitForAnalysisRun: jest.fn(),
}));

describe('ThreadResult TEN-305 cards', () => {
  it('mounts QualMixedAnswer on an earlier turn', () => {
    render(
      <ThreadResult
        answer="2 of 3 interviews raised Switching."
        projectId="proj-1"
        results={[
          {
            procedure: 'qual_mixed_answer',
            result: {
              kind: 'qual_mixed',
              tag: 'Interviews + survey',
              lead: '2 of 3 interviews raised Switching.',
              themes: [{ label: 'Switching', interviews: '2 of 3' }],
              quotes: [],
              evidence_quality: {
                kind: 'chat_evidence_quality',
                title: 'Chat scope and evidence checks',
                scope: { segments: ['35+'], concepts: ['pricing'] },
              },
              segment_scope: ['35+'],
              concept_scope: ['pricing'],
            },
            evidence: {
              title: 'Why each person was picked',
              people: [{ person_label: 'P-iv2', why: 'Switching · 35+' }],
            },
          },
        ]}
      />
    );
    expect(screen.getByTestId('qual-mixed-answer')).toBeTruthy();
    expect(screen.getByTestId('chat-evidence-scope').textContent).toMatch(/@35\+/);
    expect(screen.getByText('Why each person was picked')).toBeTruthy();
    expect(screen.getByText('Share evidence link')).toBeTruthy();
  });
});
