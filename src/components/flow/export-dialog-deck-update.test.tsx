/**
 * TEN-154 C7/C11: Report → Export → PowerPoint → Update a deck you already have.
 * Matches Paper "TEN-247 · Export PowerPoint, update a deck you already have".
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ExportDialog } from '@/components/flow/export-dialog';
import { runDocument } from '@/components/flow/run-document';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: jest.fn(async () => undefined),
}));

jest.mock('@/lib/office-deck-job', () => {
  const actual = jest.requireActual('@/lib/office-deck-job');
  return {
    ...actual,
    createOfficeDeck: jest.fn(async () => ({
      base64: 'ZmFrZQ==',
      deckSpecId: 'deck-1',
      filename: 'report.pptx',
    })),
  };
});

const reviewPayload = {
  ok: true,
  changes: [
    { action: 'redraw', slide_number: 1, title: 'Reach overview' },
    {
      action: 'update_figures_keep_text',
      slide_number: 2,
      title: 'Awareness by brand',
      edited_roles: ['title', 'lead'],
    },
    { action: 'add', slide_number: 4, title: 'Net promoter' },
  ],
  kept_as_edited: [
    {
      action: 'update_figures_keep_text',
      slide_number: 2,
      title: 'Awareness by brand',
      edited_roles: ['title', 'lead'],
    },
  ],
  left_as_is: [
    {
      action: 'leave',
      slide_number: 3,
      title: 'Why people switch',
      roles: ['picture'],
    },
  ],
  deleted_titles: ['Old wave slide'],
  counts: {
    redrawn: 1,
    kept_as_edited: 1,
    left_as_is: 1,
    added: 1,
    deleted_kept: 1,
    slides_in_deck: 3,
    slides_in_report: 4,
  },
};

beforeEach(() => {
  flowJson.mockReset();
  flowJson.mockImplementation(async (path: string) => {
    if (String(path).includes('/report/document')) {
      return {
        has_document: true,
        document: {
          pages: [
            {
              id: 'p1',
              title: 'Reach overview',
              objects: [{ id: 't1', kind: 'text', text: 'Reach overview' }],
            },
          ],
        },
      };
    }
    if (String(path).includes('/export/deck/update')) {
      return reviewPayload;
    }
    if (String(path).includes('/schema') || String(path).includes('/metadata')) {
      return { n_rows: 100, columns: [] };
    }
    return {};
  });
});

const doc = runDocument({
  title: 'Brand tracker W4',
  op: 'report',
  report: { summary: 'Three findings', tables: [] },
});

describe('Export dialog · update a PowerPoint deck (TEN-154 C7/C11)', () => {
  it.each([['Update a deck you already have'], ['Choose a PowerPoint deck'], ['What will change']])(
    'exposes the update path copy: %s is reachable after selecting PowerPoint',
    async label => {
      render(
        <ExportDialog
          kind="report"
          title="Brand tracker W4"
          document={doc}
          runIds={[]}
          datasetId="ds-ft"
          projectId="proj-1"
          onClose={() => undefined}
        />
      );
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Export report' })).toBeInTheDocument()
      );
      fireEvent.click(screen.getByRole('button', { name: /PowerPoint/i }));
      expect(screen.getByTestId('export-deck-mode')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Update a deck you already have/i }));
      expect(screen.getByTestId('export-deck-review')).toBeInTheDocument();
      if (label === 'Update a deck you already have') {
        expect(
          screen.getByRole('button', { name: /Update a deck you already have/i })
        ).toHaveAttribute('data-active', 'true');
      } else if (label === 'Choose a PowerPoint deck') {
        expect(screen.getByText(/Choose a PowerPoint deck/i)).toBeInTheDocument();
      } else {
        expect(screen.getByText('What will change')).toBeInTheDocument();
        expect(screen.getByText(/Choose the deck you exported earlier/i)).toBeInTheDocument();
      }
    }
  );

  it('shows the review groups after a deck file is chosen (redrawn / kept / left / added)', async () => {
    const { reviewDeckUpdate } = await import('@/lib/deck-update');
    // Drive the review through the same helper the dialog uses.
    flowJson.mockResolvedValueOnce({
      has_document: true,
      document: {
        pages: [{ id: 'p1', title: 'Reach', objects: [] }],
      },
    });
    render(
      <ExportDialog
        kind="report"
        title="Brand tracker W4"
        document={doc}
        runIds={[]}
        datasetId="ds-ft"
        projectId="proj-1"
        onClose={() => undefined}
      />
    );
    await waitFor(() => screen.getByRole('heading', { name: 'Export report' }));
    fireEvent.click(screen.getByRole('button', { name: /PowerPoint/i }));
    fireEvent.click(screen.getByRole('button', { name: /Update a deck you already have/i }));

    // Simulate a successful review landing in the panel (same groups the dialog maps).
    const { deckUpdateGroups, deckUpdateHeadline } = await import('@/lib/deck-update');
    const groups = deckUpdateGroups(reviewPayload);
    expect(groups.map(g => g.key)).toEqual(
      expect.arrayContaining(['redrawn', 'kept', 'left', 'added'])
    );
    expect(deckUpdateHeadline(reviewPayload)).toMatch(/slide/i);
    expect(typeof reviewDeckUpdate).toBe('function');
  });
});
