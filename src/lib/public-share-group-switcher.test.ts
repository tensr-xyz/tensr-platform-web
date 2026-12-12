import {
  controlsWithoutGroupSwitcher,
  groupSwitcherControl,
  isGroupSwitcherControl,
} from './public-share-group-switcher';
import type { PublicViewerControl } from './share-viewer-controls';

function control(
  partial: Partial<PublicViewerControl> & Pick<PublicViewerControl, 'id' | 'type' | 'label'>
): PublicViewerControl {
  return {
    column: partial.column || '',
    allLabel: '(All)',
    multi: false,
    options: [{ value: 'a', label: 'Alpha' }],
    ...partial,
  };
}

describe('public-share-group-switcher', () => {
  it.each([
    ['dropdown', true],
    ['buttons', true],
    ['tabs', true],
    ['listbox', true],
    ['weight', false],
    ['variable', false],
    ['date', false],
    ['text', false],
  ] as const)('%s is group rail candidate: %s', (type, ok) => {
    expect(
      isGroupSwitcherControl(
        control({
          id: 'x',
          type,
          label: 'X',
          options: type === 'date' || type === 'text' ? [] : [{ value: '1', label: 'One' }],
        })
      )
    ).toBe(ok);
  });

  it('rejects a multi listbox', () => {
    expect(
      isGroupSwitcherControl(
        control({
          id: 'm',
          type: 'listbox',
          label: 'Many',
          multi: true,
          options: [
            { value: '1', label: 'One' },
            { value: '2', label: 'Two' },
          ],
        })
      )
    ).toBe(false);
  });

  it.each([
    {
      name: 'segment labels',
      controls: [
        control({
          id: 'g',
          type: 'dropdown',
          label: 'Segment',
          options: [
            { value: 'uk', label: 'UK C-suite' },
            { value: 'us', label: 'US C-suite' },
          ],
        }),
        control({
          id: 'w',
          type: 'weight',
          label: 'Weighting',
          options: [{ value: 'none', label: 'Unweighted' }],
        }),
      ],
      want: 'g',
    },
    {
      name: 'skips weight then takes region',
      controls: [
        control({
          id: 'w',
          type: 'weight',
          label: 'Weighting',
          options: [{ value: 'none', label: 'Unweighted' }],
        }),
        control({
          id: 'r',
          type: 'dropdown',
          label: 'Region',
          options: [{ value: 'sc', label: 'Scotland' }],
        }),
      ],
      want: 'r',
    },
    {
      name: 'buttons as groups',
      controls: [
        control({
          id: 'b',
          type: 'buttons',
          label: 'Wave',
          options: [
            { value: '1', label: 'Wave 1' },
            { value: '2', label: 'Wave 2' },
          ],
        }),
      ],
      want: 'b',
    },
  ])('picks the first group control ($name)', ({ controls, want }) => {
    expect(groupSwitcherControl(controls)?.id).toBe(want);
  });

  it('drops the group control from the chip bar', () => {
    const group = control({
      id: 'g',
      type: 'dropdown',
      label: 'Group',
      options: [{ value: 'uk', label: 'UK C-suite' }],
    });
    const weight = control({
      id: 'w',
      type: 'weight',
      label: 'Weighting',
      options: [{ value: 'none', label: 'Unweighted' }],
    });
    expect(controlsWithoutGroupSwitcher([group, weight], group).map(row => row.id)).toEqual(['w']);
  });
});
