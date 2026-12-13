import {
  controlsWithoutGroupSwitcher,
  groupSwitcherControl,
  isGroupSwitcherControl,
  publishedGroupsPreview,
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

  it('lists compound Groups labels for share settings (held-out market × role)', () => {
    const preview = publishedGroupsPreview([
      {
        id: 'groups',
        type: 'dropdown',
        label: 'Groups',
        values: ['north|lead', 'south|lead', 'north|other'],
        value_labels: {
          'north|lead': 'North Lead',
          'south|lead': 'South Lead',
          'north|other': 'North Other',
        },
        option_filters: {
          'north|lead': [
            { column: 'market', op: 'equals', value: 'north' },
            { column: 'role', op: 'equals', value: 'lead' },
          ],
        },
      },
    ]);
    expect(preview?.combined).toBe(true);
    expect(preview?.options).toEqual(['North Lead', 'South Lead', 'North Other']);
  });

  it('lists a single-column switcher and marks it not combined', () => {
    const preview = publishedGroupsPreview([
      {
        id: 'm',
        type: 'dropdown',
        column: 'market',
        label: 'Market',
        values: ['a', 'b'],
        value_labels: { a: 'Alpha', b: 'Beta' },
      },
    ]);
    expect(preview?.combined).toBe(false);
    expect(preview?.options).toEqual(['Alpha', 'Beta']);
  });

  it('prefers saved Groups over a lone filter column', () => {
    const preview = publishedGroupsPreview([
      {
        id: 'm',
        type: 'dropdown',
        column: 'market',
        label: 'Market',
        values: ['a'],
        value_labels: { a: 'Alpha' },
      },
      {
        id: 'groups',
        type: 'dropdown',
        label: 'Groups',
        values: ['a|x'],
        value_labels: { 'a|x': 'Alpha Expert' },
        option_filters: {
          'a|x': [
            { column: 'market', op: 'equals', value: 'a' },
            { column: 'role', op: 'equals', value: 'x' },
          ],
        },
      },
    ]);
    expect(preview?.label).toBe('Groups');
    expect(preview?.options).toEqual(['Alpha Expert']);
  });
});
