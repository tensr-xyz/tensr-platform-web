import { checkUploadedTables } from './table-check-job';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('checkUploadedTables', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it('polls the FT table check until the planted report is ready', async () => {
    mockedFlowJson
      .mockResolvedValueOnce({
        status: 'pending',
        job_id: 'job-ft',
        message: 'Checking tables against this file',
      })
      .mockResolvedValueOnce({
        status: 'running',
        job_id: 'job-ft',
        message: 'Checking tables against this file',
      })
      .mockResolvedValueOnce({
        status: 'complete',
        job_id: 'job-ft',
        n_tables: 1,
        tables: [
          {
            cells: [
              {
                stub_label: 'The New York Times',
                banner_label: 'Total',
                status: 'differs',
                uploaded: { percent: 33 },
              },
            ],
          },
        ],
      });

    const report = await checkUploadedTables(
      'ds-ft',
      { filename: 'ft_tables_check_qa.xlsx', content_base64: 'QQ==' },
      { intervalMs: 1, attempts: 4 }
    );

    expect(mockedFlowJson.mock.calls[0]?.[0]).toBe('/datasets/ds-ft/table-check');
    expect(mockedFlowJson.mock.calls[1]?.[0]).toBe('/datasets/ds-ft/table-check/jobs/job-ft');
    expect(report.tables[0]?.cells[0]?.stub_label).toBe('The New York Times');
    expect(report.tables[0]?.cells[0]?.status).toBe('differs');
  });

  it('returns a finished report without polling', async () => {
    mockedFlowJson.mockResolvedValueOnce({
      n_tables: 1,
      tables: [{ cells: [] }],
    });
    const report = await checkUploadedTables('ds-1', {
      filename: 'their_tables.xlsx',
      content_base64: 'QQ==',
    });
    expect(report.n_tables).toBe(1);
    expect(mockedFlowJson).toHaveBeenCalledTimes(1);
  });
});
