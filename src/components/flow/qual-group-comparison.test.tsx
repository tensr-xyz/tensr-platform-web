import { render, screen } from '@testing-library/react';
import { QualGroupComparison } from './qual-group-comparison';
import { QualSuggestedPrompts } from './qual-suggested-prompts';

describe('TEN-305 C46 QualGroupComparison', () => {
  it('renders used line, strength rows, and charts', () => {
    render(
      <QualGroupComparison
        payload={{
          tag: 'Group comparison',
          lead: '18-34 and 35+ on “Switching”: 1 of 2 vs 1 of 1 (similar difference).',
          used: ['interviews'],
          left_group: '18-34',
          right_group: '35+',
          rows: [
            {
              type: 'Similar',
              finding: 'Similar',
              theme: 'Switching',
              left_of: '1 of 2',
              right_of: '1 of 1',
              strength: 'similar',
              evidence: '18-34 1/2; 35+ 1/1',
            },
          ],
          charts: {
            pie: [{ label: 'Switching', value: 1, share: 1 }],
            bar: [{ label: 'Switching', left: 1, right: 1 }],
          },
        }}
      />
    );
    expect(screen.getByTestId('qual-group-used')).toHaveTextContent('Used: interviews');
    expect(screen.getByTestId('qual-group-rows')).toHaveTextContent('Switching');
    expect(screen.getByTestId('qual-group-charts')).toBeInTheDocument();
  });

  it('mounts chat evidence quality when the payload has checks', () => {
    render(
      <QualGroupComparison
        projectId="proj-1"
        payload={{
          tag: 'Group comparison',
          lead: '18-34 and 35+ on “Switching”.',
          evidence_quality: {
            kind: 'chat_evidence_quality',
            ok: true,
            title: 'Chat scope and evidence checks',
            cited: 2,
            answered: 3,
            quantifiers: [],
            spread: { ok: true, label: 'Citations spread across participants' },
          },
        }}
      />
    );
    expect(screen.getByTestId('chat-evidence-quality')).toBeInTheDocument();
  });
});

describe('TEN-305 C46 QualSuggestedPrompts', () => {
  it('shows Explore through Verify tabs', () => {
    render(
      <QualSuggestedPrompts
        payload={{
          groups: [
            { name: 'Explore', prompts: ['What themes come up in these interviews?'] },
            { name: 'Analyze', prompts: ['How do the groups differ?'] },
            { name: 'Suggest', prompts: ['What follow-up would deepen this?'] },
            { name: 'Test', prompts: ['Which themes look like outliers?'] },
            { name: 'Write', prompts: ['Draft a finding with counts.'] },
            { name: 'Verify', prompts: ['Check this claim against the interviews.'] },
          ],
        }}
      />
    );
    expect(screen.getByTestId('qual-suggested-prompts')).toBeInTheDocument();
    for (const name of ['Explore', 'Analyze', 'Suggest', 'Test', 'Write', 'Verify']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
  });
});
