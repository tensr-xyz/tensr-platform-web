import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BackCodeDialog } from './back-code-dialog';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mocked = flowJson as jest.MockedFunction<typeof flowJson>;

describe('BackCodeDialog', () => {
  beforeEach(() => {
    mocked.mockReset();
  });

  it('loads Other write-ins and applies chosen answers', async () => {
    mocked.mockImplementation(async (path: string) => {
      if (String(path).includes('back-code-pairs')) {
        return {
          pairs: [
            {
              parent_column: 'brand_used',
              text_column: 'brand_other',
              parent_label: 'Brand used',
            },
          ],
        };
      }
      if (String(path).includes('back-code/preview')) {
        return {
          parent_column: 'brand_used',
          text_column: 'brand_other',
          parent_label: 'Brand used',
          n_other_with_text: 2,
          parent_options: [
            { code: '1', label: 'Brew & Co' },
            { code: '2', label: 'Daily Grind' },
          ],
          answers: [
            {
              row: 0,
              respondent_id: '204',
              text: 'Daily Grind next door',
              suggested: ['2'],
            },
            { row: 1, respondent_id: '118', text: 'Corner kiosk', suggested: [] },
          ],
        };
      }
      return { dataset_id: 'child-1' };
    });

    const onApplied = jest.fn();
    render(
      <BackCodeDialog
        datasetId="d1"
        column="brand_used"
        open
        onOpenChange={() => undefined}
        onApplied={onApplied}
      />
    );

    expect(await screen.findByText('Back-code Other / specify')).toBeInTheDocument();
    expect(await screen.findByText(/suggested Daily Grind/)).toBeInTheDocument();
    expect(screen.getByText(/Daily Grind next door/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back-code 1 answer/i }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith('child-1'));
  });

  it('renders the dialog surface above the page chrome', async () => {
    mocked.mockResolvedValue({ pairs: [] });
    render(<BackCodeDialog datasetId="d1" column="brand" open onOpenChange={() => undefined} />);
    await waitFor(() => expect(mocked).toHaveBeenCalled());
    expect(document.querySelector('.back-code-dialog')).toBeTruthy();
  });
});
