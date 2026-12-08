import { fireEvent, render, screen } from '@testing-library/react';
import { ShareViewerFilters } from './share-viewer-filters';
import type { PublicViewerControl } from '@/lib/share-viewer-controls';

const controls: PublicViewerControl[] = [
  {
    id: 'region',
    type: 'dropdown',
    column: 'region',
    label: 'Region',
    allLabel: '(All)',
    multi: false,
    options: [
      { value: 'N', label: 'North' },
      { value: 'S', label: 'South' },
    ],
  },
  {
    id: 'gender',
    type: 'dropdown',
    column: 'gender',
    label: 'Gender',
    allLabel: '(All)',
    multi: false,
    options: [
      { value: '1', label: 'Women' },
      { value: '2', label: 'Men' },
    ],
  },
];

describe('ShareViewerFilters', () => {
  it('renders Paper 9f filter chips and Save view', () => {
    const onChange = jest.fn();
    const onSaveView = jest.fn();
    render(
      <ShareViewerFilters
        controls={controls}
        values={{ gender: '1' }}
        onChange={onChange}
        onSaveView={onSaveView}
      />
    );
    expect(screen.getByText('Filter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Region filter' })).toHaveTextContent('Region: All');
    expect(screen.getByRole('button', { name: 'Gender filter' })).toHaveTextContent(
      'Gender: Women'
    );
    expect(screen.getByRole('button', { name: 'Save view' })).toBeInTheDocument();
  });

  it('lets the viewer name and save a view', () => {
    const onSaveView = jest.fn();
    render(
      <ShareViewerFilters
        controls={controls}
        values={{ region: 'N' }}
        onChange={jest.fn()}
        onSaveView={onSaveView}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save view' }));
    fireEvent.change(screen.getByLabelText('View name'), {
      target: { value: 'North only' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSaveView).toHaveBeenCalledWith('North only', { region: 'N' });
  });

  it('hides when there are no viewer controls', () => {
    const { container } = render(
      <ShareViewerFilters controls={[]} values={{}} onChange={jest.fn()} onSaveView={jest.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    {
      type: 'weight' as const,
      id: 'wt',
      label: 'Weighting',
      options: [
        { value: 'w1', label: 'Design weight' },
        { value: 'none', label: 'Unweighted' },
      ],
      pick: 'w1',
      expectText: 'Weighting: Design weight',
    },
    {
      type: 'variable' as const,
      id: 'swap',
      label: 'Show',
      options: [
        { value: 'sat', label: 'Satisfaction' },
        { value: 'nps', label: 'NPS' },
      ],
      pick: 'nps',
      expectText: 'Show: NPS',
    },
    {
      type: 'weight' as const,
      id: 'wt2',
      label: 'Weighting',
      options: [
        { value: 'pop', label: 'Population weight' },
        { value: 'none', label: 'Unweighted' },
      ],
      pick: 'none',
      expectText: 'Weighting: Unweighted',
    },
  ])('shows a labelled $type chip ($expectText)', row => {
    render(
      <ShareViewerFilters
        controls={[
          {
            id: row.id,
            type: row.type,
            column: row.type === 'variable' ? 'sat' : '',
            label: row.label,
            allLabel: row.type === 'weight' ? '(Saved weighting)' : '(All)',
            multi: false,
            options: row.options,
          },
        ]}
        values={{ [row.id]: row.pick }}
        onChange={jest.fn()}
        onSaveView={jest.fn()}
      />
    );
    expect(screen.getByRole('button', { name: `${row.label} filter` })).toHaveTextContent(
      row.expectText
    );
  });

  const inline = (type: 'buttons' | 'tabs' | 'slider'): PublicViewerControl => ({
    id: 'wave',
    type,
    column: 'wave',
    label: 'Wave',
    allLabel: '(All)',
    multi: false,
    options: [
      { value: '1', label: 'W1' },
      { value: '2', label: 'W2' },
      { value: '3', label: 'W3' },
    ],
  });

  it.each(['buttons', 'tabs'] as const)('%s pick one answer or All', type => {
    const onChange = jest.fn();
    render(
      <ShareViewerFilters
        controls={[inline(type)]}
        values={{ wave: '2' }}
        onChange={onChange}
        onSaveView={jest.fn()}
      />
    );
    const group = screen.getByRole(type === 'tabs' ? 'tablist' : 'group', { name: 'Wave' });
    expect(group).toBeInTheDocument();
    fireEvent.click(screen.getByRole(type === 'tabs' ? 'tab' : 'button', { name: 'W3' }));
    expect(onChange).toHaveBeenLastCalledWith({ wave: '3' });
    fireEvent.click(screen.getByRole(type === 'tabs' ? 'tab' : 'button', { name: 'All' }));
    expect(onChange).toHaveBeenLastCalledWith({});
    // Not a chip menu.
    expect(screen.queryByRole('button', { name: 'Wave filter' })).toBeNull();
  });

  it('slider moves along All and each answer', () => {
    const onChange = jest.fn();
    render(
      <ShareViewerFilters
        controls={[inline('slider')]}
        values={{ wave: '1' }}
        onChange={onChange}
        onSaveView={jest.fn()}
      />
    );
    const slider = screen.getByRole('slider', { name: 'Wave' }) as HTMLInputElement;
    expect(slider.value).toBe('1');
    expect(slider).toHaveAttribute('aria-valuetext', 'W1');
    fireEvent.change(slider, { target: { value: '3' } });
    expect(onChange).toHaveBeenLastCalledWith({ wave: '3' });
    fireEvent.change(slider, { target: { value: '0' } });
    expect(onChange).toHaveBeenLastCalledWith({});
  });
});
