import { render, screen } from '@testing-library/react';
import { ChatRowLabel } from '@/components/flow/chat-check-note';

describe('chat list row', () => {
  it.each([
    ['Reach by title', 'Priya Shah', 'Priya S. asked you to check'],
    ['Profile of readers', 'Tom Reid', 'Tom R. asked you to check'],
    [
      'A question with a rather long name that will not fit the narrow rail',
      '',
      'Asked you to check',
    ],
  ])('marks a flagged chat "%s" and says who asked', (title, by, note) => {
    const { container } = render(
      <ChatRowLabel title={title} session={{ check_requested: true, check_requested_by: by }} />
    );
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();
    expect(container.querySelector('.chat-check-dot')).not.toBeNull();
  });

  it.each([[{}], [{ check_requested: false }], [{ check_requested_by: 'Priya Shah' }]])(
    'leaves an unflagged chat as its plain title (%#)',
    session => {
      const { container } = render(<ChatRowLabel title="Plain chat" session={session} />);
      expect(container.textContent).toBe('Plain chat');
      expect(container.querySelector('.chat-check-dot')).toBeNull();
    }
  );

  it('shows no marker when the viewer is not the owner', () => {
    const { container } = render(
      <ChatRowLabel
        title="Mine"
        session={{ check_requested: true, check_requested_by: 'Priya Shah' }}
        showCheck={false}
      />
    );
    expect(container.textContent).toBe('Mine');
  });
});
