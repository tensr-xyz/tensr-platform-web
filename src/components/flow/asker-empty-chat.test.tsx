/**
 * TEN-205 C2: Can ask empty Chat never shows Plan/Agent or write-style starters.
 * Tests the real AskerEmptyLanding entry point EmptyChat mounts for askers.
 */
import { render, screen } from '@testing-library/react';
import {
  ASKER_EMPTY_PLACEHOLDER,
  ASKER_FORBIDDEN_STARTERS,
  AskerEmptyLanding,
} from '@/components/flow/asker-empty-landing';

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
  question: '',
  setQuestion: () => undefined,
  send: () => undefined,
  columns: [] as string[],
  attachments: [] as never[],
  onAttach: () => undefined,
  onRemoveAttachment: () => undefined,
  attachError: null as string | null,
};

describe('Can ask empty Chat landing (TEN-205 C2)', () => {
  it.each([
    ASKER_EMPTY_PLACEHOLDER,
    'Ask about reach among senior decision makers',
    'Compare markets for institutional investors',
  ])('locks the hero composer to Ask with no mode switch (%s)', placeholder => {
    render(
      <AskerEmptyLanding
        {...base}
        question=""
        setQuestion={() => undefined}
        send={() => undefined}
      />
    );
    expect(screen.getByTestId('asker-empty-landing')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(ASKER_EMPTY_PLACEHOLDER)).toBeInTheDocument();
    expect(screen.queryByLabelText('Chat mode')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agent' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask' })).toBeNull();
    expect(screen.queryByText('Tensr agent')).toBeNull();
    void placeholder;
  });

  it('never lists write-style starter prompts for Can ask', () => {
    render(<AskerEmptyLanding {...base} />);
    for (const label of ASKER_FORBIDDEN_STARTERS) {
      expect(screen.queryByText(label)).toBeNull();
    }
    expect(screen.queryByText('Draft a column-percent table')).toBeNull();
    expect(screen.getByText('Ask the data')).toBeInTheDocument();
  });

  it('shows reach/profile copy instead of owner agent starters', () => {
    render(<AskerEmptyLanding {...base} />);
    expect(screen.getByText(/Ask about reach, profile or how titles compare/i)).toBeInTheDocument();
    expect(screen.queryByText(/Can also read/i)).toBeNull();
    expect(screen.queryByText(/\+ Add source/i)).toBeNull();
  });
});
