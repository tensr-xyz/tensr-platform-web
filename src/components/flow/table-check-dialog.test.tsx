import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { TableCheckReport } from '@/lib/dataset-data-ops';
import { TableCheckDialog, TableCheckReportView } from './table-check-dialog';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
jest.mock('@/lib/table-check-panel', () => ({
  ...jest.requireActual('@/lib/table-check-panel'),
  downloadTextFile: jest.fn(),
}));
jest.mock('@/lib/table-check-xlsx', () => ({
  downloadCorrectedTablesXlsx: jest.fn(async () => true),
}));

import { flowJson } from '@/lib/flow-api';
import { downloadTextFile } from '@/lib/table-check-panel';
import { downloadCorrectedTablesXlsx } from '@/lib/table-check-xlsx';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedDownload = downloadTextFile as jest.MockedFunction<typeof downloadTextFile>;
const mockedCorrectedXlsx = downloadCorrectedTablesXlsx as jest.MockedFunction<
  typeof downloadCorrectedTablesXlsx
>;

function differs(stub: string, banner: string, theirs: number, ours: number) {
  return {
    stub_label: stub,
    banner_label: banner,
    uploaded: { percent: theirs, raw: `${theirs}%` },
    expected: { percent: ours },
    status: 'differs' as const,
    cause: 'weight_not_applied',
    cause_label: 'Weight not applied on the uploaded table',
  };
}

const report: TableCheckReport = {
  filename: 'client_deck.pptx',
  n_tables: 3,
  ok: false,
  summary: {
    matched: 40,
    differs: 2,
    cant_tell: 0,
    rounding: 3,
    commentary_checked: 2,
    commentary_flagged: 1,
  },
  cause_labels: {},
  commentary: [
    {
      location: 'Slide 6',
      text: 'Half the sample is under 35 (52%).',
      raw: '52%',
      value: 52,
      status: 'differs',
      nearest: 47,
      cause_label: 'This number is not in any table on the page',
    },
  ],
  tables: [
    {
      title: 'Awareness',
      location: 'Slide 2',
      ok: true,
      weight_text: 'Design weight',
      summary: { matched: 20, differs: 0, cant_tell: 0, rounding: 0 },
      cells: [],
    },
    {
      title: 'Spend by region',
      location: 'Slide 4',
      ok: false,
      weight_text: 'Unweighted',
      summary: { matched: 0, differs: 2, cant_tell: 0, rounding: 0 },
      cells: [differs('Low', 'North', 36, 34), differs('Low', 'South', 20, 22)],
      corrected: {
        banner_columns: [
          { id: 'n', label: 'North' },
          { id: 's', label: 'South' },
        ],
        rows: [
          {
            label: 'Low',
            cells: [
              { banner_id: 'n', percent: 34 },
              { banner_id: 's', percent: 22 },
            ],
          },
        ],
      },
    },
    {
      title: 'Mystery',
      location: 'Slide 5',
      ok: false,
      reason: 'Could not match the stub question to a column in this file.',
      summary: { matched: 0, differs: 0, cant_tell: 1, rounding: 0 },
      cells: [],
    },
  ],
};

describe('TableCheckReportView', () => {
  beforeEach(() => mockedDownload.mockReset());

  it('shows the summary, the tables to look at, and the numbers side by side', () => {
    render(<TableCheckReportView report={report} datasetName="wave.sav" />);
    expect(screen.getByText('Check: client_deck.pptx against wave.sav')).toBeTruthy();
    expect(screen.getByText('cells match')).toBeTruthy();
    expect(screen.getByText('Tables with differences')).toBeTruthy();
    expect(screen.getAllByText('Slide 4 · Spend by region').length).toBe(2);
    expect(screen.getByText('2 cells · weight not applied')).toBeTruthy();
    expect(screen.getByText('Likely cause: the weight was not applied')).toBeTruthy();
    expect(screen.getByText('36%').tagName).toBe('S');
    expect(screen.getByText('34%').tagName).toBe('STRONG');
    expect(screen.getByText('Numbers in the text')).toBeTruthy();
  });

  it('marks a table as intended and drops it from the fix count', () => {
    render(<TableCheckReportView report={report} />);
    expect(screen.getByRole('button', { name: 'Fix 1 table' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as intended' }));
    expect(screen.getByText('Marked as intended')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Fix all 0 tables' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('downloads the corrected table as Excel and the check report as CSV', async () => {
    render(<TableCheckReportView report={report} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use corrected table' }));
    await waitFor(() => expect(mockedCorrectedXlsx).toHaveBeenCalled());
    expect(mockedCorrectedXlsx.mock.calls[0][0]).toMatch(/corrected\.xlsx$/);
    expect(mockedCorrectedXlsx.mock.calls[0][1]).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Download check report' }));
    expect(mockedDownload.mock.calls[0][0]).toBe('client_deck-check-report.csv');
  });

  it('shows their table without the corrections, and the quoted numbers that do not hold up', () => {
    render(<TableCheckReportView report={report} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show their table' }));
    expect(screen.getByText('36%').tagName).not.toBe('S');
    fireEvent.click(screen.getByText('Numbers in the text'));
    expect(screen.getByText(/Half the sample is under 35/)).toBeTruthy();
    expect(screen.getByText(/Closest number in the tables: 47%/)).toBeTruthy();
  });

  it('says so when every number matches', () => {
    render(
      <TableCheckReportView
        report={{
          ...report,
          ok: true,
          summary: { matched: 9, differs: 0, cant_tell: 0, rounding: 0 },
          tables: [report.tables[0]],
          n_tables: 1,
          commentary: [],
        }}
      />
    );
    expect(screen.getByText('Every number in this file matches the data.')).toBeTruthy();
    expect(screen.queryByText('Tables with differences')).toBeNull();
  });
});

describe('TableCheckDialog', () => {
  it('opens the report a chat turn already produced', () => {
    render(
      <TableCheckDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds"
        datasetName="wave.sav"
        initialReports={[report]}
      />
    );
    expect(screen.getByText('Check: client_deck.pptx against wave.sav')).toBeTruthy();
  });

  it('checks a chosen file against the open data', async () => {
    mockedFlowJson.mockResolvedValue({ ...report, filename: undefined });
    const { container } = render(
      <TableCheckDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-7"
        datasetName="wave.sav"
      />
    );
    expect(screen.getByText(/Tables → Check someone else's tables/)).toBeTruthy();
    expect(screen.getByText(/PowerPoint or PDF deck, or a Word report/)).toBeTruthy();
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toContain('.pptx');
    expect(input.accept).toContain('.pdf');
    expect(input.accept).toContain('.docx');
    const file = new File(['x'], 'their_tables.xlsx');
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() =>
      expect(screen.getByText('Check: their_tables.xlsx against wave.sav')).toBeTruthy()
    );
    const [path, init] = mockedFlowJson.mock.calls[0];
    expect(path).toBe('/datasets/ds-7/table-check');
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({
      filename: 'their_tables.xlsx',
    });
  });

  it('shows the reason when the check fails', async () => {
    mockedFlowJson.mockRejectedValue(new Error('No tables were found in that file.'));
    const { container } = render(
      <TableCheckDialog open onOpenChange={() => undefined} datasetId="ds" />
    );
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'empty.xlsx')] } });
    await waitFor(() =>
      expect(screen.getByText('No tables were found in that file.')).toBeTruthy()
    );
  });

  it('posts to the new in-use dataset after switching projects without a reload (TEN-155 C1)', async () => {
    mockedFlowJson.mockResolvedValue({ ...report, filename: 'ft_tables_check_qa.xlsx' });
    const { container, rerender } = render(
      <TableCheckDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-coffee"
        datasetName="Coffee QA r21"
      />
    );
    // Switch to FT while the dialog stays mounted (no full reload).
    rerender(
      <TableCheckDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-ft-prepared"
        datasetName="Prepared · 1 Dec 07:10:32"
      />
    );
    expect(screen.getByText(/Check tables against Prepared/)).toBeTruthy();
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'ft_tables_check_qa.xlsx')] } });
    await waitFor(() => expect(mockedFlowJson).toHaveBeenCalled());
    const [path] = mockedFlowJson.mock.calls[0];
    expect(path).toBe('/datasets/ds-ft-prepared/table-check');
    expect(path).not.toContain('ds-coffee');
  });

  it('polls the FT workbook until the planted NYT cell is ready (TEN-155)', async () => {
    mockedFlowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-ft',
        message: 'Checking tables against this file',
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-ft',
        filename: 'ft_tables_check_qa.xlsx',
        n_tables: 1,
        ok: false,
        summary: { matched: 17, differs: 1, cant_tell: 0, rounding: 0 },
        cause_labels: {},
        tables: [
          {
            title: 'Financial Times (Brand) (Total Reach) ~ Past 30 days reach',
            ok: false,
            summary: { matched: 17, differs: 1, cant_tell: 0, rounding: 0 },
            cells: [
              {
                stub_label: 'The New York Times',
                banner_label: 'Total',
                uploaded: { percent: 33, raw: '33%' },
                expected: { percent: 29 },
                status: 'differs',
                cause_label: 'Differs',
              },
            ],
          },
        ],
      });
    const { container } = render(
      <TableCheckDialog
        open
        onOpenChange={() => undefined}
        datasetId="ds-ft"
        datasetName="FT IGI demo v3"
      />
    );
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'ft_tables_check_qa.xlsx')] } });
    await waitFor(() =>
      expect(screen.getByText('Check: ft_tables_check_qa.xlsx against FT IGI demo v3')).toBeTruthy()
    );
    expect(mockedFlowJson.mock.calls[0]?.[0]).toBe('/datasets/ds-ft/table-check');
    expect(mockedFlowJson.mock.calls[1]?.[0]).toBe('/datasets/ds-ft/table-check/jobs/job-ft');
    expect(screen.getByText('The New York Times')).toBeTruthy();
  });
});
