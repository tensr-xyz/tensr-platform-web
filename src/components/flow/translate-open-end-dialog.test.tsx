import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TranslateOpenEndDialog } from './translate-open-end-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mocked = flowJson as jest.MockedFunction<typeof flowJson>;

describe('TranslateOpenEndDialog', () => {
  beforeEach(() => {
    mocked.mockReset();
  });

  it('posts preview translations on apply so the English column is not the original', async () => {
    mocked.mockImplementation(async (path: string) => {
      if (String(path).includes('translate/preview')) {
        return {
          text_column: 'why_score',
          rows: [
            {
              row: 0,
              original: "La file d'attente est trop longue",
              language: 'French',
              translation: 'The queue is too long',
            },
            {
              row: 1,
              original: 'El personal es muy amable',
              language: 'Spanish',
              translation: 'The staff are very friendly',
            },
            {
              row: 2,
              original: 'Staff were rude',
              language: 'English',
              translation: 'Staff were rude',
            },
          ],
          summary: { answered: 3, non_english: 2 },
        };
      }
      return { dataset_id: 'child-translate' };
    });

    const onApplied = jest.fn();
    render(
      <TranslateOpenEndDialog
        datasetId="d1"
        textColumn="why_score"
        open
        onOpenChange={() => undefined}
        onApplied={onApplied}
      />
    );

    expect(await screen.findByText(/The queue is too long/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Translate 2 answers/i }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith('child-translate'));
    const applyCall = mocked.mock.calls.find(
      call => String(call[0]).includes('/translate') && !String(call[0]).includes('preview')
    );
    const body = JSON.parse(String(applyCall?.[1]?.body || '{}')) as {
      row_translations?: { row: number; translation: string }[];
    };
    expect(body.row_translations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ row: 0, translation: 'The queue is too long' }),
        expect.objectContaining({ row: 1, translation: 'The staff are very friendly' }),
      ])
    );
  });
});
