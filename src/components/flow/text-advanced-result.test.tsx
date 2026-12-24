import { fireEvent, render, screen } from '@testing-library/react';
import { TextAdvancedResult } from './text-advanced-result';

describe('TextAdvancedResult', () => {
  it('draws linked word labels for the co-occurrence map', () => {
    render(
      <TextAdvancedResult
        kind="co_occurrence"
        result={{
          nodes: [
            { id: 'staff', label: 'staff', weight: 12 },
            { id: 'price', label: 'price', weight: 9 },
          ],
          edges: [{ label: 'staff · price', weight: 5 }],
        }}
      />
    );
    expect(screen.getByTestId('text-adv-map')).toBeInTheDocument();
    expect(screen.getByText('staff · price')).toBeInTheDocument();
    expect(screen.getByText('staff')).toBeInTheDocument();
  });

  it('shows n per node on the predictive tree', () => {
    render(
      <TextAdvancedResult
        kind="word_tree"
        result={{
          positive_label: 'Satisfied',
          negative_label: 'Not satisfied',
          tree: {
            label: 'staff',
            n: 40,
            children: [
              { label: 'Mentions staff', n: 18 },
              { label: 'Does not mention staff', n: 22 },
            ],
          },
        }}
      />
    );
    expect(screen.getByTestId('text-adv-tree')).toBeInTheDocument();
    expect(screen.getByText('n=40')).toBeInTheDocument();
    expect(screen.getByText('n=18')).toBeInTheDocument();
    expect(screen.getByText(/Satisfied vs Not satisfied/)).toBeInTheDocument();
  });

  it('shows every term the matrix returned', () => {
    render(
      <TextAdvancedResult
        kind="term_document"
        result={{
          terms: [
            { label: 'staff', total: 9 },
            { label: 'price', total: 8 },
            { label: 'queue', total: 7 },
            { label: 'app', total: 6 },
            { label: 'milk', total: 5 },
            { label: 'seat', total: 4 },
            { label: 'rush', total: 3 },
            { label: 'wait', total: 2 },
            { label: 'lukewarm', total: 1 },
          ],
        }}
      />
    );
    expect(screen.getByText(/lukewarm \(1\)/)).toBeInTheDocument();
  });

  it('offers a CSV download for the term–document matrix', () => {
    const createObjectURL = jest.fn(() => 'blob:tdm');
    const revoke = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revoke, writable: true });
    const click = jest.fn();
    const realCreate = document.createElement.bind(document);
    jest.spyOn(document, 'createElement').mockImplementation(tag => {
      const el = realCreate(tag);
      if (tag === 'a') Object.assign(el, { click });
      return el;
    });

    render(
      <TextAdvancedResult
        kind="term_document"
        result={{
          terms: [{ label: 'staff', total: 3 }],
          download_csv: 'answer,staff\n"Friendly staff",1',
          download_filename: 'reasons_term_document.csv',
        }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });
});
