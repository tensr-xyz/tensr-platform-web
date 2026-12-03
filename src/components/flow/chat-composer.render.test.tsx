import { fireEvent, render, screen } from '@testing-library/react';
import { FlowComposer } from './chat-composer';

function setup(
  layout: 'hero' | 'thread',
  sentWith: string[],
  attachments: { filename: string; content_base64: string }[] = []
) {
  const onChange = jest.fn();
  const view = render(
    <FlowComposer
      value=""
      onChange={onChange}
      onSend={jest.fn()}
      placeholder="Ask about your data"
      mode="agent"
      onMode={jest.fn()}
      columns={[]}
      attachments={attachments}
      onAttach={jest.fn()}
      onRemoveAttachment={jest.fn()}
      layout={layout}
      sentWith={sentWith}
      recipePicker={{
        recipes: [{ id: 'a', name: 'Net Promoter Score', hint: '' }],
        selectedId: 'a',
        onChange: jest.fn(),
      }}
    />
  );
  return { onChange, container: view.container };
}

describe('composer with things sent along', () => {
  it.each([
    ['thread', ['Recipe · Net Promoter Score']],
    ['thread', ['House style · Agency voice', 'Recipe · Brand funnel']],
    ['hero', ['Recipe · Satisfaction drivers']],
    ['hero', []],
  ] as const)('keeps the text box outside the pill block (%s, %j)', (layout, sentWith) => {
    const { onChange, container } = setup(layout, [...sentWith]);
    const box = screen.getByPlaceholderText('Ask about your data');
    expect(box.closest('.chat-files')).toBeNull();
    const files = container.querySelector('.chat-files');
    if (sentWith.length) {
      expect(files).not.toBeNull();
      for (const label of sentWith) expect(files).toHaveTextContent(label);
    } else {
      expect(files).toBeNull();
    }
    fireEvent.change(box, { target: { value: 'split it by age group' } });
    expect(onChange).toHaveBeenCalledWith('split it by age group');
  });

  it('shows pills and attachments together without wrapping the text box', () => {
    const { container } = setup(
      'thread',
      ['Recipe · NPS'],
      [{ filename: 'extra.csv', content_base64: '' }]
    );
    const files = container.querySelectorAll('.chat-files');
    expect(files).toHaveLength(1);
    expect(files[0]).toHaveTextContent('extra.csv');
    expect(files[0].contains(screen.getByPlaceholderText('Ask about your data'))).toBe(false);
  });
});
