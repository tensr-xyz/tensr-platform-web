/**
 * Weighting and variable chips must list their options (TEN-152 C5).
 * Radix menus are hard to open in jsdom, so this file stubs the menu shell open.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

jest.mock('@/components/ui/rest', () => {
  const actual = jest.requireActual('@/components/ui/rest');
  return {
    ...actual,
    DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
    DropdownMenuContent: ({ children }: { children: ReactNode }) => (
      <div role="menu">{children}</div>
    ),
    DropdownMenuItem: ({
      children,
      onSelect,
    }: {
      children: ReactNode;
      onSelect?: (event: { preventDefault: () => void }) => void;
    }) => (
      <button type="button" role="menuitem" onClick={() => onSelect?.({ preventDefault() {} })}>
        {children}
      </button>
    ),
    DropdownMenuLabel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
  };
});

import { ShareViewerFilters } from './share-viewer-filters';

describe('ShareViewerFilters weight/variable menus', () => {
  it.each([
    {
      type: 'weight' as const,
      id: 'wt',
      label: 'Weighting',
      allLabel: '(Saved weighting)',
      options: [
        { value: 'w1', label: 'Design weight' },
        { value: 'none', label: 'Unweighted' },
      ],
      pick: 'w1',
      next: 'none',
      nextLabel: 'Unweighted',
    },
    {
      type: 'variable' as const,
      id: 'swap',
      label: 'Show',
      allLabel: '(All)',
      options: [
        { value: 'sat', label: 'Satisfaction' },
        { value: 'nps', label: 'NPS' },
        { value: 'aware', label: 'Awareness' },
      ],
      pick: 'sat',
      next: 'aware',
      nextLabel: 'Awareness',
    },
    {
      type: 'weight' as const,
      id: 'wt2',
      label: 'Weighting',
      allLabel: '(Saved weighting)',
      options: [
        { value: 'pop', label: 'Population weight' },
        { value: 'sales', label: 'Sales weight' },
        { value: 'none', label: 'Unweighted' },
      ],
      pick: 'sales',
      next: 'pop',
      nextLabel: 'Population weight',
    },
  ])('lists $type options and applies a pick ($nextLabel)', row => {
    const onChange = jest.fn();
    render(
      <ShareViewerFilters
        controls={[
          {
            id: row.id,
            type: row.type,
            column: row.type === 'variable' ? 'sat' : '',
            label: row.label,
            allLabel: row.allLabel,
            multi: false,
            options: row.options,
          },
        ]}
        values={{ [row.id]: row.pick }}
        onChange={onChange}
        onSaveView={jest.fn()}
      />
    );
    const menu = screen.getByRole('menu');
    for (const option of row.options) {
      expect(within(menu).getByRole('menuitem', { name: option.label })).toBeInTheDocument();
    }
    fireEvent.click(within(menu).getByRole('menuitem', { name: row.nextLabel }));
    expect(onChange).toHaveBeenCalledWith({ [row.id]: row.next });
  });
});
