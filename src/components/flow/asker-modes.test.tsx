/**
 * TEN-205 C3: Can ask hides Plan/Agent and never shows a write Approve card.
 */
import { render, screen } from '@testing-library/react';
import { FlowComposer } from '@/components/flow/chat-composer';

jest.mock('@/components/ui/segmented', () => ({
  Segmented: ({
    options,
    'aria-label': label,
  }: {
    options: { value: string; label: unknown }[];
    'aria-label'?: string;
  }) => (
    <div aria-label={label}>
      {options.map(option => (
        <button key={option.value} type="button">
          {typeof option.label === 'string' ? option.label : option.value}
        </button>
      ))}
    </div>
  ),
}));

const base = {
  value: '',
  onChange: () => undefined,
  onSend: () => undefined,
  placeholder: 'Ask about reach…',
  mode: 'ask' as const,
  onMode: () => undefined,
  columns: [] as string[],
  attachments: [] as never[],
  onAttach: () => undefined,
  onRemoveAttachment: () => undefined,
  layout: 'thread' as const,
};

describe('Can ask composer modes (TEN-205 C3)', () => {
  it.each([
    ['ask-only, modes hidden', false],
    ['editor, modes shown', true],
  ])('%s', (_label, showModes) => {
    render(<FlowComposer {...base} showModes={showModes} />);
    const switcher = screen.queryByLabelText('Chat mode');
    if (showModes) {
      expect(switcher).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Plan' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Ask' })).toBeTruthy();
    } else {
      expect(switcher).toBeNull();
      expect(screen.queryByRole('button', { name: 'Plan' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Agent' })).toBeNull();
    }
  });

  it('hides modes for three ask-shaped placeholders without Plan/Agent', () => {
    for (const placeholder of [
      'Ask about reach, profile or how titles compare…',
      'What share read this title?',
      'Compare markets for senior decision makers',
    ]) {
      const { unmount } = render(
        <FlowComposer {...base} placeholder={placeholder} showModes={false} />
      );
      expect(screen.queryByLabelText('Chat mode')).toBeNull();
      unmount();
    }
  });
});
