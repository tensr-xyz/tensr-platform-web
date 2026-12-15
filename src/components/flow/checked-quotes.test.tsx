import { render, screen } from '@testing-library/react';

import { CheckedQuotes } from './checked-quotes';

describe('CheckedQuotes', () => {
  it('renders a verbatim quote with a transcript link', () => {
    render(
      <CheckedQuotes
        projectId="proj-1"
        quotes={[
          {
            text: 'I leave when the queue gets long.',
            person_label: 'P01',
            segment: '18-34',
            timestamp: '00:01:10',
            passage_id: 'p1',
            interview_id: 'iv-1',
            checked: true,
            provenance: {
              pseudonym: 'P01',
              segment: '18-34',
              locator: '00:01:10',
              open_target: {
                href: '/flow/p/proj-1/interviews?interview=iv-1&passage=p1',
              },
            },
          },
        ]}
      />
    );
    expect(screen.getByTestId('checked-quote')).toHaveTextContent(
      'I leave when the queue gets long.'
    );
    const link = screen.getByTestId('checked-quote-open');
    expect(link).toHaveAttribute(
      'href',
      '/flow/p/proj-1/interviews?interview=iv-1&passage=p1'
    );
    expect(link).toHaveTextContent('P01 · 18-34 · 00:01:10');
  });

  it('shows paraphrases as held back summaries, never as quoted text', () => {
    render(
      <CheckedQuotes
        quotes={[
          {
            text: 'Waiting is the friction.',
            summary: 'Waiting is the friction.',
            held_back: true,
            kind: 'held_back',
            marker: 'held back',
            person_label: 'P02',
          },
        ]}
      />
    );
    const held = screen.getByTestId('checked-quote-held-back');
    expect(held).toHaveTextContent('held back');
    expect(held).toHaveTextContent('Waiting is the friction.');
    expect(held.textContent || '').not.toMatch(/^“/);
    expect(screen.queryByTestId('checked-quote-open')).not.toBeInTheDocument();
  });
});
