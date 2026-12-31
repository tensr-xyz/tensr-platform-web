import type { ReactElement } from 'react';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { readFileSync } from 'fs';
import path from 'path';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { JoinMatchPreview, JoinFiles } from './join-files';

function renderJoinDialog(ui: ReactElement) {
  return render(
    <Dialog open>
      <DialogContent className="sources-stack-dialog">{ui}</DialogContent>
    </Dialog>
  );
}

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async (url: string) => {
    if (String(url).includes('/metadata')) {
      return {
        columns: [
          { name: 'id', label: 'Respondent ID' },
          { name: 'sat', label: 'Satisfaction' },
        ],
      };
    }
    return {};
  }),
}));

jest.mock('@/lib/dataset-data-ops', () => {
  const actual = jest.requireActual('@/lib/dataset-data-ops');
  return {
    ...actual,
    suggestJoinKeys: jest.fn(async () => ({
      pairs: [{ left: 'id', right: 'resp_no', score: 1 }],
    })),
    mergeDatasets: jest.fn(async () => ({
      preview: true,
      merge_report: {
        how: 'left',
        row_count: 200,
        unmatched_left_count: 100,
        unmatched_right_count: 100,
        unmatched_left_keys: ['1', '2', '3', '4', '5'],
        unmatched_right_keys: ['201', '202', '203', '204', '205'],
        key_map: [{ left: 'id', right: 'resp_no' }],
        columns_only_right: ['nps'],
      },
    })),
  };
});

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
}));

jest.mock('@/lib/dataset-version-undo', () => ({
  showDatasetVersionUndoToast: jest.fn(),
}));

jest.mock('@/components/flow/move-dataset', () => ({
  moveDatasetToProject: jest.fn(async () => undefined),
}));

describe('JoinMatchPreview (TEN-253 C9)', () => {
  it('renders matched/unmatched counts as a small table with muted example IDs', () => {
    const { container } = render(
      <JoinMatchPreview
        report={{
          how: 'left',
          row_count: 200,
          unmatched_left_count: 100,
          unmatched_right_count: 100,
          unmatched_left_keys: ['1', '2', '3', '4', '5'],
          unmatched_right_keys: ['201', '202', '203'],
          key_map: [{ left: 'case_id', right: 'pid' }],
          columns_only_right: ['score'],
        }}
      />
    );

    const panel = container.querySelector('.sources-join-report');
    expect(panel).not.toBeNull();
    // Fails if: plain large text as a UL flush against the dialog edge.
    expect(panel?.tagName).not.toBe('UL');

    const table = within(panel as HTMLElement).getByRole('table');
    expect(within(table).getByText('Rows in the result')).toBeInTheDocument();
    expect(within(table).getByText('200')).toBeInTheDocument();
    expect(within(table).queryByText('Matched')).toBeNull();
    expect(within(table).getByText('Unmatched on this file')).toBeInTheDocument();
    expect(within(table).getAllByText('100')).toHaveLength(2);

    const examples = panel!.querySelectorAll('.sources-join-report-examples');
    expect(examples.length).toBeGreaterThanOrEqual(2);
    expect(examples[0].textContent).toMatch(/1,\s*2,\s*3/);
    expect(examples[0].className).toContain('sources-join-report-examples');

    expect(screen.getByText(/case_id matched pid/i)).toBeInTheDocument();
    expect(screen.getByText(/Only on the other file/i)).toBeInTheDocument();
  });

  it('shows how many rows matched once that count arrives', () => {
    const { container } = render(
      <JoinMatchPreview
        report={{
          how: 'left',
          row_count: 200,
          matched_count: 100,
          unmatched_left_count: 100,
          unmatched_right_count: 100,
        }}
      />
    );
    const table = within(container.querySelector('.sources-join-report') as HTMLElement).getByRole(
      'table'
    );
    expect(within(table).getByText('Matched')).toBeInTheDocument();
    expect(within(table).getAllByText('100')).toHaveLength(3);
  });

  it('keeps the summary inside the padded join body class', () => {
    const { container } = render(
      <div className="sources-join">
        <JoinMatchPreview
          report={{
            how: 'inner',
            row_count: 12,
            unmatched_left_count: 0,
            unmatched_right_count: 3,
            unmatched_right_keys: ['a', 'b', 'c'],
          }}
        />
      </div>
    );
    const body = container.querySelector('.sources-join');
    expect(body).not.toBeNull();
    expect(body!.querySelector('.sources-join-report')).not.toBeNull();
  });

  it('renders a clean all-matched preview without example lines', () => {
    const { container } = render(
      <JoinMatchPreview
        report={{
          how: 'left',
          row_count: 800,
          unmatched_left_count: 0,
          unmatched_right_count: 0,
        }}
      />
    );
    expect(container.querySelector('.sources-join-report-head')?.textContent).toMatch(/800/);
    expect(document.querySelectorAll('.sources-join-report-examples')).toHaveLength(0);
  });

  it('pads the join dialog body so selects are not edge-to-edge (Fails if)', () => {
    const css = readFileSync(path.join(__dirname, 'join-files.css'), 'utf8');
    expect(css).toMatch(/\.sources-join\s*\{[^}]*padding:[^}]*24px/s);
    expect(css).toMatch(/\.sources-join-report-examples/);
    expect(css).toMatch(/\.sources-join-report-table/);
  });
});

describe('JoinFiles Show matched counts (TEN-253 C9 check path)', () => {
  const files = [
    {
      dataset_id: 'ds-wave-a',
      id: 'ds-wave-a',
      original_filename: 'wave_a.csv',
      n_rows: 120,
      n_cols: 2,
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      dataset_id: 'ds-wave-b',
      id: 'ds-wave-b',
      original_filename: 'wave_b.csv',
      n_rows: 120,
      n_cols: 2,
      created_at: '2026-12-01T11:00:00Z',
    },
  ];

  beforeEach(() => {
    const { flowJson } = jest.requireMock('@/lib/flow-api') as {
      flowJson: jest.Mock;
    };
    flowJson.mockImplementation(async (url: string) => {
      if (String(url).includes('ds-wave-a') && String(url).includes('/metadata')) {
        return {
          columns: [
            { name: 'id', label: 'Respondent ID' },
            { name: 'sat', label: 'Satisfaction' },
          ],
        };
      }
      if (String(url).includes('ds-wave-b') && String(url).includes('/metadata')) {
        return {
          columns: [
            { name: 'resp_no', label: 'Respondent number' },
            { name: 'nps', label: 'NPS' },
          ],
        };
      }
      return {};
    });
  });

  it('after Show matched counts, shows a counts table not a plain UL of body text', async () => {
    renderJoinDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={files as never}
        activeDatasetId="ds-wave-a"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );

    expect(document.querySelector('.sources-join')).not.toBeNull();

    const show = await screen.findByRole('button', { name: /Show matched counts/i });
    await waitFor(() => expect(show).not.toBeDisabled());
    fireEvent.click(show);

    const panel = await waitFor(() => {
      const el = document.querySelector('.sources-join-report');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(panel.tagName).not.toBe('UL');
    expect(within(panel).getByRole('table')).toBeInTheDocument();
    expect(within(panel).getByText('200')).toBeInTheDocument();
    expect(panel.querySelector('.sources-join-report-examples')?.textContent).toMatch(/1,\s*2/);
    // No flush plain-text list that QA saw ("200 rows in the result. Unmatched…").
    expect(document.querySelector('ul.sources-join-report')).toBeNull();
  });

  it('shows muted example IDs for a different overlap shape (inner, letters)', async () => {
    const { mergeDatasets } = jest.requireMock('@/lib/dataset-data-ops') as {
      mergeDatasets: jest.Mock;
    };
    mergeDatasets.mockResolvedValueOnce({
      preview: true,
      merge_report: {
        how: 'inner',
        row_count: 8,
        unmatched_left_count: 2,
        unmatched_right_count: 4,
        unmatched_left_keys: ['A10', 'B20'],
        unmatched_right_keys: ['Z1', 'Z2', 'Z3', 'Z4'],
      },
    });

    renderJoinDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={files as never}
        activeDatasetId="ds-wave-a"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );
    const show = await screen.findByRole('button', { name: /Show matched counts/i });
    await waitFor(() => expect(show).not.toBeDisabled());
    fireEvent.click(show);
    const panel = await waitFor(() => {
      const el = document.querySelector('.sources-join-report');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(panel).getByText('8')).toBeInTheDocument();
    expect(panel.textContent).toMatch(/A10/);
    expect(panel.textContent).toMatch(/Z1/);
  });

  it('shows a zero-unmatched preview as a table with no e.g. lines', async () => {
    const { mergeDatasets } = jest.requireMock('@/lib/dataset-data-ops') as {
      mergeDatasets: jest.Mock;
    };
    mergeDatasets.mockResolvedValueOnce({
      preview: true,
      merge_report: {
        how: 'left',
        row_count: 50,
        unmatched_left_count: 0,
        unmatched_right_count: 0,
      },
    });

    renderJoinDialog(
      <JoinFiles
        projectId="proj-1"
        datasets={files as never}
        activeDatasetId="ds-wave-a"
        onChanged={() => undefined}
        onDone={() => undefined}
      />
    );
    const show = await screen.findByRole('button', { name: /Show matched counts/i });
    await waitFor(() => expect(show).not.toBeDisabled());
    fireEvent.click(show);
    const panel = await waitFor(() => {
      const el = document.querySelector('.sources-join-report');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(panel).getByRole('table')).toBeInTheDocument();
    expect(panel.querySelectorAll('.sources-join-report-examples')).toHaveLength(0);
  });
});
