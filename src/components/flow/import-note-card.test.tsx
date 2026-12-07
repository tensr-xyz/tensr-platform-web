import { fireEvent, render, screen } from '@testing-library/react';
import { ImportNoteCard } from './import-note-card';

describe('ImportNoteCard', () => {
  it('offers Attach the answers only for a Triple-S structure note', () => {
    const onAttach = jest.fn();
    const { rerender } = render(
      <ImportNoteCard
        fileName="wave.sss"
        note={{
          kind: 'structure',
          format: 'triple_s',
          headline: 'Read 12 questions from your Triple-S file.',
          cameAcross: [],
          notIncluded: ['Respondent answers: nothing to tabulate yet'],
        }}
        onDismiss={jest.fn()}
        onAttachAnswers={onAttach}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Attach the answers' }));
    expect(onAttach).toHaveBeenCalled();

    rerender(
      <ImportNoteCard
        fileName="book.xlsx"
        note={{
          kind: 'structure',
          format: 'displayr_q_excel',
          headline: 'Read 2 tables from your Displayr or Q export.',
          cameAcross: [],
          notIncluded: [],
        }}
        onDismiss={jest.fn()}
        onAttachAnswers={onAttach}
      />
    );
    expect(screen.queryByRole('button', { name: 'Attach the answers' })).toBeNull();

    rerender(
      <ImportNoteCard
        fileName="plain.csv"
        note={{
          kind: 'data',
          format: 'CSV',
          headline: 'Read 3 responses and 2 questions from your CSV file.',
          cameAcross: [],
          notIncluded: [],
        }}
        onDismiss={jest.fn()}
        onAttachAnswers={onAttach}
      />
    );
    expect(screen.queryByRole('button', { name: 'Attach the answers' })).toBeNull();
  });
});
