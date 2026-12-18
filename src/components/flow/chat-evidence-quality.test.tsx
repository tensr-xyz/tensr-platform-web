import { render, screen, waitFor } from '@testing-library/react';
import { ChatEvidenceQuality } from './chat-evidence-quality';
import { ChatScopePicker } from './chat-scope-picker';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mocked = flowJson as jest.MockedFunction<typeof flowJson>;

describe('ChatEvidenceQuality', () => {
  it('shows quantifier match and spread labels', () => {
    render(
      <ChatEvidenceQuality
        projectId="proj-1"
        quality={{
          title: 'Chat scope and evidence checks',
          ok: true,
          quantifiers: [
            {
              word: 'most',
              ok: true,
              cited: 7,
              answered: 12,
              label: '✓ “most” matches 7 of 12',
            },
          ],
          spread: { ok: true, label: '✓ citations spread across 7 people' },
          scope: { segments: ['18-34'], concepts: ['pricing'] },
        }}
        quoteIds={['q1']}
        transcriptId="iv1"
      />
    );
    expect(screen.getByTestId('chat-evidence-quality')).toBeTruthy();
    expect(screen.getByText(/most.*matches 7 of 12/i)).toBeTruthy();
    expect(screen.getByText(/citations spread/i)).toBeTruthy();
    expect(screen.getByTestId('chat-evidence-scope').textContent).toMatch(/@18-34/);
    expect(screen.getByTestId('evidence-thumbs-answer')).toBeTruthy();
    expect(screen.getByTestId('evidence-thumbs-quote')).toBeTruthy();
    expect(screen.getByTestId('evidence-thumbs-transcript')).toBeTruthy();
  });

  it('sends answer feedback through the API client', async () => {
    mocked.mockResolvedValue({ ok: true });
    render(
      <ChatEvidenceQuality
        projectId="proj-1"
        quality={{
          title: 'Chat scope and evidence checks',
          ok: true,
          quantifiers: [],
          spread: { ok: true, label: '✓ citations spread' },
        }}
      />
    );
    screen.getByTestId('evidence-thumbs-answer').querySelector('button')?.click();
    await waitFor(() =>
      expect(mocked).toHaveBeenCalledWith(
        '/api/projects/proj-1/interviews/evidence-feedback',
        expect.objectContaining({ method: 'POST' })
      )
    );
  });
});

describe('ChatScopePicker', () => {
  it('opens + Filters and lists concepts', () => {
    render(
      <ChatScopePicker
        projectId="proj-1"
        segments={['18-34', '35+']}
        concepts={['pricing', 'atmosphere']}
        value={{ segments: ['18-34'], concepts: ['pricing'] }}
      />
    );
    expect(screen.getByTestId('chat-scope-filters').textContent).toMatch(/\+ Filters/);
    expect(screen.getByTestId('chat-scope-chip').textContent).toMatch(/@18-34/);
  });
});
