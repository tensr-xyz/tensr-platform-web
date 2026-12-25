import { fireEvent, render, screen } from '@testing-library/react';
import { TableSignificancePanel } from './table-significance-panel';
import { DEFAULT_TABLE_SIGNIFICANCE } from '@/lib/table-significance';

describe('TableSignificancePanel', () => {
  it('renders Paper 9b fields and closes on Escape', () => {
    const onChange = jest.fn();
    const onClose = jest.fn();
    render(
      <TableSignificancePanel
        settings={DEFAULT_TABLE_SIGNIFICANCE}
        onChange={onChange}
        onClose={onClose}
        controlOptions={[{ value: 'North', label: 'North' }]}
      />
    );

    expect(screen.getByRole('heading', { name: 'Significance' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Letters' })).toHaveAttribute('data-active', 'true');
    expect(screen.getByRole('button', { name: 'Arrows vs total' })).toBeInTheDocument();
    expect(screen.getByLabelText('Many columns at once')).toBeInTheDocument();
    expect(screen.getByLabelText('Comparing means')).toBeInTheDocument();
    expect(screen.getByText('Make this the project default')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('updates show-as when a pill is pressed', () => {
    const onChange = jest.fn();
    render(
      <TableSignificancePanel
        settings={DEFAULT_TABLE_SIGNIFICANCE}
        onChange={onChange}
        controlOptions={[]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Off' }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ showAs: 'off', confidence: 95 })
    );
  });

  it('keeps three planned pairs', () => {
    const onChange = jest.fn();
    render(
      <TableSignificancePanel
        settings={{
          ...DEFAULT_TABLE_SIGNIFICANCE,
          comparePairs: [
            ['a', 'b'],
            ['a', 'c'],
            ['b', 'c'],
          ],
        }}
        onChange={onChange}
        controlOptions={[]}
        columnOptions={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
          { value: 'c', label: 'C' },
        ]}
      />
    );
    expect(screen.getByLabelText('Planned pair 1 left')).toBeInTheDocument();
    expect(screen.getByLabelText('Planned pair 2 left')).toBeInTheDocument();
    expect(screen.getByLabelText('Planned pair 3 right')).toBeInTheDocument();
  });

  it('offers the testing options QA left untested', () => {
    render(
      <TableSignificancePanel
        settings={DEFAULT_TABLE_SIGNIFICANCE}
        onChange={jest.fn()}
        controlOptions={[]}
        columnOptions={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
      />
    );
    expect(screen.getByText('Compare rows inside each column')).toBeInTheDocument();
    expect(screen.getByText('Test each cell against the rest')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add pair' })).toBeInTheDocument();
    expect(screen.getByLabelText('Finite population')).toBeInTheDocument();
    expect(screen.getByLabelText('Variance and SD')).toBeInTheDocument();
    expect(screen.getByLabelText('Minimum base for testing')).toBeInTheDocument();
    expect(screen.getByText('Bessel correction')).toBeInTheDocument();
    expect(screen.getByLabelText('Equal-variance base')).toBeInTheDocument();
    expect(screen.getByText('Two levels, lower and upper case')).toBeInTheDocument();
    expect(screen.getByLabelText('Untested cell symbol')).toBeInTheDocument();
    expect(screen.getByLabelText('Weights in tests')).toBeInTheDocument();
    expect(screen.getByLabelText('Testing preset')).toBeInTheDocument();
  });
});
