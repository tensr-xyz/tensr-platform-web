import { fireEvent, render, screen } from '@testing-library/react';
import { AskerRail } from '@/components/flow/asker-rail';

const noop = () => undefined;

describe('Can ask rail (Paper 7a)', () => {
  it.each([
    [[{ label: 'Senior decision makers', description: 'C-suite or Board' }], 1],
    [[{ label: 'A' }, { label: 'B', description: 'two' }, { label: 'C' }], 3],
    [[], 0],
  ])('lists the audiences it can ask about (%#)', (audiences, count) => {
    const { container } = render(
      <AskerRail audiences={audiences} chats={[]} openSessionId={null} onOpen={noop} onNew={noop} />
    );
    expect(container.querySelectorAll('.asker-audience-card')).toHaveLength(count);
    if (!count) expect(screen.getByText(/audiences shared with this project/)).toBeTruthy();
  });

  it('lists chats by their first question and opens the one clicked', () => {
    const onOpen = jest.fn();
    render(
      <AskerRail
        audiences={[]}
        chats={[
          { session_id: 's1', title: 'Reach by title' },
          { session_id: 's2', title: '' },
        ]}
        openSessionId="s1"
        onOpen={onOpen}
        onNew={noop}
      />
    );
    const open = screen.getByRole('button', { name: 'Reach by title' });
    expect(open.getAttribute('data-active')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Untitled chat' }));
    expect(onOpen).toHaveBeenCalledWith('s2');
  });

  it('starts a new chat, and offers nothing that changes the project', () => {
    const onNew = jest.fn();
    render(
      <AskerRail audiences={[]} chats={null} openSessionId={null} onOpen={noop} onNew={onNew} />
    );
    expect(screen.getByText(/Loading your questions/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(onNew).toHaveBeenCalled();
    for (const forbidden of [/recipe/i, /save/i, /weight/i, /report/i, /export/i]) {
      expect(screen.queryByRole('button', { name: forbidden })).toBeNull();
    }
    expect(screen.getByText(/can't change data, weights, audiences or the report/)).toBeTruthy();
  });
});
