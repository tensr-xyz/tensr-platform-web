import { render, screen, waitFor } from '@testing-library/react';
import { ChatTurnExtras, SharedChatEvidence } from './chat-turn-extras';
import { loadSharedChatEvidence, shareChatEvidence } from '@/lib/chat-evidence-api';

jest.mock('@/lib/chat-evidence-api', () => ({
  shareChatEvidence: jest.fn(),
  loadSharedChatEvidence: jest.fn(),
  chatEvidenceShareHref: (projectId: string, shareId: string) =>
    `/flow/p/${projectId}/chat?evidence=${shareId}`,
}));

describe('ChatTurnExtras', () => {
  it('shows the share button when a project can save evidence', () => {
    render(
      <ChatTurnExtras
        projectId="proj-1"
        results={[
          {
            evidence: {
              title: 'Why each person was picked',
              people: [{ person_label: 'P01', why: 'Price' }],
            },
            against_the_deck: { title: 'Against the deck', body: 'Deck claim' },
          },
        ]}
      />
    );
    expect(screen.getByText('Share evidence link')).toBeTruthy();
    expect(screen.getByText('Against the deck')).toBeTruthy();
  });
});

describe('SharedChatEvidence', () => {
  it('reads ?evidence= and shows the shared panel', async () => {
    window.history.replaceState({}, '', '/flow/p/proj-1/chat?evidence=share-9');
    (loadSharedChatEvidence as jest.Mock).mockResolvedValue({
      panel: {
        title: 'Why each person was picked',
        people: [{ person_label: 'P01', why: 'Price' }],
      },
      markdown: 'Lead',
    });
    render(<SharedChatEvidence projectId="proj-1" />);
    await waitFor(() => {
      expect(screen.getByText('Why each person was picked')).toBeTruthy();
    });
    expect(loadSharedChatEvidence).toHaveBeenCalledWith('proj-1', 'share-9');
    expect(shareChatEvidence).not.toHaveBeenCalled();
  });
});
