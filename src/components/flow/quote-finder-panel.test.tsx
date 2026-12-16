import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { QuoteFinderPanel } from './quote-finder-panel';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({
    count: 1,
    ask_prompt: 'pricing',
    groups: [
      {
        theme: 'Price',
        count: 1,
        quotes: [
          {
            text: 'The fixed price keeps me coming back.',
            person_label: 'P01',
            checked: true,
            kind: 'quote',
            provenance: {
              pseudonym: 'P01',
              open_target: { href: '/flow/p/proj/interviews?interview=iv1&passage=p1' },
            },
          },
        ],
      },
    ],
  })),
}));

describe('QuoteFinderPanel', () => {
  it('searches and shows checked quote groups', async () => {
    render(<QuoteFinderPanel projectId="proj" />);
    fireEvent.change(screen.getByTestId('quote-finder-input'), {
      target: { value: 'pricing' },
    });
    fireEvent.click(screen.getByTestId('quote-finder-search'));
    await waitFor(() => expect(screen.getByTestId('quote-finder-results')).toBeInTheDocument());
    expect(screen.getByText(/Price · 1/)).toBeInTheDocument();
    expect(screen.getByText(/fixed price keeps me coming back/i)).toBeInTheDocument();
  });

  it('offers Ask this in Analyse when chat is available', async () => {
    const onAsk = jest.fn();
    render(<QuoteFinderPanel projectId="proj" onAskInChat={onAsk} />);
    fireEvent.change(screen.getByTestId('quote-finder-input'), {
      target: { value: 'pricing' },
    });
    fireEvent.click(screen.getByTestId('quote-finder-search'));
    await waitFor(() => expect(screen.getByTestId('quote-finder-ask-chat')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('quote-finder-ask-chat'));
    expect(onAsk).toHaveBeenCalledWith('pricing');
  });
});
