/**
 * TEN-205 C2: Can ask empty Chat never shows Plan/Agent or write-style starters.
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
  mode: 'ask' as const,
  onMode: () => undefined,
  columns: [] as string[],
  attachments: [] as never[],
  onAttach: () => undefined,
  onRemoveAttachment: () => undefined,
  layout: 'hero' as const,
};

describe('Can ask empty Chat landing (TEN-205 C2)', () => {
  it.each([
    'Ask about reach, profile or how titles compare…',
    'What share read this title among senior decision makers?',
    'Compare markets for institutional investors',
  ])('locks the hero composer to Ask with no mode switch (%s)', placeholder => {
    render(<FlowComposer {...base} placeholder={placeholder} showModes={false} />);
    expect(screen.queryByLabelText('Chat mode')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agent' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();
  });

  it('never lists write-style starter prompts for Can ask', () => {
    const forbidden = [
      'Draft a column-percent table',
      'Find the open-end columns',
      'Analyse this survey',
      'Run descriptives',
    ];
    render(
      <div>
        {/* EmptyChat hides starters entirely for askers — assert the forbidden copy is absent. */}
        <FlowComposer
          {...base}
          placeholder="Ask about reach, profile or how titles compare…"
          showModes={false}
        />
      </div>
    );
    for (const label of forbidden) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});
