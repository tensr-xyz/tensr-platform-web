import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PublicShareCalculator } from './public-share-calculator';

describe('PublicShareCalculator', () => {
  it.each([
    {
      name: 'price × qty',
      calc: {
        id: 'c1',
        label: 'Order total',
        output_label: 'Total',
        formula: 'price * qty',
        inputs: [
          { name: 'price', label: 'Price', default: 10 },
          { name: 'qty', label: 'Quantity', default: 2 },
        ],
      },
      typed: { Price: '4', Quantity: '3' },
      result: 12,
    },
    {
      name: 'index',
      calc: {
        id: 'c2',
        label: 'Index',
        output_label: 'Index',
        formula: '(a / b) * 100',
        inputs: [
          { name: 'a', label: 'Group', default: 1 },
          { name: 'b', label: 'Base', default: 1 },
        ],
      },
      typed: { Group: '18.5', Base: '9.8' },
      result: (18.5 / 9.8) * 100,
    },
    {
      name: 'defaults',
      calc: {
        id: 'c3',
        label: 'Sum',
        output_label: 'Sum',
        formula: 'x + y',
        inputs: [
          { name: 'x', label: 'X', default: 5 },
          { name: 'y', label: 'Y', default: 7 },
        ],
      },
      typed: {},
      result: 12,
    },
  ])('$name evaluates through the Calculate button', async ({ calc, typed, result }) => {
    const onEvaluate = jest.fn(async (values: Record<string, number>) => {
      const entries = Object.entries(values);
      let value = 0;
      if (calc.formula.includes('*') && !calc.formula.includes('/')) {
        value = entries.reduce((acc, [, n]) => acc * n, 1);
      } else if (calc.formula.includes('/')) {
        value = (values.a / values.b) * 100;
      } else {
        value = entries.reduce((acc, [, n]) => acc + n, 0);
      }
      return { value, output_label: calc.output_label };
    });
    render(<PublicShareCalculator calculator={calc} onEvaluate={onEvaluate} />);
    for (const [label, value] of Object.entries(typed)) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() => expect(onEvaluate).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByText(new RegExp(`${calc.output_label}:`))).toBeInTheDocument()
    );
    const text = screen.getByText(new RegExp(`${calc.output_label}:`)).textContent || '';
    const shown = Number(text.split(':')[1]?.replace(/,/g, '').trim());
    expect(shown).toBeCloseTo(result, 3);
  });
});
