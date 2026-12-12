/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import {
  InterviewsEdgeStatesPanel,
  edgeStateIcon,
  type InterviewEdgeState,
} from './interviews-edge-states';

const silent: InterviewEdgeState = {
  kind: 'silent_audio',
  severity: 'error',
  title: "clip_a.m4a didn't transcribe",
  body: 'The audio is silent after 00:12. Check the file and upload again.',
  actions: ['Replace file', 'Retry', 'Remove'],
};

const hours: InterviewEdgeState = {
  kind: 'hours_used_up',
  severity: 'warn',
  title: 'Transcription paused · monthly hours used up',
  body: '2 files are waiting. An admin can top up in Settings.',
};

const redact: InterviewEdgeState = {
  kind: 'redaction_unsupported',
  severity: 'warn',
  title: "Redaction isn't available for Tagalog yet",
  body: 'Turn redaction off for this file or redact by hand before analysis.',
};

describe('TEN-302 C97 Interviews edge states (K1)', () => {
  it('renders all three K1 states with heading When things go wrong', () => {
    render(
      <InterviewsEdgeStatesPanel
        heading="When things go wrong"
        edgeStates={[silent, hours, redact]}
      />
    );
    expect(screen.getByTestId('interviews-edge-states')).toBeInTheDocument();
    expect(screen.getByText('When things go wrong')).toBeInTheDocument();
    expect(screen.getByTestId('edge-state-silent_audio')).toHaveAttribute('data-severity', 'error');
    expect(screen.getByTestId('edge-state-hours_used_up')).toHaveAttribute('data-severity', 'warn');
    expect(screen.getByTestId('edge-state-redaction_unsupported')).toHaveAttribute(
      'data-severity',
      'warn'
    );
    expect(screen.getByText(/silent after 00:12/i)).toBeInTheDocument();
    expect(screen.getByText(/monthly hours used up/i)).toBeInTheDocument();
    expect(screen.getByText(/Tagalog/i)).toBeInTheDocument();
  });

  it('exposes Replace / Retry / Remove on silent audio', () => {
    const onAction = jest.fn();
    render(<InterviewsEdgeStatesPanel edgeStates={[silent]} onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledWith(
      'Retry',
      expect.objectContaining({ kind: 'silent_audio' })
    );
    expect(screen.getByRole('button', { name: 'Replace file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('renders nothing when there are no edge states', () => {
    const { container } = render(<InterviewsEdgeStatesPanel edgeStates={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    { count: 1, title: 'No survey respondents matched these 1 person' },
    { count: 3, title: 'No survey respondents matched these 3 people' },
    { count: 6, title: 'No survey respondents matched these 6 people' },
  ])('renders live no_survey_match card for $count unmatched', ({ count, title }) => {
    const onAction = jest.fn();
    render(
      <InterviewsEdgeStatesPanel
        heading="When things go wrong"
        edgeStates={[
          {
            kind: 'no_survey_match',
            severity: 'warn',
            title,
            body: 'No IDs or emails in the files. Link them by hand, or upload a sheet of name → respondent ID.',
            unmatched_count: count,
            actions: ['Link by hand', 'Upload sheet', 'Leave unlinked'],
          },
        ]}
        onAction={onAction}
      />
    );
    expect(screen.getByTestId('edge-state-no_survey_match')).toHaveAttribute(
      'data-severity',
      'warn'
    );
    expect(screen.getByText(title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Upload sheet' }));
    expect(onAction).toHaveBeenCalledWith(
      'Upload sheet',
      expect.objectContaining({ kind: 'no_survey_match', unmatched_count: count })
    );
  });

  it('maps severity to K1 icons for three severities', () => {
    expect(edgeStateIcon('error')).toBe('✕');
    expect(edgeStateIcon('warn')).toBe('!');
    expect(edgeStateIcon('info')).toBe('!');
  });
});
