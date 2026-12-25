import { fireEvent, render, screen } from '@testing-library/react';
import { ProvenanceInspectorPanel } from './provenance-inspector-panel';
import type { ProvenanceInspector } from '@/lib/number-trace';

const inspector: ProvenanceInspector = {
  value: '68.0%',
  context: 'Top 2 box · Scot. & Wales',
  question: 'How satisfied are you?',
  countsAs: 'Satisfied + Very satisfied',
  group: 'Region = Scotland & Wales',
  filter: 'None',
  weight: 'Design weight',
  people: '70 of 103 (weighted 70.0 of 103.0)',
  test: 'Higher than North (A) · p < 0.05',
  run: 'Crosstab · Checked in R',
  respondentCount: 70,
  showRespondentsLabel: 'See the 70 people',
  rChecked: true,
};

describe('ProvenanceInspectorPanel', () => {
  it('shows every inspector field from the clicked cell', () => {
    render(<ProvenanceInspectorPanel inspector={inspector} onClose={jest.fn()} />);
    expect(screen.getByTestId('provenance-inspector-panel')).toBeInTheDocument();
    expect(screen.getByText('68.0%')).toBeInTheDocument();
    expect(screen.getByText('How satisfied are you?')).toBeInTheDocument();
    expect(screen.getByText('70 of 103 (weighted 70.0 of 103.0)')).toBeInTheDocument();
    expect(screen.getByText(/Checked in R/)).toBeInTheDocument();
  });

  it('wires See people, Comment and close', () => {
    const onClose = jest.fn();
    const onShow = jest.fn();
    const onComment = jest.fn();
    render(
      <ProvenanceInspectorPanel
        inspector={inspector}
        onClose={onClose}
        onShowRespondents={onShow}
        onComment={onComment}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'See the 70 people' }));
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close provenance' }));
    expect(onShow).toHaveBeenCalled();
    expect(onComment).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('renders a second synthetic shape without R check', () => {
    render(
      <ProvenanceInspectorPanel
        inspector={{
          ...inspector,
          value: '24%',
          context: 'Neither · North',
          rChecked: false,
          run: 'Crosstab · Today',
          test: 'None',
        }}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByText('24%')).toBeInTheDocument();
    expect(screen.getByText('Crosstab · Today')).toBeInTheDocument();
    expect(screen.getAllByText('None').length).toBeGreaterThan(0);
  });

  it('shows a changed question codes, original labels, and restore', () => {
    const onRestore = jest.fn();
    render(
      <ProvenanceInspectorPanel
        inspector={inspector}
        setup={{
          label: 'Satisfaction',
          original_label: 'How satisfied are you?',
          flags: ['changed'],
          codes: [
            { code: '4', label: 'Top 2', original_label: 'Satisfied' },
            { code: '5', label: 'Top 2', original_label: 'Very satisfied' },
          ],
        }}
        onRestoreQuestion={onRestore}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByTestId('setup-audit')).toBeInTheDocument();
    expect(screen.getByText(/original How satisfied are you/)).toBeInTheDocument();
    expect(screen.getByText(/4: Top 2/)).toBeInTheDocument();
    expect(screen.getByText(/original Satisfied/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore question' }));
    expect(onRestore).toHaveBeenCalled();
  });
});
