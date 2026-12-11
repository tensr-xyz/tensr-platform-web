/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import {
  InterviewSummaryLead,
  InterviewSummaryPanel,
  sectionHeading,
  sideTabLabel,
  type InterviewSummary,
} from './interview-summary-panel';

const SUMMARY: InterviewSummary = {
  label: 'Alex',
  eyebrow: 'Alex · by guide section',
  lead: 'Walks every morning. Long queues put them off.',
  section_count: 3,
  guide_section_count: 3,
  asked_count: 2,
  skipped_count: 1,
  qa_pair_count: 2,
  sections: [
    {
      id: 'q-1-opening',
      number: 1,
      title: 'Opening',
      summary: 'Walks every morning before work.',
      asked: true,
      passage_ids: ['p1', 'p2'],
      passage_count: 2,
      passage_link_label: '2 passages →',
      qa_pairs: [
        {
          question: 'Tell me about your morning?',
          answer: 'I walk every morning before work.',
          passage_ids: ['p1', 'p2'],
          citation: 'From 2 passages · 0:10, 0:15',
        },
      ],
    },
    {
      id: 'q-2-drivers',
      number: 2,
      title: 'Drivers',
      summary: 'Long queues put them off.',
      asked: true,
      passage_ids: ['p3'],
      passage_count: 1,
      passage_link_label: '1 passage →',
      qa_pairs: [
        {
          question: 'What puts you off?',
          answer: 'A long queue.',
          passage_ids: ['p3', 'p4'],
          citation: 'From 2 passages',
        },
      ],
    },
    {
      id: 'q-3-close',
      number: 3,
      title: 'Close',
      summary: 'Not asked. Interviewer skipped this section.',
      asked: false,
      passage_ids: [],
      passage_count: 0,
      qa_pairs: [],
    },
  ],
};

describe('interview summary panel (I2 / C19)', () => {
  it('labels the three side tabs the way the artboard does', () => {
    expect(sideTabLabel('summary')).toBe('Summary');
    expect(sideTabLabel('qa')).toBe('Q&A by guide');
    expect(sideTabLabel('codes')).toBe('Codes');
  });

  it('formats section headings with the guide number', () => {
    expect(sectionHeading(SUMMARY.sections![0]!)).toBe('1 · Opening');
    expect(sectionHeading({ id: 'x', title: 'Alone' })).toBe('Alone');
  });

  it('renders every guide section on the Summary tab, including not-asked', () => {
    render(<InterviewSummaryPanel summary={SUMMARY} codesPanel={<div>codes here</div>} />);
    expect(screen.getByTestId('interview-summary-sections')).toBeTruthy();
    expect(screen.getByText('1 · Opening')).toBeTruthy();
    expect(screen.getByText('2 · Drivers')).toBeTruthy();
    expect(screen.getByText('3 · Close')).toBeTruthy();
    expect(screen.getByText(/Not asked/)).toBeTruthy();
    expect(screen.getByText('Walks every morning before work.')).toBeTruthy();
  });

  it('switches to Q&A by guide and shows pairs for asked sections', () => {
    render(<InterviewSummaryPanel summary={SUMMARY} codesPanel={<div>codes here</div>} />);
    fireEvent.click(screen.getByTestId('interview-summary-tab-qa'));
    expect(screen.getByTestId('interview-summary-qa')).toBeTruthy();
    const pairs = screen.getAllByTestId('interview-summary-qa-pair');
    expect(pairs.length).toBe(2);
    expect(screen.getByText('Tell me about your morning?')).toBeTruthy();
    expect(screen.getByText('I walk every morning before work.')).toBeTruthy();
  });

  it('jumps to passages when the section link is clicked', () => {
    const jump = jest.fn();
    render(
      <InterviewSummaryPanel
        summary={SUMMARY}
        codesPanel={<div>codes here</div>}
        onJumpToPassages={jump}
      />
    );
    fireEvent.click(screen.getByText('2 passages →'));
    expect(jump).toHaveBeenCalledWith(['p1', 'p2']);
  });

  it('shows the Codes panel when that tab is selected', () => {
    render(<InterviewSummaryPanel summary={SUMMARY} codesPanel={<div>codes body</div>} />);
    fireEvent.click(screen.getByTestId('interview-summary-tab-codes'));
    expect(screen.getByText('codes body')).toBeTruthy();
  });

  it('renders the agent lead under the transcript', () => {
    render(<InterviewSummaryLead lead={SUMMARY.lead} />);
    expect(screen.getByTestId('interview-summary-lead').textContent).toContain(
      'Walks every morning'
    );
  });

  it('keeps a clear empty lead when there is no summary yet', () => {
    render(<InterviewSummaryLead lead={null} />);
    expect(screen.getByTestId('interview-summary-lead-empty').textContent).toMatch(
      /discussion guide/i
    );
  });
});
