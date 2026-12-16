import { render, screen, waitFor } from '@testing-library/react';

import { ChatScopePicker } from './chat-scope-picker';

describe('ChatScopePicker', () => {
  it('loads the saved scope on mount so a refresh keeps the chip', async () => {
    const onChange = jest.fn();
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        scope: { segments: ['18-34'], concepts: ['pricing'] },
      }),
    })) as unknown as typeof fetch;

    render(
      <ChatScopePicker
        projectId="proj-1"
        value={{ segments: [], concepts: [] }}
        onChange={onChange}
      />
    );

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        segments: ['18-34'],
        concepts: ['pricing'],
      })
    );
    expect(global.fetch).toHaveBeenCalledWith('/api/projects/proj-1/interviews/chat-scope');
  });

  it('shows the chip from the loaded value', () => {
    render(
      <ChatScopePicker projectId="proj-1" value={{ segments: ['18-34'], concepts: ['pricing'] }} />
    );
    expect(screen.getByTestId('chat-scope-chip')).toHaveTextContent('@18-34 · #pricing');
  });
});
