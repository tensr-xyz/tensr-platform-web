import { render, screen, waitFor } from '@testing-library/react';

import { ChatScopePicker } from './chat-scope-picker';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mocked = flowJson as jest.MockedFunction<typeof flowJson>;

describe('ChatScopePicker', () => {
  beforeEach(() => {
    mocked.mockReset();
  });

  it('loads the saved scope on mount so a refresh keeps the chip', async () => {
    const onChange = jest.fn();
    mocked.mockResolvedValue({
      scope: { segments: ['18-34'], concepts: ['pricing'] },
    });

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
    expect(mocked).toHaveBeenCalledWith('/api/projects/proj-1/interviews/chat-scope');
  });

  it('shows the chip from the loaded value', () => {
    render(
      <ChatScopePicker projectId="proj-1" value={{ segments: ['18-34'], concepts: ['pricing'] }} />
    );
    expect(screen.getByTestId('chat-scope-chip')).toHaveTextContent('@18-34 · #pricing');
  });
});
