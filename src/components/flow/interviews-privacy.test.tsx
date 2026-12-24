/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { InterviewsPrivacyPanel, defaultPrivacyPayload } from './interviews-privacy';

describe('TEN-302 C6 interviews privacy panel (I5)', () => {
  it('renders project privacy toggles on by default', () => {
    render(<InterviewsPrivacyPanel privacy={defaultPrivacyPayload()} onToggle={() => undefined} />);
    expect(screen.getByTestId('interviews-privacy-panel')).toBeInTheDocument();
    expect(screen.getByText('Privacy before analysis')).toBeInTheDocument();
    expect(screen.getByLabelText('Redact names, phones, emails')).toHaveAttribute(
      'data-state',
      'checked'
    );
    expect(screen.getByLabelText('Redact addresses and employers')).toHaveAttribute(
      'data-state',
      'checked'
    );
    expect(screen.getByLabelText('Pseudonyms in reports and exports')).toHaveAttribute(
      'data-state',
      'checked'
    );
    expect(screen.getByText(/Files stay in the EU/)).toBeInTheDocument();
  });

  it('lists pseudonym map rows for editors', () => {
    render(
      <InterviewsPrivacyPanel
        privacy={{
          ...defaultPrivacyPayload(),
          participants: [
            { real_name: 'Alex One', pseudonym: 'P01', display: 'P01' },
            { real_name: 'Blair Two', pseudonym: 'P07', display: 'P07' },
          ],
          redaction_count: 4,
        }}
        onToggle={() => undefined}
      />
    );
    expect(screen.queryByText('Alex One')).not.toBeInTheDocument();
    expect(screen.getByText('P01')).toBeInTheDocument();
    expect(screen.queryByText('Blair Two')).not.toBeInTheDocument();
    expect(screen.getByText('P07')).toBeInTheDocument();
    expect(screen.queryByText(/Alex/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Blair/)).not.toBeInTheDocument();
    expect(screen.getByText(/4 redactions so far/)).toBeInTheDocument();
  });

  it('shows Interviewer role label instead of a shared P-number', () => {
    render(
      <InterviewsPrivacyPanel
        privacy={{
          ...defaultPrivacyPayload(),
          participants: [
            {
              real_name: 'Host Name',
              pseudonym: 'Interviewer',
              display: 'Interviewer',
              role: 'interviewer',
            },
            {
              real_name: 'River Cole',
              pseudonym: 'P11',
              display: 'P11',
              role: 'participant',
            },
          ],
        }}
        onToggle={() => undefined}
      />
    );
    expect(screen.queryByText('Host Name')).not.toBeInTheDocument();
    expect(screen.getByText('Interviewer')).toBeInTheDocument();
    expect(screen.queryByText('River Cole')).not.toBeInTheDocument();
    expect(screen.getByText('P11')).toBeInTheDocument();
    expect(screen.queryByText(/River/)).not.toBeInTheDocument();
  });

  it('fires onToggle when a switch is flipped', () => {
    const onToggle = jest.fn();
    render(<InterviewsPrivacyPanel privacy={defaultPrivacyPayload()} onToggle={onToggle} />);
    fireEvent.click(screen.getByLabelText('Pseudonyms in reports and exports'));
    expect(onToggle).toHaveBeenCalledWith('pseudonyms_in_reports_exports', false);
  });

  it('lists every participant when the map has more than eight rows', () => {
    // Fails if: Pseudonyms panel only shows the first 8 and hides the rest.
    const participants = Array.from({ length: 12 }, (_, i) => ({
      real_name: `Person ${String.fromCharCode(65 + i)} Sample`,
      pseudonym: `P${String(i + 1).padStart(2, '0')}`,
      display: `P${String(i + 1).padStart(2, '0')}`,
      role: 'participant' as const,
    }));
    render(
      <InterviewsPrivacyPanel
        privacy={{ ...defaultPrivacyPayload(), participants }}
        onToggle={() => undefined}
      />
    );
    const list = screen.getByTestId('interviews-privacy-pseudonym-list');
    expect(list.querySelectorAll('.interviews-privacy-map-row')).toHaveLength(12);
    expect(screen.queryByText('Person L Sample')).not.toBeInTheDocument();
    expect(screen.getByText('P12')).toBeInTheDocument();
    expect(screen.queryByText(/Person/)).not.toBeInTheDocument();
    expect(screen.queryByText('Group')).not.toBeInTheDocument();
  });

  it('shows empty copy only when the payload has no participants', () => {
    // Fails if: Pseudonyms panel says empty copy while speakers are labelled —
    // that bug is empty API payload; UI must still list rows when API returns them.
    const { rerender } = render(
      <InterviewsPrivacyPanel privacy={defaultPrivacyPayload()} onToggle={() => undefined} />
    );
    expect(screen.getByText('Pseudonyms appear after speakers are labelled.')).toBeInTheDocument();

    rerender(
      <InterviewsPrivacyPanel
        privacy={{
          ...defaultPrivacyPayload(),
          participants: [
            {
              real_name: 'Host Name',
              pseudonym: 'Interviewer',
              display: 'Interviewer',
              role: 'interviewer',
            },
            {
              real_name: 'River Cole',
              pseudonym: 'P07',
              display: 'P07',
              role: 'participant',
            },
          ],
        }}
        onToggle={() => undefined}
      />
    );
    expect(
      screen.queryByText('Pseudonyms appear after speakers are labelled.')
    ).not.toBeInTheDocument();
    expect(screen.getByText('Interviewer')).toBeInTheDocument();
    expect(screen.getByText('P07')).toBeInTheDocument();
    expect(screen.queryByText('River Cole')).not.toBeInTheDocument();
  });
});
