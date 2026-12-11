import { render, screen, waitFor } from '@testing-library/react';
import { AlsoInInterviews } from './also-in-interviews';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('AlsoInInterviews (4g / TEN-303 C8)', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('shows Also in interviews x of N for the selected code label', async () => {
    flowJson.mockResolvedValue({
      label: 'Bill trust',
      person_count: 4,
      interview_count: 12,
      also_in_interviews: '4 of 12',
      text: '4 of 12',
    });

    render(<AlsoInInterviews projectId="proj-1" codeLabel="Bill trust" />);

    await waitFor(() => {
      expect(screen.getByTestId('also-in-interviews')).toHaveTextContent('Also in interviews');
    });
    expect(screen.getByTestId('also-in-interviews')).toHaveTextContent('4 of 12');
    expect(flowJson).toHaveBeenCalledWith(
      '/api/projects/proj-1/interview-code-counts?code=Bill%20trust'
    );
  });

  it('updates when the code label changes (three labels)', async () => {
    flowJson
      .mockResolvedValueOnce({ also_in_interviews: '2 of 12' })
      .mockResolvedValueOnce({ also_in_interviews: '5 of 12' })
      .mockResolvedValueOnce({ also_in_interviews: '1 of 12' });

    const { rerender } = render(<AlsoInInterviews projectId="p" codeLabel="Price" />);
    await waitFor(() => expect(screen.getByText('2 of 12')).toBeInTheDocument());

    rerender(<AlsoInInterviews projectId="p" codeLabel="Speed / queue" />);
    await waitFor(() => expect(screen.getByText('5 of 12')).toBeInTheDocument());

    rerender(<AlsoInInterviews projectId="p" codeLabel="Taste / consistency" />);
    await waitFor(() => expect(screen.getByText('1 of 12')).toBeInTheDocument());
  });

  it('renders nothing when there is no project or label', () => {
    const { container } = render(<AlsoInInterviews codeLabel="Price" />);
    expect(container).toBeEmptyDOMElement();
  });
});
