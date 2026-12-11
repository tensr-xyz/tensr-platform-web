import { render, screen, fireEvent } from '@testing-library/react';
import { TableLevelPicker } from './table-level-picker';

describe('TableLevelPicker', () => {
  it('hides when there is no confirmed loop', () => {
    const { container } = render(
      <TableLevelPicker loops={[]} respondentCount={100} level="respondent" onChange={() => {}} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('switches between respondents and brand', () => {
    const onChange = jest.fn();
    render(
      <TableLevelPicker
        loops={[
          {
            id: 'aware+likes',
            item_title: 'Brand',
            items: ['A', 'B'],
            status: 'confirmed',
          },
        ]}
        respondentCount={400}
        level="respondent"
        onChange={onChange}
      />
    );
    expect(screen.getByText('Level')).toBeTruthy();
    expect(screen.getByText('Respondents')).toBeTruthy();
    expect(screen.getByText('Brand')).toBeTruthy();
    expect(screen.getByText('400 respondents')).toBeTruthy();
    fireEvent.click(screen.getByText('Brand'));
    expect(onChange).toHaveBeenCalledWith('aware+likes');
    // Real mouse path (L1): pointer events on the option change the value.
    onChange.mockClear();
    fireEvent.pointerDown(screen.getByText('Respondents'));
    fireEvent.click(screen.getByText('Respondents'));
    expect(onChange).toHaveBeenCalledWith('respondent');
    expect(screen.getByText('400 respondents')).toBeTruthy();
  });
});
