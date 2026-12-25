import { render, screen } from '@testing-library/react';

import { QualMixedAnswer } from './qual-mixed-answer';

describe('QualMixedAnswer', () => {
  it('renders the Q4 tag, lead, theme table and checked quotes', () => {
    render(
      <QualMixedAnswer
        projectId="proj-1"
        payload={{
          ok: true,
          tag: 'Interviews + survey',
          lead: '2 of 3 interviews raised “Switching”, survey 33.3%.',
          themes: [
            {
              label: 'Switching',
              interviews: '2 of 3',
              survey_percent: 33.3,
              sig_letter: 'a',
              based_on: ['Why did you switch?'],
            },
          ],
          quotes: [
            {
              text: 'I want to switch for the price.',
              person_label: 'P01',
              checked: true,
              provenance: {
                pseudonym: 'P01',
                locator: '00:01',
                open_target: {
                  href: '/flow/p/proj-1/interviews?interview=iv-1&passage=p1',
                },
              },
            },
          ],
        }}
      />
    );
    expect(screen.getByTestId('qual-mixed-tag')).toHaveTextContent('Interviews + survey');
    expect(screen.getByTestId('qual-mixed-lead')).toHaveTextContent('2 of 3');
    expect(screen.getByTestId('qual-mixed-themes')).toHaveTextContent('Switching');
    expect(screen.getByTestId('qual-mixed-themes')).toHaveTextContent('33.3%');
    expect(screen.getByTestId('qual-mixed-quotes')).toHaveTextContent(
      'I want to switch for the price.'
    );
    expect(screen.getByTestId('qual-mixed-based')).toHaveTextContent(
      'Based on Why did you switch?'
    );
  });
});
