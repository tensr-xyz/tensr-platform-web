import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';

import { TableBaseMenu } from '@/components/flow/table-base-menu';
import {
  TABLE_BASE_POPULATION_OPTIONS,
  type TableBasePopulation,
} from '@/lib/table-base-population';

function Harness({
  initial = 'answered',
  currentN = 603,
}: {
  initial?: TableBasePopulation;
  currentN?: number;
}) {
  const [value, setValue] = useState<TableBasePopulation>(initial);
  const [open, setOpen] = useState(true);
  return (
    <div>
      <TableBaseMenu
        value={value}
        onChange={setValue}
        currentN={currentN}
        open={open}
        onOpenChange={setOpen}
      />
      <p data-testid="chosen">{value}</p>
    </div>
  );
}

describe('TableBaseMenu (TEN-163 C7)', () => {
  it('lists Answered, Asked and All respondents with plain-language hints', () => {
    render(<Harness />);
    const labels = screen
      .getAllByRole('option')
      .map(node => node.querySelector('.tables-base-option-label')?.textContent);
    expect(labels).toEqual(TABLE_BASE_POPULATION_OPTIONS.map(option => option.label));
    for (const option of TABLE_BASE_POPULATION_OPTIONS) {
      expect(screen.getByText(option.hint)).toBeTruthy();
    }
  });

  it.each([
    ['Asked', 'asked'],
    ['All respondents', 'all'],
    ['Answered', 'answered'],
  ] as const)('choosing %s updates the selected base to %s', (label, want) => {
    render(<Harness initial={want === 'answered' ? 'asked' : 'answered'} currentN={603} />);
    const option = screen
      .getAllByRole('option')
      .find(node => node.querySelector('.tables-base-option-label')?.textContent === label);
    expect(option).toBeTruthy();
    fireEvent.click(option!);
    expect(screen.getByTestId('chosen').textContent).toBe(want);
  });

  it('shows the live n on the active option so a Base change is checkable', () => {
    render(<Harness initial="all" currentN={800} />);
    const active = screen
      .getAllByRole('option')
      .find(
        node => node.querySelector('.tables-base-option-label')?.textContent === 'All respondents'
      );
    expect(active).toBeTruthy();
    expect(within(active!).getByText('n 800')).toBeTruthy();
    expect(active!.getAttribute('aria-selected')).toBe('true');
  });

  it('toolbar chip names the current population (Paper Base menu)', () => {
    const { rerender } = render(
      <TableBaseMenu value="answered" onChange={() => undefined} open={false} />
    );
    expect(screen.getByRole('button', { name: 'Base' }).textContent).toMatch(/Base · Answered/);
    rerender(<TableBaseMenu value="asked" onChange={() => undefined} open={false} />);
    expect(screen.getByRole('button', { name: 'Base' }).textContent).toMatch(/Base · Asked/);
    rerender(<TableBaseMenu value="all" onChange={() => undefined} open={false} />);
    expect(screen.getByRole('button', { name: 'Base' }).textContent).toMatch(
      /Base · All respondents/
    );
  });
});
