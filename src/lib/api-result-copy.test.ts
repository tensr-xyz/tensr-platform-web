import {
  displayFooter,
  displayLead,
  displayStampedFooter,
  displayTitle,
} from '@/lib/api-result-copy';

describe('API lead, title, and footer display', () => {
  const results = [
    {
      summary: {
        lead: 'Heard is 40%.',
        title: 'Awareness',
        base_footer: 'Weighted base 312.',
      },
    },
  ];

  it('shows the API lead, title, and footer unchanged', () => {
    expect(displayLead('model prose the card must not rewrite', results)).toBe('Heard is 40%.');
    expect(displayTitle(results)).toBe('Awareness');
    expect(displayFooter(results)).toBe('Weighted base 312.');
  });

  it('skips the first try error once a later result has a lead', () => {
    expect(
      displayLead('Reach is 40%.', [
        { ok: false, error: 'The first try failed.', lead: 'The first try failed.' },
        { ok: true, lead: 'Reach is 40%.' },
      ])
    ).toBe('Reach is 40%.');
  });

  it('shows the API answer when the result has no lead field', () => {
    expect(displayLead('The API answer.', [{ summary: { title: 'Awareness' } }])).toBe(
      'The API answer.'
    );
  });

  it('does not build a title or footer from the answer text', () => {
    expect(displayTitle([])).toBe('');
    expect(displayFooter([])).toBe('');
  });

  it('shows a stamped table footer and does not invent one from book fields', () => {
    expect(displayStampedFooter({ base_footer: 'Weighted base 312.' })).toBe('Weighted base 312.');
    expect(
      displayStampedFooter({
        answered_n: 312,
        weight: { weight_aware: true, label: 'Design weight' },
      })
    ).toBe('');
  });
});
