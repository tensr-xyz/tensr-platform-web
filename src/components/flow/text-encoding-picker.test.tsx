import { fireEvent, render, screen } from '@testing-library/react';
import { TextEncodingPicker } from './text-encoding-picker';

describe('TextEncodingPicker (TEN-160 C1)', () => {
  it('shows the detected encoding and uploads with the chosen one', () => {
    const onChange = jest.fn();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <TextEncodingPicker
        fileName="wave.csv"
        detected="cp1252"
        value="cp1252"
        onChange={onChange}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByText(/this file is not UTF-8/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Windows-1252/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('option', { name: /^UTF-8/i }));
    expect(onChange).toHaveBeenCalledWith('utf-8');
    fireEvent.click(screen.getByRole('button', { name: /Upload with this encoding/i }));
    expect(onConfirm).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onCancel).toHaveBeenCalled();
  });
});
