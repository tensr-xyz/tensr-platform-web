import { fireEvent, render, screen } from '@testing-library/react';
import { PublicShareSmallBase } from './public-share-small-base';

describe('PublicShareSmallBase', () => {
  it.each([
    ['Not enough people in this group', 'Reach by age'],
    ['Too few respondents after that filter', 'Brand preference'],
    ['Sample too small — widen the audience', 'This output'],
  ])('shows custom copy %j for %j', (reason, title) => {
    render(<PublicShareSmallBase title={title} reason={reason} />);
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(title))).toBeInTheDocument();
    expect(screen.getByText(/30 people/i)).toBeInTheDocument();
  });

  it('calls onWiden when the widen control is clicked', () => {
    const onWiden = jest.fn();
    render(
      <PublicShareSmallBase
        title="Ireland 18–24"
        reason="Not enough people in this group"
        onWiden={onWiden}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Widen the filter/i }));
    expect(onWiden).toHaveBeenCalledTimes(1);
  });
});
