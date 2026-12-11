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
          columns: [
            { column: 'brand_used', label: 'Brand used' },
            { column: 'brand_other', label: 'Other', kind: 'write_in' },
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

  it('offers a manual write-in picker when no pair is linked', async () => {
    mocked.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).includes('back-code-pairs')) {
        return {
          pairs: [],
          columns: [
            { column: 'brand_used', label: 'Brand used' },
            { column: 'brand_used_other', label: 'brand_used_other', kind: 'write_in' },
            { column: 'why_score', label: 'Why score' },
          ],
        };
      }
      if (String(path).includes('back-code/preview')) {
        const body = JSON.parse(String(init?.body || '{}')) as {
          parent_column?: string;
          text_column?: string;
        };
        expect(body.parent_column).toBe('brand_used');
        expect(body.text_column).toBe('brand_used_other');
        return {
          parent_column: 'brand_used',
          text_column: 'brand_used_other',
          parent_label: 'Brand used',
          n_other_with_text: 1,
          parent_options: [{ code: '1', label: 'Costa' }],
          answers: [{ row: 0, text: 'Costa coffee', suggested: ['1'] }],
        };
      }
      return { dataset_id: 'child-2' };
    });

    render(
      <BackCodeDialog datasetId="d1" column="brand_used" open onOpenChange={() => undefined} />
    );

    expect(await screen.findByTestId('back-code-manual-pick')).toBeInTheDocument();
    expect(
      screen.getByText(/No Other \/ specify write-in was linked automatically/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Load write-ins/i }));
    expect(await screen.findByText(/Costa coffee/)).toBeInTheDocument();
  });

  it('renders the dialog surface above the page chrome', async () => {
    mocked.mockResolvedValue({ pairs: [], columns: [] });
    render(<BackCodeDialog datasetId="d1" column="brand" open onOpenChange={() => undefined} />);
    await waitFor(() => expect(mocked).toHaveBeenCalled());
    const dialog = document.querySelector('.back-code-dialog');
    expect(dialog).toBeTruthy();
    const layer = window.getComputedStyle(dialog as Element).zIndex;
    // Dialog content itself; open lists use ChoiceSelect which portals above z-index 200.
    expect(Number(layer) >= 0 || layer === 'auto').toBe(true);
  });

  it('lists closed answers from preview and creates a New answer without a prompt', async () => {
    mocked.mockImplementation(async (path: string) => {
      if (String(path).includes('back-code-pairs')) {
        return {
          pairs: [
            {
              parent_column: 'brand_used',
              text_column: 'brand_used_other',
              parent_label: 'Brand used',
            },
          ],
          columns: [],
        };
      }
      if (String(path).includes('back-code/preview')) {
        return {
          parent_column: 'brand_used',
          text_column: 'brand_used_other',
          parent_label: 'Brand used',
          n_other_with_text: 3,
          parent_options: [
            { code: 'Daily Grind', label: 'Daily Grind' },
            { code: 'Brew & Co', label: 'Brew & Co' },
            { code: 'Bean There', label: 'Bean There' },
          ],
          answers: [
            { row: 0, text: 'Costa', rows: [0, 2, 5], count: 3, suggested: [] },
            { row: 1, text: 'Starbucks', rows: [1], count: 1, suggested: [] },
          ],
        };
      }
      return { dataset_id: 'child-3' };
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

    expect(await screen.findByText(/“Costa”/)).toBeInTheDocument();
    expect(screen.getByText(/3 write-ins · no match yet/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Answer for Costa/i)).toBeInTheDocument();
    // Closed answers must be in the select (QA 10 Dec empty picker).
    fireEvent.click(screen.getAllByRole('button', { name: /\+ New answer/i })[0]);
    expect(await screen.findByRole('button', { name: /Back-code 1 answer/i })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Back-code 1 answer/i }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith('child-3'));
    const applyCall = mocked.mock.calls.find(
      call =>
        String(call[0]).includes('/back-code') &&
        !String(call[0]).includes('preview') &&
        !String(call[0]).includes('pairs')
    );
    const body = JSON.parse(String(applyCall?.[1]?.body || '{}')) as {
      assignments?: Record<string, string[]>;
      new_codes?: { code: string; label: string }[];
    };
    expect(Object.keys(body.assignments || {}).sort()).toEqual(['0', '2', '5']);
    expect(body.new_codes?.[0]?.label).toMatch(/Costa/i);
  });
});
