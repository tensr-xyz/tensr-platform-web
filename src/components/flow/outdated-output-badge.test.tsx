import { fireEvent, render, screen } from '@testing-library/react';
import { OutdatedOutputBadge } from './outdated-output-badge';

describe('OutdatedOutputBadge (TEN-150 C7)', () => {
  it.each([
    {
      shape: 'table held for an unmatched question',
      note: 'The new file has no match for that question yet.',
    },
    {
      shape: 'live value on a report page',
      note: undefined,
    },
    {
      shape: 'chart that still shows the prior wave',
      note: 'Still showing the previous wave.',
    },
  ])('shows Outdated and Update for $shape', ({ note }) => {
    const onUpdate = jest.fn();
    render(<OutdatedOutputBadge onUpdate={onUpdate} note={note} />);
    expect(screen.getByText('Outdated')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    if (note) expect(screen.getByText(note)).toBeTruthy();
  });
});
