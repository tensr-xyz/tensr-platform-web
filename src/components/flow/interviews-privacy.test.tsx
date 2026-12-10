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
            { real_name: 'Alex One', pseudonym: 'P01', display: 'P01 · "Alex"' },
            { real_name: 'Blair Two', pseudonym: 'P07', display: 'P07 · "Blair"' },
          ],
          redaction_count: 4,
        }}
        onToggle={() => undefined}
      />
    );
    expect(screen.getByText('Alex One')).toBeInTheDocument();
    expect(screen.getByText('→ P01 · "Alex"')).toBeInTheDocument();
    expect(screen.getByText('Blair Two')).toBeInTheDocument();
    expect(screen.getByText(/4 redactions so far/)).toBeInTheDocument();
  });

  it('fires onToggle when a switch is flipped', () => {
    const onToggle = jest.fn();
    render(<InterviewsPrivacyPanel privacy={defaultPrivacyPayload()} onToggle={onToggle} />);
    fireEvent.click(screen.getByLabelText('Pseudonyms in reports and exports'));
    expect(onToggle).toHaveBeenCalledWith('pseudonyms_in_reports_exports', false);
  });
});
